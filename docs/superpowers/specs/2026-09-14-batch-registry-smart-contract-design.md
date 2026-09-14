# BatchRegistry Smart Contract — Design Spec

Status: Approved
Date: 2026-09-14
Author: Hans Christian Cakrawangsa (with Claude Code)
Related PRD: `Blockchain/../JejakPangan_PRD_v1.1.pdf` — Section 3.2 (F-03, F-04, F-06, F-10), Section 4 (Arsitektur)

## 1. Purpose

Implement the on-chain registry that anchors food-traceability data for JejakPangan's
rice supply chain pilot. This is the smart contract behind:

- **F-03** — Pencatatan Hash On-Chain (Polygon)
- **F-04** — Generate & Cetak QR Code (the on-chain hash is the prerequisite; QR itself
  is off-chain, but this spec includes a demo script proving the hash → QR path works)
- **F-06** — Konfirmasi Penerimaan Distributor (handoff)
- **F-10** — Penolakan Batch oleh Distributor (rejection)

Principle from the PRD (Section 4.2): **hash on-chain, data off-chain**. Only a
SHA-256 hash of the batch's off-chain data (computed by the backend) is written to the
chain. The contract never receives or computes the original farmer/batch data itself.

## 2. Scope

In scope:
- `BatchRegistry.sol` implementing `recordBatch`, `verifyBatch`, `addHandoff`,
  `addRejection`, plus `getHandoffs`/`getRejections` view helpers.
- Role-based access control (OpenZeppelin `AccessControl`) so only authorized backend
  wallet(s) can write.
- Foundry unit/fuzz tests + one Hardhat/viem integration test.
- A demo script (`scripts/demo-record-and-qr.ts`) that deploys locally, records a
  sample batch, and generates a QR PNG pointing at the verification URL — proving the
  hash-on-chain → QR-code path end to end.
- `polygonAmoy` network entry in `hardhat.config.ts` (replacing the PRD's mention of
  the now-deprecated Mumbai testnet).

Out of scope (explicitly deferred, not part of this contract):
- The actual Backend REST API (`/api/batches/:id/commit`, `/api/verify/:batchId`, etc.)
  — that's Aryabima's Backend workspace, not Blockchain.
- IPFS/Pinata upload logic — the contract only stores the resulting CID string.
- IoT ingestion — IoT averages are inputs to the off-chain hash computed by the
  backend; the contract is agnostic to how the hash was derived.
- Computer vision purity score (F-12) — optional/deferred per PRD.
- Mainnet deployment — pilot targets testnet only (Polygon Amoy).

## 3. Contract Design

### 3.1 Storage

```solidity
bytes32 public constant RECORDER_ROLE = keccak256("RECORDER_ROLE");

struct Batch {
    bytes32 dataHash;
    string ipfsCID;
    uint256 timestamp;
    bool exists;
}

struct Handoff {
    address distributor;
    uint256 timestamp;
}

struct Rejection {
    address distributor;
    string reason;
    string evidenceCID;
    uint256 timestamp;
}

mapping(bytes32 => Batch) private batches;       // key = keccak256(bytes(batchId))
mapping(bytes32 => Handoff[]) private handoffs;   // same key
mapping(bytes32 => Rejection[]) private rejections; // same key
```

**Why `keccak256(bytes(batchId))` as the mapping key instead of `string` directly:**
Solidity string keys in a mapping are more expensive to hash internally on every
read/write than a precomputed `bytes32`. Since `batchId` is always a UUID v4 (fixed
format, generated off-chain), hashing it once per call to get a `bytes32` key is cheap
and keeps `mapping(bytes32 => ...)` gas costs, which are cheaper than
`mapping(string => ...)`. The original `batchId` string is still accepted as the
public function parameter (matching the PRD signatures exactly) and re-emitted in
every event, so nothing is lost for off-chain indexing — only the internal storage key
changes.

### 3.2 Functions

```solidity
function recordBatch(string calldata batchId, bytes32 dataHash, string calldata ipfsCID, uint256 timestamp)
    external onlyRole(RECORDER_ROLE)
```
- Computes `key = keccak256(bytes(batchId))`.
- Reverts with `BatchAlreadyExists(batchId)` if `batches[key].exists` is already true
  — a batch can only be recorded once (PRD: "Setelah on-chain, data tidak dapat diubah
  tanpa terdeteksi").
- Stores `Batch{dataHash, ipfsCID, timestamp, exists: true}`.
- Emits `BatchRecorded(key, batchId, dataHash, ipfsCID, timestamp)`.

```solidity
function verifyBatch(string calldata batchId)
    external view returns (bytes32 hash, uint256 ts, bool exists)
```
- Pure read of `batches[keccak256(bytes(batchId))]`. Returns zero values and
  `exists: false` if not found (matches PRD's `AC07-F-05` — consumer page shows
  "Data Integrity Warning" when hash mismatches or batch not found, never reverts).

```solidity
function addHandoff(string calldata batchId, address distributor, uint256 timestamp)
    external onlyRole(RECORDER_ROLE)
```
- Reverts with `BatchNotFound(batchId)` if the batch was never recorded.
- Pushes `Handoff{distributor, timestamp}` to `handoffs[key]`.
- Emits `HandoffRecorded(key, batchId, distributor, timestamp)`.

```solidity
function addRejection(string calldata batchId, address distributor, string calldata reason, string calldata evidenceCID, uint256 timestamp)
    external onlyRole(RECORDER_ROLE)
```
- Same existence check as `addHandoff`.
- Pushes `Rejection{distributor, reason, evidenceCID, timestamp}` to `rejections[key]`.
- Emits `RejectionRecorded(key, batchId, distributor, reason, evidenceCID, timestamp)`.
- `reason` carries the PRD's dropdown value or free text (F-10: "Beras berbau tidak
  normal", "Ditemukan kutu", etc. — validated off-chain by the backend, stored as-is).
- `evidenceCID` is the IPFS CID of the "foto kondisi beras yang bermasalah" the PRD
  requires distributors to upload on rejection.

```solidity
function getHandoffs(string calldata batchId) external view returns (Handoff[] memory)
function getRejections(string calldata batchId) external view returns (Rejection[] memory)
```
- Plain array reads. No existence check needed — a nonexistent batch simply returns
  an empty array, which is a valid and unambiguous answer.

### 3.3 Access control

`BatchRegistry` inherits OpenZeppelin `AccessControl`. The deployer receives
`DEFAULT_ADMIN_ROLE` (can grant/revoke `RECORDER_ROLE` to any address without
redeploying — e.g., rotating the backend hot wallet, or adding a second authorized
signer). All four write functions are gated by `onlyRole(RECORDER_ROLE)`; the two view
functions are open to anyone (consumer verification page calls `verifyBatch` without
auth, per PRD's public `/api/verify/:batchId`).

### 3.4 Custom errors

Use Solidity custom errors (not `require` strings) for revert reasons —
`BatchAlreadyExists(string batchId)`, `BatchNotFound(string batchId)` — cheaper than
string reverts and give the backend a machine-readable reason to map to an HTTP error.

## 4. Testing Plan

**Foundry (`contracts/BatchRegistry.t.sol`)** — fast unit/fuzz coverage:
- `recordBatch`: happy path (state + event), revert on duplicate batchId, revert when
  caller lacks `RECORDER_ROLE`.
- `verifyBatch`: returns correct hash/timestamp for an existing batch; returns
  `exists: false` (not a revert) for an unknown batchId.
- `addHandoff` / `addRejection`: happy path (state + event, multiple entries
  accumulate in the array), revert when batch doesn't exist, revert when caller lacks
  `RECORDER_ROLE`.
- `getHandoffs` / `getRejections`: empty array for unknown batchId; correct order and
  contents after multiple pushes.
- Fuzz: `testFuzz_RecordBatch(string batchId, bytes32 dataHash, ...)` — recording
  never fails for arbitrary well-formed inputs (bounded batchId length to avoid
  meaningless gas-only fuzzing).

**Hardhat/viem (`test/BatchRegistry.ts`)** — one integration-style test exercising the
full sequence deploy → `recordBatch` → `addHandoff` → `addRejection` → `verifyBatch`
against a `viem` client, asserting emitted events via `viem.assertions.emitWithArgs`.
This is the "as a script/backend integration would see it" layer the hybrid setup was
built for; Foundry tests own the exhaustive edge cases.

## 5. Demo Script (`scripts/demo-record-and-qr.ts`)

Purpose: prove the hash-on-chain → QR-code path works end to end, and give Aryabima a
concrete reference for the real Backend `/api/batches/:id/commit` implementation.

The hashing logic itself lives in `scripts/build-data-hash.ts` (exporting
`FIELD_DELIMITER`, `BatchHashFields`, and `buildDataHash`), independently
testable and imported by both the demo script and the pinned fixture test at
`test/buildDataHash.test.ts` — the Backend team should validate their own hash
implementation against that fixture's vector.

Steps:
1. `network.create()` against the local Hardhat network; deploy `BatchRegistry`.
2. Deployer grants itself `RECORDER_ROLE` (in production this would be a separate
   backend wallet, granted by an admin).
3. Build a sample batch payload matching the PRD's exact field order (F-03):
   `batchId, farmerName, riceVariety, harvestDate, weightKg, ipfsCID,
   iotAvgTemp, iotAvgHumidity`, joined with `|` as the field delimiter (this
   prevents field-boundary collisions, e.g. riceVariety="IR6" +
   harvestDate="42026-09-01" colliding with riceVariety="IR64" +
   harvestDate="2026-09-01" under naive concatenation), then hash the joined
   string with Node's `crypto.createHash("sha256")` — mirroring exactly what
   the backend will do off-chain. `farmerName` is the only field normalized
   before hashing (lowercase + trimmed, per PRD); every other field is hashed
   verbatim. Numeric-format contract: `weightKg` is a fixed 2-decimal string
   (e.g. `"250.50"`), and `iotAvgTemp`/`iotAvgHumidity` are decimal strings or
   the literal `"N/A"` on sensor timeout — the backend must serialize numbers
   to these exact string forms before hashing, not rely on default
   number-to-string coercion.
4. Call `recordBatch(batchId, dataHash, ipfsCID, timestamp)`.
5. Call `verifyBatch(batchId)` and assert the returned hash matches, as a sanity check.
6. Call `getBatch(batchId)` and log the returned `ipfsCID`, demonstrating that the
   CID stored at record time can be read back on-chain (not just recovered from
   event logs).
7. Generate a QR PNG via the `qrcode` npm package, content
   `https://jejakpangan.id/verify/<batchId>` (PRD F-04 spec), saved to
   `scripts/output/<batchId>.png` (gitignored — this is a demo artifact, not a
   deliverable to commit).

New devDependencies: `qrcode`, `@types/qrcode`.

## 6. Network Configuration

The PRD (Section 4.2) specifies "Mumbai Polygon" as the pilot testnet. Mumbai was
deprecated by Polygon in April 2024 and is no longer usable. This spec substitutes
**Polygon Amoy**, Polygon's current PoS testnet, as a like-for-like replacement —
same purpose (free pilot deployment before mainnet), same EVM compatibility. Add to
`hardhat.config.ts`:

```ts
polygonAmoy: {
  type: "http",
  chainType: "l1",
  url: configVariable("POLYGON_AMOY_RPC_URL"),
  accounts: [configVariable("POLYGON_AMOY_PRIVATE_KEY")],
},
```

`.env.example` gains `POLYGON_AMOY_RPC_URL` and `POLYGON_AMOY_PRIVATE_KEY` alongside
the existing Sepolia entries.

## 7. Cleanup

Remove the placeholder `contracts/Counter.sol`, `contracts/Counter.t.sol`,
`test/Counter.ts`, and `ignition/modules/Counter.ts` created during initial toolchain
setup — superseded by `BatchRegistry`. Add an `ignition/modules/BatchRegistry.ts`
deployment module in their place (declarative deploy definition Hardhat Ignition uses
for real network deployments — distinct from the local-only demo script above).

## 8. Out-of-scope follow-ups (not part of this plan)

- Wiring the real Backend API to call these functions (Aryabima's Backend workspace).
- Granting `RECORDER_ROLE` to a real backend wallet on a live network (requires a
  funded wallet + actual private key, not something to automate here).
- Mainnet deployment and gas-budget monitoring (PRD Section 3.2 F-03: ~Rp 500.000
  budget, ~31.000 tx capacity) — testnet only for the pilot per this spec's scope.
