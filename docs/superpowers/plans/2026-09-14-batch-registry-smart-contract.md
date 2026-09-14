# BatchRegistry Smart Contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the `BatchRegistry` smart contract (record/verify a batch hash, record handoff and rejection events) that anchors JejakPangan's rice-traceability data on-chain, plus a demo script proving the hash-on-chain → QR-code path works end to end.

**Architecture:** A single Solidity contract, `BatchRegistry`, inheriting OpenZeppelin `AccessControl`. A trusted backend wallet (granted `RECORDER_ROLE`) writes batch hashes and lifecycle events (handoff, rejection); anyone can read them. Tested with Foundry (fast Solidity unit/fuzz tests) and one Hardhat/viem integration test, matching the hybrid toolchain already set up in `Blockchain/`.

**Tech Stack:** Solidity ^0.8.34, OpenZeppelin Contracts ^5.6.1, Foundry (forge-std), Hardhat 3 + `@nomicfoundation/hardhat-toolbox-viem`, `qrcode` (npm) for the demo script.

**Spec:** `docs/superpowers/specs/2026-09-14-batch-registry-smart-contract-design.md`

## Global Constraints

- Solidity version: `^0.8.34`, matching `solc_version = "0.8.34"` already pinned in `Blockchain/foundry.toml` and the `default` profile in `Blockchain/hardhat.config.ts`.
- Contracts and their Solidity tests live together in `Blockchain/contracts/` (Hardhat 3 + Foundry hybrid convention already configured via `@nomicfoundation/hardhat-foundry`); TypeScript tests live in `Blockchain/test/`.
- SPDX license identifier: `MIT` (matches `@openzeppelin/contracts`'s own license).
- Use OpenZeppelin `AccessControl` (already installed: `@openzeppelin/contracts@^5.6.1`) for permissioning — not `Ownable`, not a hand-rolled modifier.
- Use custom Solidity errors (`error Foo(...)`) for revert reasons, never `require(cond, "string")`.
- All timestamps are `uint256` Unix seconds, passed in by the caller (the backend) rather than read from `block.timestamp` — matches the PRD's exact function signatures for `recordBatch` and `addHandoff`.
- `batchId` is always a non-empty string (a UUID v4 in production). The contract hashes it internally via `keccak256(bytes(batchId))` for storage keys, but every public function still accepts/emits the original string.
- Run all `forge` and `npm`/`npx` commands from the `Blockchain/` directory — it's an npm workspace inside the JejakPangan monorepo, and `foundry.toml`/`hardhat.config.ts` assume that working directory.

---

## File Structure

| File | Responsibility |
|---|---|
| `Blockchain/contracts/BatchRegistry.sol` | The contract: storage, access control, all 4 write functions + 2 read helpers |
| `Blockchain/contracts/BatchRegistry.t.sol` | Foundry unit + fuzz tests |
| `Blockchain/test/BatchRegistry.ts` | Hardhat/viem integration test (full flow through a realistic client) |
| `Blockchain/ignition/modules/BatchRegistry.ts` | Hardhat Ignition deployment module (for real network deploys) |
| `Blockchain/scripts/demo-record-and-qr.ts` | Standalone demo: deploy locally, record a sample batch, generate its QR PNG |
| `Blockchain/hardhat.config.ts` | Modified: add `polygonAmoy` network |
| `Blockchain/.env.example` | Modified: add Polygon Amoy RPC/key variables |
| `Blockchain/package.json` | Modified: add `qrcode` + `@types/qrcode` devDependencies |
| `.gitignore` (repo root) | Modified: ignore `Blockchain/scripts/output/` |

Files removed (placeholder scaffold superseded by the real contract): `Blockchain/contracts/Counter.sol`, `Blockchain/contracts/Counter.t.sol`, `Blockchain/test/Counter.ts`, `Blockchain/ignition/modules/Counter.ts`.

---

### Task 1: Remove placeholder Counter scaffold

**Files:**
- Delete: `Blockchain/contracts/Counter.sol`
- Delete: `Blockchain/contracts/Counter.t.sol`
- Delete: `Blockchain/test/Counter.ts`
- Delete: `Blockchain/ignition/modules/Counter.ts`

**Interfaces:**
- Consumes: nothing
- Produces: a clean `contracts/`, `test/`, `ignition/modules/` tree with no files, ready for Task 2 onward

- [ ] **Step 1: Delete the four placeholder files**

```bash
cd Blockchain
rm contracts/Counter.sol contracts/Counter.t.sol test/Counter.ts ignition/modules/Counter.ts
```

- [ ] **Step 2: Verify the toolchain still runs cleanly with no contracts**

Run (from `Blockchain/`):
```bash
npx hardhat compile
forge build
```
Expected: both commands exit 0. Hardhat prints something like "Nothing to compile" or compiles 0 files; forge prints "Nothing to compile" or similar. Neither should error.

- [ ] **Step 3: Commit**

```bash
git add contracts test ignition
git commit -m "$(cat <<'EOF'
Remove placeholder Counter scaffold from Blockchain workspace

Superseded by the real BatchRegistry contract in the next commits.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: BatchRegistry — AccessControl, recordBatch, verifyBatch

**Files:**
- Create: `Blockchain/contracts/BatchRegistry.sol`
- Test: `Blockchain/contracts/BatchRegistry.t.sol`

**Interfaces:**
- Consumes: `@openzeppelin/contracts/access/AccessControl.sol` (already installed), `forge-std/Test.sol` (already vendored at `Blockchain/lib/forge-std`)
- Produces: contract `BatchRegistry` with `bytes32 public constant RECORDER_ROLE`, `error BatchAlreadyExists(string batchId)`, `error BatchNotFound(string batchId)`, `event BatchRecorded(bytes32 indexed batchKey, string batchId, bytes32 dataHash, string ipfsCID, uint256 timestamp)`, `function recordBatch(string calldata batchId, bytes32 dataHash, string calldata ipfsCID, uint256 timestamp) external`, `function verifyBatch(string calldata batchId) external view returns (bytes32 hash, uint256 ts, bool exists)` — all consumed by Tasks 3-7.

- [ ] **Step 1: Write the failing test file**

Create `Blockchain/contracts/BatchRegistry.t.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {BatchRegistry} from "./BatchRegistry.sol";

contract BatchRegistryTest is Test {
    BatchRegistry registry;
    address recorder = address(0xBEEF);
    address stranger = address(0xDEAD);

    function setUp() public {
        registry = new BatchRegistry();
        registry.grantRole(registry.RECORDER_ROLE(), recorder);
    }

    function test_RecordBatch_StoresDataAndEmitsEvent() public {
        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.BatchRecorded(keccak256(bytes("batch-1")), "batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("batch-1");
        assertEq(hash, bytes32(uint256(1)));
        assertEq(ts, 1000);
        assertTrue(exists);
    }

    function test_RecordBatch_RevertsOnDuplicate() public {
        vm.startPrank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchAlreadyExists.selector, "batch-1"));
        registry.recordBatch("batch-1", bytes32(uint256(2)), "cid-2", 2000);
        vm.stopPrank();
    }

    function test_RecordBatch_RevertsWhenUnauthorized() public {
        vm.prank(stranger);
        vm.expectRevert();
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);
    }

    function test_VerifyBatch_ReturnsNotExistsForUnknownBatch() public view {
        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("unknown");
        assertEq(hash, bytes32(0));
        assertEq(ts, 0);
        assertFalse(exists);
    }

    function testFuzz_RecordBatch_SucceedsForArbitraryBatchId(string memory batchId, bytes32 dataHash, uint256 timestamp)
        public
    {
        vm.assume(bytes(batchId).length > 0 && bytes(batchId).length < 200);

        vm.prank(recorder);
        registry.recordBatch(batchId, dataHash, "cid", timestamp);

        (bytes32 hash,, bool exists) = registry.verifyBatch(batchId);
        assertEq(hash, dataHash);
        assertTrue(exists);
    }
}
```

- [ ] **Step 2: Run the test to verify it fails**

Run (from `Blockchain/`): `forge build`
Expected: FAIL — compile error, `BatchRegistry.sol` does not exist yet.

- [ ] **Step 3: Write the contract**

Create `Blockchain/contracts/BatchRegistry.sol`:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

contract BatchRegistry is AccessControl {
    bytes32 public constant RECORDER_ROLE = keccak256("RECORDER_ROLE");

    struct Batch {
        bytes32 dataHash;
        string ipfsCID;
        uint256 timestamp;
        bool exists;
    }

    mapping(bytes32 => Batch) private batches;

    error BatchAlreadyExists(string batchId);
    error BatchNotFound(string batchId);

    event BatchRecorded(bytes32 indexed batchKey, string batchId, bytes32 dataHash, string ipfsCID, uint256 timestamp);

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    function recordBatch(string calldata batchId, bytes32 dataHash, string calldata ipfsCID, uint256 timestamp)
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (batches[key].exists) revert BatchAlreadyExists(batchId);

        batches[key] = Batch({dataHash: dataHash, ipfsCID: ipfsCID, timestamp: timestamp, exists: true});

        emit BatchRecorded(key, batchId, dataHash, ipfsCID, timestamp);
    }

    function verifyBatch(string calldata batchId)
        external
        view
        returns (bytes32 hash, uint256 ts, bool exists)
    {
        Batch storage b = batches[keccak256(bytes(batchId))];
        return (b.dataHash, b.timestamp, b.exists);
    }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run (from `Blockchain/`): `forge test --match-contract BatchRegistryTest -vv`
Expected: PASS — 5 tests passed (including the fuzz test with 256 runs).

- [ ] **Step 5: Commit**

```bash
cd Blockchain
git add contracts/BatchRegistry.sol contracts/BatchRegistry.t.sol
git commit -m "$(cat <<'EOF'
Add BatchRegistry contract: recordBatch + verifyBatch

Implements F-03 from the PRD (hash on-chain, data off-chain). Access
controlled via OpenZeppelin AccessControl's RECORDER_ROLE.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: BatchRegistry — addHandoff, getHandoffs

**Files:**
- Modify: `Blockchain/contracts/BatchRegistry.sol` (full rewrite, additive)
- Modify: `Blockchain/contracts/BatchRegistry.t.sol` (full rewrite, additive)

**Interfaces:**
- Consumes: everything from Task 2 (`RECORDER_ROLE`, `batches` mapping, `BatchNotFound` error — reused, not redefined)
- Produces: `struct Handoff { address distributor; uint256 timestamp; }`, `event HandoffRecorded(bytes32 indexed batchKey, string batchId, address distributor, uint256 timestamp)`, `function addHandoff(string calldata batchId, address distributor, uint256 timestamp) external`, `function getHandoffs(string calldata batchId) external view returns (Handoff[] memory)` — consumed by Tasks 5-7.

- [ ] **Step 1: Write the failing test additions**

Overwrite `Blockchain/contracts/BatchRegistry.t.sol` with the Task 2 content plus these additions (full file):

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {BatchRegistry} from "./BatchRegistry.sol";

contract BatchRegistryTest is Test {
    BatchRegistry registry;
    address recorder = address(0xBEEF);
    address stranger = address(0xDEAD);

    function setUp() public {
        registry = new BatchRegistry();
        registry.grantRole(registry.RECORDER_ROLE(), recorder);
    }

    // --- recordBatch / verifyBatch ---

    function test_RecordBatch_StoresDataAndEmitsEvent() public {
        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.BatchRecorded(keccak256(bytes("batch-1")), "batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("batch-1");
        assertEq(hash, bytes32(uint256(1)));
        assertEq(ts, 1000);
        assertTrue(exists);
    }

    function test_RecordBatch_RevertsOnDuplicate() public {
        vm.startPrank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchAlreadyExists.selector, "batch-1"));
        registry.recordBatch("batch-1", bytes32(uint256(2)), "cid-2", 2000);
        vm.stopPrank();
    }

    function test_RecordBatch_RevertsWhenUnauthorized() public {
        vm.prank(stranger);
        vm.expectRevert();
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);
    }

    function test_VerifyBatch_ReturnsNotExistsForUnknownBatch() public view {
        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("unknown");
        assertEq(hash, bytes32(0));
        assertEq(ts, 0);
        assertFalse(exists);
    }

    function testFuzz_RecordBatch_SucceedsForArbitraryBatchId(string memory batchId, bytes32 dataHash, uint256 timestamp)
        public
    {
        vm.assume(bytes(batchId).length > 0 && bytes(batchId).length < 200);

        vm.prank(recorder);
        registry.recordBatch(batchId, dataHash, "cid", timestamp);

        (bytes32 hash,, bool exists) = registry.verifyBatch(batchId);
        assertEq(hash, dataHash);
        assertTrue(exists);
    }

    // --- addHandoff / getHandoffs ---

    function test_AddHandoff_StoresEntryAndEmitsEvent() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.HandoffRecorded(keccak256(bytes("batch-1")), "batch-1", address(0xD157), 2000);

        vm.prank(recorder);
        registry.addHandoff("batch-1", address(0xD157), 2000);

        BatchRegistry.Handoff[] memory result = registry.getHandoffs("batch-1");
        assertEq(result.length, 1);
        assertEq(result[0].distributor, address(0xD157));
        assertEq(result[0].timestamp, 2000);
    }

    function test_AddHandoff_AccumulatesMultipleEntries() public {
        vm.startPrank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);
        registry.addHandoff("batch-1", address(0xD157), 2000);
        registry.addHandoff("batch-1", address(0xD158), 3000);
        vm.stopPrank();

        BatchRegistry.Handoff[] memory result = registry.getHandoffs("batch-1");
        assertEq(result.length, 2);
        assertEq(result[1].distributor, address(0xD158));
    }

    function test_AddHandoff_RevertsWhenBatchNotFound() public {
        vm.prank(recorder);
        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchNotFound.selector, "unknown"));
        registry.addHandoff("unknown", address(0xD157), 2000);
    }

    function test_AddHandoff_RevertsWhenUnauthorized() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(stranger);
        vm.expectRevert();
        registry.addHandoff("batch-1", address(0xD157), 2000);
    }

    function test_GetHandoffs_ReturnsEmptyArrayForUnknownBatch() public view {
        BatchRegistry.Handoff[] memory result = registry.getHandoffs("unknown");
        assertEq(result.length, 0);
    }
}
```

- [ ] **Step 2: Run the test to verify it fails**

Run (from `Blockchain/`): `forge build`
Expected: FAIL — compile error, `addHandoff`/`getHandoffs`/`HandoffRecorded` don't exist on `BatchRegistry` yet.

- [ ] **Step 3: Extend the contract**

Overwrite `Blockchain/contracts/BatchRegistry.sol` with the Task 2 content plus these additions (full file):

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

contract BatchRegistry is AccessControl {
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

    mapping(bytes32 => Batch) private batches;
    mapping(bytes32 => Handoff[]) private handoffs;

    error BatchAlreadyExists(string batchId);
    error BatchNotFound(string batchId);

    event BatchRecorded(bytes32 indexed batchKey, string batchId, bytes32 dataHash, string ipfsCID, uint256 timestamp);
    event HandoffRecorded(bytes32 indexed batchKey, string batchId, address distributor, uint256 timestamp);

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    function recordBatch(string calldata batchId, bytes32 dataHash, string calldata ipfsCID, uint256 timestamp)
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (batches[key].exists) revert BatchAlreadyExists(batchId);

        batches[key] = Batch({dataHash: dataHash, ipfsCID: ipfsCID, timestamp: timestamp, exists: true});

        emit BatchRecorded(key, batchId, dataHash, ipfsCID, timestamp);
    }

    function verifyBatch(string calldata batchId)
        external
        view
        returns (bytes32 hash, uint256 ts, bool exists)
    {
        Batch storage b = batches[keccak256(bytes(batchId))];
        return (b.dataHash, b.timestamp, b.exists);
    }

    function addHandoff(string calldata batchId, address distributor, uint256 timestamp)
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (!batches[key].exists) revert BatchNotFound(batchId);

        handoffs[key].push(Handoff({distributor: distributor, timestamp: timestamp}));

        emit HandoffRecorded(key, batchId, distributor, timestamp);
    }

    function getHandoffs(string calldata batchId) external view returns (Handoff[] memory) {
        return handoffs[keccak256(bytes(batchId))];
    }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run (from `Blockchain/`): `forge test --match-contract BatchRegistryTest -vv`
Expected: PASS — 10 tests passed.

- [ ] **Step 5: Commit**

```bash
cd Blockchain
git add contracts/BatchRegistry.sol contracts/BatchRegistry.t.sol
git commit -m "$(cat <<'EOF'
Add addHandoff/getHandoffs to BatchRegistry

Implements F-06 from the PRD: distributor handoff confirmation
recorded as an append-only on-chain history per batch.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: BatchRegistry — addRejection, getRejections

**Files:**
- Modify: `Blockchain/contracts/BatchRegistry.sol` (full rewrite, additive — final contract state)
- Modify: `Blockchain/contracts/BatchRegistry.t.sol` (full rewrite, additive — final test state)

**Interfaces:**
- Consumes: everything from Tasks 2-3 (reused, not redefined)
- Produces: `struct Rejection { address distributor; string reason; string evidenceCID; uint256 timestamp; }`, `event RejectionRecorded(bytes32 indexed batchKey, string batchId, address distributor, string reason, string evidenceCID, uint256 timestamp)`, `function addRejection(string calldata batchId, address distributor, string calldata reason, string calldata evidenceCID, uint256 timestamp) external`, `function getRejections(string calldata batchId) external view returns (Rejection[] memory)` — this is the final, complete contract surface consumed by Tasks 5-7.

- [ ] **Step 1: Write the failing test additions**

Overwrite `Blockchain/contracts/BatchRegistry.t.sol` (full file, Task 2+3 content plus these additions):

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {BatchRegistry} from "./BatchRegistry.sol";

contract BatchRegistryTest is Test {
    BatchRegistry registry;
    address recorder = address(0xBEEF);
    address stranger = address(0xDEAD);

    function setUp() public {
        registry = new BatchRegistry();
        registry.grantRole(registry.RECORDER_ROLE(), recorder);
    }

    // --- recordBatch / verifyBatch ---

    function test_RecordBatch_StoresDataAndEmitsEvent() public {
        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.BatchRecorded(keccak256(bytes("batch-1")), "batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("batch-1");
        assertEq(hash, bytes32(uint256(1)));
        assertEq(ts, 1000);
        assertTrue(exists);
    }

    function test_RecordBatch_RevertsOnDuplicate() public {
        vm.startPrank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchAlreadyExists.selector, "batch-1"));
        registry.recordBatch("batch-1", bytes32(uint256(2)), "cid-2", 2000);
        vm.stopPrank();
    }

    function test_RecordBatch_RevertsWhenUnauthorized() public {
        vm.prank(stranger);
        vm.expectRevert();
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);
    }

    function test_VerifyBatch_ReturnsNotExistsForUnknownBatch() public view {
        (bytes32 hash, uint256 ts, bool exists) = registry.verifyBatch("unknown");
        assertEq(hash, bytes32(0));
        assertEq(ts, 0);
        assertFalse(exists);
    }

    function testFuzz_RecordBatch_SucceedsForArbitraryBatchId(string memory batchId, bytes32 dataHash, uint256 timestamp)
        public
    {
        vm.assume(bytes(batchId).length > 0 && bytes(batchId).length < 200);

        vm.prank(recorder);
        registry.recordBatch(batchId, dataHash, "cid", timestamp);

        (bytes32 hash,, bool exists) = registry.verifyBatch(batchId);
        assertEq(hash, dataHash);
        assertTrue(exists);
    }

    // --- addHandoff / getHandoffs ---

    function test_AddHandoff_StoresEntryAndEmitsEvent() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.HandoffRecorded(keccak256(bytes("batch-1")), "batch-1", address(0xD157), 2000);

        vm.prank(recorder);
        registry.addHandoff("batch-1", address(0xD157), 2000);

        BatchRegistry.Handoff[] memory result = registry.getHandoffs("batch-1");
        assertEq(result.length, 1);
        assertEq(result[0].distributor, address(0xD157));
        assertEq(result[0].timestamp, 2000);
    }

    function test_AddHandoff_AccumulatesMultipleEntries() public {
        vm.startPrank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);
        registry.addHandoff("batch-1", address(0xD157), 2000);
        registry.addHandoff("batch-1", address(0xD158), 3000);
        vm.stopPrank();

        BatchRegistry.Handoff[] memory result = registry.getHandoffs("batch-1");
        assertEq(result.length, 2);
        assertEq(result[1].distributor, address(0xD158));
    }

    function test_AddHandoff_RevertsWhenBatchNotFound() public {
        vm.prank(recorder);
        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchNotFound.selector, "unknown"));
        registry.addHandoff("unknown", address(0xD157), 2000);
    }

    function test_AddHandoff_RevertsWhenUnauthorized() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(stranger);
        vm.expectRevert();
        registry.addHandoff("batch-1", address(0xD157), 2000);
    }

    function test_GetHandoffs_ReturnsEmptyArrayForUnknownBatch() public view {
        BatchRegistry.Handoff[] memory result = registry.getHandoffs("unknown");
        assertEq(result.length, 0);
    }

    // --- addRejection / getRejections ---

    function test_AddRejection_StoresEntryAndEmitsEvent() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.expectEmit(true, false, false, true, address(registry));
        emit BatchRegistry.RejectionRecorded(
            keccak256(bytes("batch-1")), "batch-1", address(0xD157), "Beras berbau tidak normal", "evidence-cid", 2000
        );

        vm.prank(recorder);
        registry.addRejection("batch-1", address(0xD157), "Beras berbau tidak normal", "evidence-cid", 2000);

        BatchRegistry.Rejection[] memory result = registry.getRejections("batch-1");
        assertEq(result.length, 1);
        assertEq(result[0].distributor, address(0xD157));
        assertEq(result[0].reason, "Beras berbau tidak normal");
        assertEq(result[0].evidenceCID, "evidence-cid");
        assertEq(result[0].timestamp, 2000);
    }

    function test_AddRejection_RevertsWhenBatchNotFound() public {
        vm.prank(recorder);
        vm.expectRevert(abi.encodeWithSelector(BatchRegistry.BatchNotFound.selector, "unknown"));
        registry.addRejection("unknown", address(0xD157), "reason", "cid", 2000);
    }

    function test_AddRejection_RevertsWhenUnauthorized() public {
        vm.prank(recorder);
        registry.recordBatch("batch-1", bytes32(uint256(1)), "cid-1", 1000);

        vm.prank(stranger);
        vm.expectRevert();
        registry.addRejection("batch-1", address(0xD157), "reason", "cid", 2000);
    }

    function test_GetRejections_ReturnsEmptyArrayForUnknownBatch() public view {
        BatchRegistry.Rejection[] memory result = registry.getRejections("unknown");
        assertEq(result.length, 0);
    }
}
```

- [ ] **Step 2: Run the test to verify it fails**

Run (from `Blockchain/`): `forge build`
Expected: FAIL — compile error, `addRejection`/`getRejections`/`RejectionRecorded` don't exist yet.

- [ ] **Step 3: Extend the contract to its final state**

Overwrite `Blockchain/contracts/BatchRegistry.sol` (full file):

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.34;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

contract BatchRegistry is AccessControl {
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

    mapping(bytes32 => Batch) private batches;
    mapping(bytes32 => Handoff[]) private handoffs;
    mapping(bytes32 => Rejection[]) private rejections;

    error BatchAlreadyExists(string batchId);
    error BatchNotFound(string batchId);

    event BatchRecorded(bytes32 indexed batchKey, string batchId, bytes32 dataHash, string ipfsCID, uint256 timestamp);
    event HandoffRecorded(bytes32 indexed batchKey, string batchId, address distributor, uint256 timestamp);
    event RejectionRecorded(
        bytes32 indexed batchKey, string batchId, address distributor, string reason, string evidenceCID, uint256 timestamp
    );

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    function recordBatch(string calldata batchId, bytes32 dataHash, string calldata ipfsCID, uint256 timestamp)
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (batches[key].exists) revert BatchAlreadyExists(batchId);

        batches[key] = Batch({dataHash: dataHash, ipfsCID: ipfsCID, timestamp: timestamp, exists: true});

        emit BatchRecorded(key, batchId, dataHash, ipfsCID, timestamp);
    }

    function verifyBatch(string calldata batchId)
        external
        view
        returns (bytes32 hash, uint256 ts, bool exists)
    {
        Batch storage b = batches[keccak256(bytes(batchId))];
        return (b.dataHash, b.timestamp, b.exists);
    }

    function addHandoff(string calldata batchId, address distributor, uint256 timestamp)
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (!batches[key].exists) revert BatchNotFound(batchId);

        handoffs[key].push(Handoff({distributor: distributor, timestamp: timestamp}));

        emit HandoffRecorded(key, batchId, distributor, timestamp);
    }

    function getHandoffs(string calldata batchId) external view returns (Handoff[] memory) {
        return handoffs[keccak256(bytes(batchId))];
    }

    function addRejection(
        string calldata batchId,
        address distributor,
        string calldata reason,
        string calldata evidenceCID,
        uint256 timestamp
    )
        external
        onlyRole(RECORDER_ROLE)
    {
        bytes32 key = keccak256(bytes(batchId));
        if (!batches[key].exists) revert BatchNotFound(batchId);

        rejections[key].push(
            Rejection({distributor: distributor, reason: reason, evidenceCID: evidenceCID, timestamp: timestamp})
        );

        emit RejectionRecorded(key, batchId, distributor, reason, evidenceCID, timestamp);
    }

    function getRejections(string calldata batchId) external view returns (Rejection[] memory) {
        return rejections[keccak256(bytes(batchId))];
    }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run (from `Blockchain/`): `forge test --match-contract BatchRegistryTest -vv`
Expected: PASS — 14 tests passed.

- [ ] **Step 5: Commit**

```bash
cd Blockchain
git add contracts/BatchRegistry.sol contracts/BatchRegistry.t.sol
git commit -m "$(cat <<'EOF'
Add addRejection/getRejections to BatchRegistry

Implements F-10 from the PRD: distributor rejection (reason + photo
evidence CID) recorded as an append-only on-chain history per batch.
BatchRegistry now covers F-03, F-06 and F-10 in full.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: Hardhat/viem integration test

**Files:**
- Create: `Blockchain/test/BatchRegistry.ts`

**Interfaces:**
- Consumes: the complete `BatchRegistry` contract from Task 4 (`RECORDER_ROLE`, `recordBatch`, `verifyBatch`, `addHandoff`, `getHandoffs`, `addRejection`, `getRejections`, `grantRole` inherited from `AccessControl`)
- Produces: nothing new — this is a test-only deliverable, run as part of `npm run test -w Blockchain`

- [ ] **Step 1: Write the test**

Create `Blockchain/test/BatchRegistry.ts`:

```ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { keccak256, toBytes } from "viem";

import { network } from "hardhat";

describe("BatchRegistry", async function () {
  const { viem } = await network.create();
  const [, backend, distributor] = await viem.getWalletClients();

  async function deployRegistry() {
    const registry = await viem.deployContract("BatchRegistry");
    const recorderRole = await registry.read.RECORDER_ROLE();
    await registry.write.grantRole([recorderRole, backend.account.address]);
    return registry;
  }

  it("records a batch, adds a handoff and a rejection, then verifies the batch", async function () {
    const registry = await deployRegistry();

    const batchId = "batch-e2e-1";
    const dataHash = keccak256(toBytes("sample batch payload"));

    await viem.assertions.emit(
      registry.write.recordBatch([batchId, dataHash, "cid-1", 1_000n], {
        account: backend.account,
      }),
      registry,
      "BatchRecorded",
    );

    await viem.assertions.emit(
      registry.write.addHandoff(
        [batchId, distributor.account.address, 2_000n],
        { account: backend.account },
      ),
      registry,
      "HandoffRecorded",
    );

    await viem.assertions.emit(
      registry.write.addRejection(
        [batchId, distributor.account.address, "Kemasan rusak", "evidence-cid", 3_000n],
        { account: backend.account },
      ),
      registry,
      "RejectionRecorded",
    );

    const [hash, ts, exists] = await registry.read.verifyBatch([batchId]);
    assert.equal(hash, dataHash);
    assert.equal(ts, 1_000n);
    assert.equal(exists, true);

    const handoffs = await registry.read.getHandoffs([batchId]);
    assert.equal(handoffs.length, 1);
    assert.equal(
      handoffs[0].distributor.toLowerCase(),
      distributor.account.address.toLowerCase(),
    );

    const rejections = await registry.read.getRejections([batchId]);
    assert.equal(rejections.length, 1);
    assert.equal(rejections[0].reason, "Kemasan rusak");
    assert.equal(rejections[0].evidenceCID, "evidence-cid");
  });

  it("rejects recordBatch from an account without RECORDER_ROLE", async function () {
    const registry = await deployRegistry();

    await viem.assertions.revert(
      registry.write.recordBatch(
        ["batch-unauthorized", keccak256(toBytes("x")), "cid", 1_000n],
        { account: distributor.account },
      ),
    );
  });
});
```

- [ ] **Step 2: Run the test to verify it fails first (sanity check the harness sees it)**

Run (from `Blockchain/`): `npx hardhat test nodejs --grep "unauthorized"`
Expected: this specific test should already PASS if Task 4 is correctly committed (there's no red step here since the contract already exists) — run it anyway to confirm the test file is discovered and executes. If it errors with "no tests found" or an import error, fix the file before continuing.

- [ ] **Step 3: Run the full test file**

Run (from `Blockchain/`): `npx hardhat test nodejs`
Expected: PASS — 2 passing.

- [ ] **Step 4: Commit**

```bash
cd Blockchain
git add test/BatchRegistry.ts
git commit -m "$(cat <<'EOF'
Add Hardhat/viem integration test for BatchRegistry

Exercises the full deploy -> recordBatch -> addHandoff -> addRejection
-> verifyBatch flow through a viem client, complementing the
exhaustive Foundry unit/fuzz tests.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Ignition deployment module + Polygon Amoy network config

**Files:**
- Create: `Blockchain/ignition/modules/BatchRegistry.ts`
- Modify: `Blockchain/hardhat.config.ts`
- Modify: `Blockchain/.env.example`

**Interfaces:**
- Consumes: the `BatchRegistry` contract from Task 4 (deployed by name only, no constructor args)
- Produces: an Ignition module named `BatchRegistryModule` importable by future deploy commands (`npx hardhat ignition deploy ignition/modules/BatchRegistry.ts --network polygonAmoy`); a `polygonAmoy` network entry in Hardhat config

- [ ] **Step 1: Create the Ignition module**

Create `Blockchain/ignition/modules/BatchRegistry.ts`:

```ts
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("BatchRegistryModule", (m) => {
  const registry = m.contract("BatchRegistry");

  return { registry };
});
```

- [ ] **Step 2: Add the `polygonAmoy` network to hardhat.config.ts**

Read `Blockchain/hardhat.config.ts` first, then add a `polygonAmoy` entry to the `networks` object, alongside the existing `sepolia` entry:

```ts
    polygonAmoy: {
      type: "http",
      chainType: "l1",
      url: configVariable("POLYGON_AMOY_RPC_URL"),
      accounts: [configVariable("POLYGON_AMOY_PRIVATE_KEY")],
    },
```

- [ ] **Step 3: Add the corresponding variables to .env.example**

Read `Blockchain/.env.example` first, then append:

```
POLYGON_AMOY_RPC_URL=
POLYGON_AMOY_PRIVATE_KEY=
```

- [ ] **Step 4: Verify the config loads and the module resolves**

Run (from `Blockchain/`):
```bash
npx tsc --noEmit
npx hardhat compile
```
Expected: both exit 0 — no type errors in `hardhat.config.ts`, and the Ignition module file is valid TypeScript (Ignition modules aren't executed by `compile`, but a syntax/type error in the file would still surface here since it's part of the same `tsconfig.json` project).

- [ ] **Step 5: Commit**

```bash
cd Blockchain
git add ignition/modules/BatchRegistry.ts hardhat.config.ts .env.example
git commit -m "$(cat <<'EOF'
Add BatchRegistry Ignition module and Polygon Amoy network config

Mumbai (the testnet the PRD names) was deprecated in April 2024;
Polygon Amoy is the current replacement testnet, added here as
polygonAmoy alongside the existing sepolia entry.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 7: Demo script — record a batch, generate its QR code

**Files:**
- Modify: `Blockchain/package.json` (add `qrcode` + `@types/qrcode` devDependencies)
- Create: `Blockchain/scripts/demo-record-and-qr.ts`
- Modify: `.gitignore` (repo root — ignore `Blockchain/scripts/output/`)

**Interfaces:**
- Consumes: the complete `BatchRegistry` contract from Task 4
- Produces: a runnable script (`npx hardhat run scripts/demo-record-and-qr.ts`) that writes a QR PNG to `scripts/output/<batchId>.png` — this is the concrete proof that hash-on-chain -> QR-code (F-03 -> F-04) works, and the reference implementation for Aryabima's real Backend endpoint

- [ ] **Step 1: Add the qrcode dependency**

Run (from the repo root, `/home/hans/Dokumen/JejakPangan`):
```bash
npm install --workspace Blockchain --save-dev qrcode @types/qrcode
```
Expected: `Blockchain/package.json` gains `qrcode` and `@types/qrcode` under `devDependencies`; `package-lock.json` updates.

- [ ] **Step 2: Ignore the demo script's output directory**

Read the repo root `.gitignore` first, then add this line under the existing "Artefak Blockchain" section:
```
Blockchain/scripts/output/
```

- [ ] **Step 3: Write the demo script**

Create `Blockchain/scripts/demo-record-and-qr.ts`:

```ts
import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

import QRCode from "qrcode";

import { network } from "hardhat";

const VERIFY_BASE_URL = "https://jejakpangan.id/verify";
const OUTPUT_DIR = path.join(import.meta.dirname, "output");

interface SampleBatch {
  batchId: string;
  farmerName: string;
  riceVariety: string;
  harvestDate: string;
  weightKg: string;
  ipfsCID: string;
  iotAvgTemp: string;
  iotAvgHumidity: string;
}

function buildDataHash(fields: SampleBatch): `0x${string}` {
  const concatenated =
    fields.batchId +
    fields.farmerName.trim().toLowerCase() +
    fields.riceVariety +
    fields.harvestDate +
    fields.weightKg +
    fields.ipfsCID +
    fields.iotAvgTemp +
    fields.iotAvgHumidity;

  const hash = createHash("sha256").update(concatenated).digest("hex");
  return `0x${hash}`;
}

async function main() {
  const { viem } = await network.create();
  const [deployer] = await viem.getWalletClients();

  const registry = await viem.deployContract("BatchRegistry");
  console.log(`BatchRegistry deployed at ${registry.address}`);

  const recorderRole = await registry.read.RECORDER_ROLE();
  await registry.write.grantRole([recorderRole, deployer.account.address]);

  const sampleBatch: SampleBatch = {
    batchId: randomUUID(),
    farmerName: "Pak Slamet",
    riceVariety: "IR64",
    harvestDate: "2026-09-01",
    weightKg: "250.50",
    ipfsCID: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
    iotAvgTemp: "28.4",
    iotAvgHumidity: "62.1",
  };

  const dataHash = buildDataHash(sampleBatch);
  const timestamp = BigInt(Math.floor(Date.now() / 1000));

  await registry.write.recordBatch([
    sampleBatch.batchId,
    dataHash,
    sampleBatch.ipfsCID,
    timestamp,
  ]);
  console.log(`Batch ${sampleBatch.batchId} recorded with hash ${dataHash}`);

  const [onChainHash, onChainTs, exists] = await registry.read.verifyBatch([
    sampleBatch.batchId,
  ]);
  if (onChainHash !== dataHash || !exists) {
    throw new Error("verifyBatch did not return the data we just recorded");
  }
  console.log(
    `verifyBatch confirms: hash=${onChainHash} ts=${onChainTs} exists=${exists}`,
  );

  const verifyUrl = `${VERIFY_BASE_URL}/${sampleBatch.batchId}`;
  await mkdir(OUTPUT_DIR, { recursive: true });
  const outputPath = path.join(OUTPUT_DIR, `${sampleBatch.batchId}.png`);
  await QRCode.toFile(outputPath, verifyUrl);

  console.log(`QR code for ${verifyUrl} written to ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
```

- [ ] **Step 4: Run the script and verify the output**

Run (from `Blockchain/`): `npx hardhat run scripts/demo-record-and-qr.ts`
Expected: exits 0, prints the deployed address, the recorded batch ID + hash, the `verifyBatch` confirmation line, and the QR output path. Then check the file exists:
```bash
ls -la scripts/output/
```
Expected: exactly one `<uuid>.png` file, non-empty.

- [ ] **Step 5: Commit**

```bash
cd Blockchain
git add package.json ../package-lock.json scripts/demo-record-and-qr.ts ../.gitignore
git commit -m "$(cat <<'EOF'
Add demo script: record a batch on-chain, generate its QR code

Proves the F-03 -> F-04 path end to end (SHA-256 hash matching the
PRD's exact field-concatenation order, recorded via BatchRegistry,
then a QR PNG pointing at the public verification URL) against a
local Hardhat network. Reference implementation for the real Backend
commit endpoint.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 8: Full verification pass + README note

**Files:**
- Modify: `Blockchain/README.md`

**Interfaces:**
- Consumes: everything from Tasks 1-7
- Produces: nothing new — this task's job is to prove the whole thing works together and leave a short pointer for the next reader

- [ ] **Step 1: Run the full test suite**

Run (from `Blockchain/`): `npm run test`
Expected: PASS — this runs `hardhat test && forge test` per the existing `package.json` script. All Solidity tests (via both Hardhat's native runner and Foundry), the TS integration test, and no failures.

- [ ] **Step 2: Run the typecheck**

Run (from `Blockchain/`): `npx tsc --noEmit`
Expected: exits 0, no errors.

- [ ] **Step 3: Re-run the demo script once more as an end-to-end smoke test**

Run (from `Blockchain/`): `npx hardhat run scripts/demo-record-and-qr.ts`
Expected: exits 0 (each run uses a fresh local network + a fresh random `batchId`, so this is safe to re-run any number of times).

- [ ] **Step 4: Add a short README pointer**

Read `Blockchain/README.md` first, then add a new section after the existing "Perintah yang sering dipakai" section:

```markdown
## Smart contract: BatchRegistry

`contracts/BatchRegistry.sol` adalah kontrak inti (F-03/F-06/F-10 di PRD):
`recordBatch`, `verifyBatch`, `addHandoff`, `addRejection`. Akses ditulis
dibatasi lewat OpenZeppelin `AccessControl` (`RECORDER_ROLE`) — hanya wallet
backend yang di-grant role ini yang bisa menulis.

Lihat desain lengkapnya di
`docs/superpowers/specs/2026-09-14-batch-registry-smart-contract-design.md`.

Coba end-to-end (deploy lokal → record batch → generate QR PNG):
```bash
npx hardhat run scripts/demo-record-and-qr.ts
```
```

- [ ] **Step 5: Commit**

```bash
cd Blockchain
git add README.md
git commit -m "$(cat <<'EOF'
Document BatchRegistry in Blockchain README

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```
