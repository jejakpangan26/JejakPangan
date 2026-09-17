# Blockchain — JejakPangan

Folder ini di-setup oleh tim blockchain.

- **Kalau tooling-nya berbasis Node** (Hardhat, Truffle, Foundry + skrip JS):
  cukup ada `package.json` di folder ini, dan dependensinya otomatis ikut
  ter-install saat `npm install` di root. Tidak ada konfigurasi tambahan.
- **Kalau tooling-nya di luar npm** (Foundry murni, dsb.): folder ini akan
  diabaikan oleh npm tanpa menimbulkan error, dan langkah instalasinya
  ditulis di file ini.

Artefak build (`artifacts/`, `cache/`, `out/`, `broadcast/`, `typechain-types/`)
sudah masuk `.gitignore` root.

## Setup (Hardhat 3 + Foundry hybrid + OpenZeppelin)

Stack di folder ini: **Hardhat 3** (TypeScript, viem, Ignition untuk deploy)
digabung dengan **Foundry** (test Solidity cepat + fuzzing) lewat plugin
`@nomicfoundation/hardhat-foundry`. Kontrak dan test Solidity sama-sama ada
di `contracts/`; test TypeScript ada di `test/`. `foundry.toml` adalah satu
sumber kebenaran untuk remappings — Hardhat otomatis ikut baca dari situ.

1. **Foundry** (forge/cast/anvil) harus terpasang di sistem — bukan lewat
   npm. Install sekali via:
   ```bash
   curl -L https://foundry.paradigm.xyz | bash
   foundryup
   ```
2. Dependensi Node (Hardhat, hardhat-foundry, hardhat-toolbox-viem,
   @openzeppelin/contracts, dst) ikut ter-install otomatis saat `npm install`
   di root repo.
3. `lib/forge-std` **tidak** di-commit ke git (lihat root `.gitignore`).
   Vendor sekali per clone dengan:
   ```bash
   cd Blockchain
   forge install foundry-rs/forge-std --no-git --root "$(pwd)"
   ```
   (`--no-git` supaya tidak dibuat sebagai git submodule di dalam monorepo ini.)

### Perintah yang sering dipakai

```bash
npm run compile -w Blockchain     # hardhat compile
npm run test -w Blockchain        # hardhat test (Solidity + TS) lalu forge test
npm run test:forge -w Blockchain  # forge test -vvv saja
npm run dev -w Blockchain         # hardhat node (local chain)
```

OpenZeppelin dipakai lewat `@openzeppelin/contracts` (npm). Import yang sama
persis jalan di Hardhat maupun Foundry, contoh (dipakai betulan di
`BatchRegistry.sol`):

```solidity
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
```

### Konfigurasi jaringan (Sepolia & Polygon Amoy)

`hardhat.config.ts` memakai `configVariable("SEPOLIA_RPC_URL")`,
`configVariable("POLYGON_AMOY_RPC_URL")`, dkk. Ini **bukan** dotenv otomatis
— isi lewat environment variable biasa (`export POLYGON_AMOY_RPC_URL=...`)
atau, khusus private key, simpan lebih aman lewat keystore bawaan Hardhat:

```bash
npx hardhat --cwd Blockchain keystore set POLYGON_AMOY_PRIVATE_KEY
```

`.env.example` di folder ini cuma daftar nama variabel yang dibutuhkan
(Sepolia dan Polygon Amoy).

**Polygon Amoy** adalah testnet pilot yang dipakai proyek ini — PRD awalnya
menyebut "Mumbai", tapi testnet itu sudah deprecated oleh Polygon sejak
April 2024, jadi diganti Amoy (fungsinya sama: deploy gratis buat pilot
sebelum mainnet, tetap EVM-compatible).

Deploy ke Amoy pakai Hardhat Ignition:

```bash
npx hardhat ignition deploy ignition/modules/BatchRegistry.ts --network polygonAmoy
```

## Smart Contract: BatchRegistry

### Tujuan

`contracts/BatchRegistry.sol` adalah registry on-chain yang jadi jangkar
(anchor) data ketertelusuran beras untuk pilot JejakPangan. Ini kontrak di
balik empat fitur PRD:

- **F-03** — Pencatatan Hash On-Chain (Polygon)
- **F-04** — Generate & Cetak QR Code (hash on-chain adalah prasyaratnya;
  QR sendiri dibuat off-chain — lihat bagian Demo Script di bawah)
- **F-06** — Konfirmasi Penerimaan Distributor (handoff)
- **F-10** — Penolakan Batch oleh Distributor (rejection)

Prinsip dari PRD (Bagian 4.2): **hash on-chain, data off-chain**. Hanya
hash SHA-256 dari data batch (dihitung backend) yang ditulis ke chain.
Kontrak ini tidak pernah menerima atau menghitung data asli petani/batch.

### Struct & penyimpanan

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

mapping(bytes32 => Batch) private batches;         // key = keccak256(bytes(batchId))
mapping(bytes32 => Handoff[]) private handoffs;     // key sama
mapping(bytes32 => Rejection[]) private rejections; // key sama
```

**Kenapa key mapping-nya `keccak256(bytes(batchId))`, bukan `string`
langsung:** key `string` di mapping Solidity lebih boros gas untuk di-hash
internal tiap baca/tulis dibanding `bytes32` yang sudah dihitung duluan.
Karena `batchId` selalu UUID v4 (format tetap, di-generate off-chain),
hash sekali per panggilan jadi murah dan bikin gas `mapping(bytes32 => ...)`
lebih hemat dibanding `mapping(string => ...)`. String `batchId` aslinya
tetap diterima sebagai parameter fungsi publik (persis sesuai signature
PRD) dan tetap ikut di-emit di setiap event, jadi tidak ada yang hilang
untuk indexing off-chain — cuma key penyimpanan internalnya yang berubah.

### Daftar fungsi

```solidity
function recordBatch(string calldata batchId, bytes32 dataHash, string calldata ipfsCID, uint256 timestamp)
    external onlyRole(RECORDER_ROLE)
```
Revert dengan `BatchAlreadyExists(batchId)` kalau batch itu sudah pernah
direkam — sekali direkam, tidak bisa ditimpa (PRD: "Setelah on-chain, data
tidak dapat diubah tanpa terdeteksi"). Emit `BatchRecorded`.

```solidity
function verifyBatch(string calldata batchId)
    external view returns (bytes32 hash, uint256 ts, bool exists)
```
Baca-saja, tidak pernah revert. Kalau batch tidak ada, balikin nilai nol
dan `exists: false` (sesuai AC07-F-05 di PRD — halaman konsumen tampilkan
"Data Integrity Warning" kalau hash tidak cocok atau batch tidak
ditemukan, bukan error).

```solidity
function getBatch(string calldata batchId)
    external view returns (bytes32 dataHash, string memory ipfsCID, uint256 timestamp, bool exists)
```
Sama seperti `verifyBatch` tapi ikut balikin `ipfsCID` — `verifyBatch`
signature-nya fix sesuai PRD (cuma 3 nilai), jadi fungsi ini ditambahkan
terpisah supaya CID foto kemasan yang tersimpan tetap bisa dibaca on-chain,
tidak cuma bisa didapat dari event log.

```solidity
function addHandoff(string calldata batchId, address distributor, uint256 timestamp)
    external onlyRole(RECORDER_ROLE)

function getHandoffs(string calldata batchId) external view returns (Handoff[] memory)
```
`addHandoff` revert dengan `BatchNotFound(batchId)` kalau batch belum
pernah direkam. Riwayat handoff disimpan sebagai array yang terus
bertambah (append-only) per batch — `getHandoffs` balikin array kosong
(bukan revert) untuk batchId yang tidak dikenal.

```solidity
function addRejection(string calldata batchId, address distributor, string calldata reason, string calldata evidenceCID, uint256 timestamp)
    external onlyRole(RECORDER_ROLE)

function getRejections(string calldata batchId) external view returns (Rejection[] memory)
```
Pola sama seperti handoff. `reason` diisi alasan dari dropdown/teks bebas
di PRD (F-10: "Beras berbau tidak normal", "Ditemukan kutu", dst — divalidasi
di backend, disimpan apa adanya). `evidenceCID` adalah CID IPFS dari foto
bukti kondisi beras bermasalah yang wajib diupload distributor saat
menolak batch.

### Access control

`BatchRegistry` inherit OpenZeppelin `AccessControl`. Deployer otomatis
dapat `DEFAULT_ADMIN_ROLE` (bisa grant/revoke `RECORDER_ROLE` ke alamat
manapun tanpa perlu redeploy — misalnya buat rotasi wallet backend, atau
tambah signer kedua). Empat fungsi tulis di atas semuanya dibatasi
`onlyRole(RECORDER_ROLE)`; dua fungsi baca (`verifyBatch`, `getBatch`,
`getHandoffs`, `getRejections`) terbuka untuk siapa saja — sesuai PRD,
halaman verifikasi konsumen (`/api/verify/:batchId`) publik tanpa login.

Custom error (`BatchAlreadyExists`, `BatchNotFound`) dipakai alih-alih
`require` dengan string — lebih hemat gas dan kasih backend alasan yang
gampang dipetakan ke kode error HTTP.

### Setelah deploy: grant RECORDER_ROLE

`BatchRegistryModule` (Ignition) cuma deploy kontraknya — **tidak ada
wallet yang otomatis dapat `RECORDER_ROLE`** setelah deploy. Sebelum
backend bisa memanggil `recordBatch`/`addHandoff`/`addRejection`, admin
(wallet deployer, pemegang `DEFAULT_ADMIN_ROLE`) harus grant role itu ke
wallet backend secara manual:

```bash
cast send <BATCH_REGISTRY_ADDRESS> \
  "grantRole(bytes32,address)" \
  $(cast keccak "RECORDER_ROLE") \
  <BACKEND_WALLET_ADDRESS> \
  --rpc-url $POLYGON_AMOY_RPC_URL \
  --private-key $DEPLOYER_PRIVATE_KEY
```

Tanpa langkah ini, setiap panggilan tulis dari backend akan revert dengan
`AccessControlUnauthorizedAccount`.

### Testing

- **Foundry** (`contracts/BatchRegistry.t.sol`) — unit test cepat + fuzz:
  happy path tiap fungsi (state + event), revert kalau caller tidak punya
  `RECORDER_ROLE`, revert kalau batchId duplikat (`recordBatch`) atau
  belum ada (`addHandoff`/`addRejection`), array kosong untuk batchId
  tidak dikenal, fuzz test untuk `recordBatch` dengan batchId acak.
- **Hardhat/viem** (`test/BatchRegistry.ts`) — satu test integrasi yang
  jalanin urutan lengkap deploy → `recordBatch` → `addHandoff` →
  `addRejection` → `verifyBatch` lewat client `viem`, sebagai pelengkap
  test Foundry yang sudah cover edge case secara mendetail.

Jalankan semuanya sekaligus: `npm run test -w Blockchain`.

### Demo script: hash on-chain → QR Code

Coba end-to-end (deploy lokal → record batch → generate QR PNG):
```bash
npx hardhat run scripts/demo-record-and-qr.ts
```

Logika hashing-nya ada di `scripts/build-data-hash.ts` (fungsi
`buildDataHash`, dipakai juga oleh test fixture
`test/buildDataHash.test.ts`) — ini referensi yang harus direplikasi
persis sama oleh implementasi Backend beneran:

- Field digabung dengan urutan sesuai PRD F-03: `batchId`, `farmerName`,
  `riceVariety`, `harvestDate`, `weightKg`, `ipfsCID`, `iotAvgTemp`,
  `iotAvgHumidity`, **dipisah pakai delimiter `|`** (mencegah tabrakan
  antar-field — tanpa delimiter, `riceVariety="IR6"` +
  `harvestDate="42026-09-01"` bisa menghasilkan hash yang sama persis
  dengan `riceVariety="IR64"` + `harvestDate="2026-09-01"`).
- `farmerName` adalah satu-satunya field yang dinormalisasi sebelum
  di-hash (`lowercase` + `trim`, sesuai PRD) — field lain di-hash apa
  adanya.
- Kontrak format angka: `weightKg` harus string desimal 2 angka tetap
  (contoh `"250.50"`), `iotAvgTemp`/`iotAvgHumidity` string desimal atau
  literal `"N/A"` saat sensor timeout — backend wajib serialize angka ke
  format string persis ini sebelum hashing, jangan andalkan konversi
  number-ke-string default JS.
- Hash dihitung dengan `crypto.createHash("sha256")` di Node — persis
  yang harus dilakukan backend secara off-chain.

Dependensi baru untuk demo ini: `qrcode`, `@types/qrcode`.

### Yang belum termasuk (di luar scope kontrak ini)

- REST API Backend beneran (`/api/batches/:id/commit`,
  `/api/verify/:batchId`, dst) — itu tanggung jawab workspace Backend,
  bukan Blockchain.
- Upload IPFS/Pinata — kontrak cuma menyimpan string CID hasilnya.
- Integrasi IoT — rata-rata data IoT jadi input hash off-chain yang
  dihitung backend; kontrak tidak peduli bagaimana hash itu didapat.
- Skor kemurnian computer vision (F-12) — opsional/ditunda sesuai PRD.
- Deploy mainnet — pilot cuma target testnet (Polygon Amoy).
