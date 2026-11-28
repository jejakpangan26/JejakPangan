# JejakPangan

Monorepo berisi tiga bagian yang tetap terpisah, tapi dikelola dari satu tempat:

```
JejakPangan/
├── Frontend/      React + Vite + Tailwind
├── Backend/       API, ingestion data, integrasi blockchain
├── Blockchain/    Smart contract ERC-1155 JejakPanganBatch (Hardhat 3)
├── scripts/       Helper untuk menjalankan workspace
└── package.json   Root workspace — satu pintu untuk semuanya
```

## Setup (untuk QA / anggota baru)

Butuh **Node.js 22.13+** (syarat Hardhat 3 di workspace Blockchain) dan **npm 10+**. Cek dengan `node -v` dan `npm -v`.

```bash
git clone <url-repo>
cd JejakPangan
npm install
```

**Cukup itu.** Satu `npm install` di root memasang dependensi Frontend, Backend,
dan Blockchain sekaligus — tidak perlu masuk ke tiap folder satu per satu.

## Menjalankan

Semua perintah dijalankan dari **root**:

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menyalakan Frontend + Backend sekaligus |
| `npm run dev:all` | Broker MQTT + Backend + Frontend + simulator IoT sekaligus, untuk uji alur lengkap tanpa perangkat keras. Broker dilewati kalau port 1883 sudah dipakai Mosquitto |
| `npm run dev:mqtt` / `npm run dev:sim` | Broker MQTT saja / simulator IoT saja (profil `premium`) |
| `npm run dev:fe` | Frontend saja |
| `npm run dev:be` | Backend saja |
| `npm run build` | Build semua workspace yang punya script `build` |
| `npm run lint` | Lint semua workspace yang punya script `lint` |
| `npm run test` | Test semua workspace yang punya script `test` |
| `npm run cek` | Cek kesiapan integrasi: Supabase, blockchain, Pinata, IoT |
| `npm run cek:push` | Pemeriksaan sebelum push (lint + unit test), tanpa push |
| `npm run clean` | Hapus semua `node_modules` dan hasil build |

Workspace yang belum dibuat akan dilewati secara otomatis, bukan menggagalkan
perintah. Jadi `npm run dev` tetap jalan meski Backend dan Blockchain masih kosong.

## Menambah dependency

Dijalankan dari root, arahkan ke workspace tujuan dengan `--workspace`:

```bash
npm install axios --workspace Frontend
npm install express --workspace Backend
npm install -D vitest --workspace Backend
```

Untuk tool yang dipakai seluruh repo (prettier, husky, dsb.):

```bash
npm install -D prettier -w
```

## Aturan penting

- **Jangan jalankan `npm install` di dalam `Frontend/`, `Backend/`, atau
  `Blockchain/`.** Itu membuat `node_modules` dan `package-lock.json` terpisah
  yang menyimpang dari lockfile root. Selalu dari root dengan `--workspace`.
- **Hanya ada satu `package-lock.json`**, yaitu di root. File itu harus di-commit
  supaya versi dependensi QA persis sama dengan versi tim.
- **File `.env` tidak di-commit.** Setiap workspace yang butuh env sebaiknya
  menyertakan `.env.example` — file itu dikecualikan dari `.gitignore`.

## Keamanan dependency

Cek dengan `npm audit`. Hostinger juga memindai paket yang terpasang di hosting.

- **Jangan `npm audit fix --force`.** Perintah itu menurunkan Hardhat ke 2.x dan
  merusak workspace Blockchain.
- Perbarui hanya ke versi yang **sudah dirilis minimal 14 hari**. Paket yang
  baru dibajak biasanya ketahuan dan ditarik dalam hitungan hari.

  ```powershell
  npm audit fix --before=$((Get-Date).AddDays(-14).ToString('yyyy-MM-dd'))
  ```

  ```bash
  npm audit fix --before=$(date -d '-14 days' +%F)
  ```

- `overrides` di `package.json` root memaksa versi aman untuk dependency yang
  belum diperbarui pembuatnya: zod 4 untuk `@reown/appkit-wallet` dan
  `@coinbase/cdp-sdk`, serta glob 14 + minimatch 11 untuk mocha. Hapus
  override bila paket induknya sudah memakai versi aman sendiri.
- npm tidak menerapkan override baru ke entri yang sudah ada di lockfile.
  Hapus dulu entri `packages[...]` terkait di `package-lock.json`, lalu
  `npm install`.
- **Sisa yang diketahui (29 Nov 2026):** 13 temuan high, semuanya zod 3 milik
  Hardhat 3 (alat compile dan test smart contract). Belum ada zod 3 yang
  ditambal, dan Hardhat belum pindah ke zod 4. Paket ini tidak ikut ke browser
  maupun API.
- Windows: bila `npm install` gagal `EBUSY ... edr.win32-x64-msvc.node`, file
  itu sedang dipakai ekstensi VS Code **Hardhat Solidity**. Pilih *Disable
  (Workspace)* pada ekstensi itu, jalankan install, lalu *Enable* lagi.

## Alur kerja tim

Branch protection GitHub tidak tersedia untuk repo privat di paket gratis, jadi
`main` dijaga dua lapis:

1. **Pemeriksaan sebelum push, otomatis di laptop.** Setelah `npm install`,
   setiap `git push` menjalankan ESLint dan unit test Frontend, Backend, dan
   Hardhat (sekitar satu menit). Bila ada yang gagal, push dibatalkan dan
   penyebabnya ditampilkan. Jalankan manual dengan `npm run cek:push`.
   Hanya untuk darurat: `git push --no-verify` (CI tetap memeriksa).
2. **CI/CD di GitHub Actions** ([.github/workflows/cicd.yml](.github/workflows/cicd.yml))
   setelah push: ESLint, unit test + coverage, Slither, E2E Cypress
   ([e2e/](e2e/README.md)), SonarQube, lalu deploy otomatis (bagian berikut).

Kesepakatan tim:

- Kerjakan perubahan di branch sendiri, lalu buka **Pull Request** ke `main`.
- **Merge hanya bila semua centang CI di halaman PR hijau.**
- Bila CI di `main` merah, memperbaikinya didahulukan sebelum fitur baru.

Push lewat tombol Sync/Push di VS Code juga menjalankan pemeriksaan ini. Bila
gagal, rinciannya ada di panel **Output → Git**.

## Deploy otomatis (CD)

Job **Deploy** di [cicd.yml](.github/workflows/cicd.yml) berjalan setelah push
ke `main` lolos semua pemeriksaan (ESLint, unit test, Slither, E2E):

1. Migrasi database production (Supabase) memakai secret `PROD_DATABASE_URL`.
2. Memajukan branch **`production`** ke commit itu. Hostinger men-deploy
   otomatis dari branch `production` (hPanel: pengaturan Git website memakai
   branch `production`, bukan `main`).
3. Menunggu https://jejakpangan.com/api/v1/health melaporkan commit yang baru
   (field `commit`), lalu memastikan status `healthy`, database `up`, dan
   halaman utama tersaji. Bila gagal, job merah dan email terkirim.

- **Jangan push langsung ke `production`.** Branch itu hanya dimajukan job Deploy.
- **Rollback:** `git push --force origin <sha-yang-baik>:production`, lalu
  perbaiki di `main`. Deploy berikutnya memajukan `production` seperti biasa.
- **Migrasi harus tetap cocok dengan versi lama**, karena dijalankan sebelum
  versi baru menyala. Menambah tabel atau kolom boleh; menghapus atau mengganti
  nama kolom dilakukan bertahap di deploy berikutnya.
- **Tidak ikut CD:** smart contract (manual, `npm run deploy:amoy`, karena
  contract baru berarti alamat baru), jembatan RiceGrader (server LAN pabrik),
  dan env/rahasia production (diatur di hPanel).

## Akun & layanan

Tabel ini hanya berisi identitas yang **boleh dilihat siapa pun** (alamat
wallet, project ref, domain). Password, kunci privat, dan token **tidak pernah**
ditulis di file yang di-commit — tempatnya di `Backend/.env`, dengan cadangan
di password manager tim.

| Layanan | Identitas | Dipakai untuk | Rahasianya di `Backend/.env` |
|---|---|---|---|
| Supabase | project `hngekklzappmiwyfcbwx`, region `ap-southeast-1` | Database Postgres | `DATABASE_URL` (password DB), `SUPABASE_SERVICE_KEY` |
| Pinata | gateway `yellow-bright-elephant-113.mypinata.cloud` | IPFS: foto dan metadata batch | `PINATA_JWT`, `PINATA_GATEWAY_KEY` |
| Polygon Amoy | chainId `80002`, RPC `https://polygon-amoy-bor-rpc.publicnode.com`, explorer [amoy.polygonscan.com](https://amoy.polygonscan.com) | Blockchain uji | – |
| Wallet minter backend | `0x866dC6D8e3120A108Ccc3a4f6ce8C5c2183Ade63` | `MINTER_ROLE`: mint dan serah terima, bayar gas, sekaligus deployer | `CHAIN_RECORDER_PRIVATE_KEY` |
| Wallet admin contract | `0x1363DAb7a3C12D40b43f6d58A60fda12dEf9C543` | `DEFAULT_ADMIN_ROLE`: memberi/mencabut `MINTER_ROLE` | MetaMask pemegangnya; catatan di `ADMIN_WALLET_*` (tidak dibaca backend, jangan ikut ke server) |
| Contract `JejakPanganBatch` | [`0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75`](https://amoy.polygonscan.com/address/0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75) (Amoy, 28 Sep 2026) | ERC-1155, satu token per batch | – |

Catatan:

- **Supabase** dihubungi lewat Session pooler
  `aws-0-ap-southeast-1.pooler.supabase.com:5432` dengan user
  `postgres.hngekklzappmiwyfcbwx` — bukan host `db.<ref>.supabase.co` (IPv6
  saja) dan bukan port 6543 (Transaction pooler, advisory lock tidak jalan).
  Password di URL wajib di-URL-encode (`!` → `%21`).
- **Pinata**: gateway khusus menolak request tanpa gateway key, jadi foto
  dilayani backend lewat `/api/v1/files/:cid`. Upload masuk ke tab **Public**
  di dashboard, bukan Private.
- **POL Amoy** gratis dari [faucet.polygon.technology](https://faucet.polygon.technology/)
  (0,1 POL per hari), login dengan akun X tim. Login GitHub di faucet itu
  error 404 per 28 September 2026. Satu batch lengkap ±0,016 POL.
- **Akun demo aplikasi** (HP + PIN, wallet Admin Pabrik) ada di
  [Backend/README.md](Backend/README.md#akun-demo-hasil-npm-run-seed). Wallet
  demo `0x7099…79C8` adalah akun bawaan Hardhat yang kunci privatnya
  **dipublikasikan** — hanya untuk login lokal, jangan pernah dipakai di Amoy
  atau mainnet.

Kalau sebuah rahasia bocor:

| Rahasia | Cara mengganti |
|---|---|
| Password database | Supabase → Project Settings → Database → Reset database password, lalu perbarui `DATABASE_URL` |
| Pinata JWT / gateway key | Pinata → API Keys / Access Controls: hapus yang lama, buat baru, perbarui `.env` |
| Kunci wallet minter | Buat wallet baru; admin memanggil `grantRole(MINTER_ROLE, baru)` lalu `revokeRole(MINTER_ROLE, lama)` |
