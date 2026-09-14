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

### Setelah deploy: grant RECORDER_ROLE

`BatchRegistryModule` cuma deploy kontraknya — **tidak ada wallet yang otomatis
dapat `RECORDER_ROLE`** setelah deploy. Sebelum backend bisa memanggil
`recordBatch`/`addHandoff`/`addRejection`, admin (wallet deployer, pemegang
`DEFAULT_ADMIN_ROLE`) harus grant role itu ke wallet backend secara manual:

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

OpenZeppelin dipakai lewat `@openzeppelin/contracts` (npm). Import yang sama
persis jalan di Hardhat maupun Foundry, contoh:

```solidity
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
```

### Konfigurasi jaringan (Sepolia)

`hardhat.config.ts` memakai `configVariable("SEPOLIA_RPC_URL")` dkk. Ini
**bukan** dotenv otomatis — isi lewat environment variable biasa
(`export SEPOLIA_RPC_URL=...`) atau, khusus private key, simpan lebih aman
lewat keystore bawaan Hardhat:

```bash
npx hardhat --cwd Blockchain keystore set SEPOLIA_PRIVATE_KEY
```

`.env.example` di folder ini cuma daftar nama variabel yang dibutuhkan.
