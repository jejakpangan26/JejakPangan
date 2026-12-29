<p align="center">
  <img src=".github/assets/banner.png" alt="JejakPangan" width="720">
</p>

<p align="center">
  <b>Ketertelusuran beras dari penggilingan sampai ke tangan konsumen.</b><br>
  Uji mutu otomatis dengan alat IoT, catatan yang dikunci di blockchain,
  dan cukup satu pindai QR untuk memeriksanya.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/lisensi-MIT-243E1F" alt="Lisensi MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-243E1F" alt="Node.js 22.13+">
  <img src="https://img.shields.io/badge/jaringan-Polygon%20Amoy-F8AD2D" alt="Polygon Amoy">
</p>

## Daftar isi

- [Tentang JejakPangan](#tentang-jejakpangan)
- [Siapa saja yang terlibat](#siapa-saja-yang-terlibat)
- [Alur JejakPangan](#alur-jejakpangan)
- [Cara menggunakan](#cara-menggunakan)
- [Arsitektur](#arsitektur)
- [Setup](#setup) · [Menjalankan](#menjalankan) · [Alur kerja tim](#alur-kerja-tim)
- [Mitra](#mitra) · [Lisensi](#lisensi)

## Tentang JejakPangan

Saat membeli beras, konsumen hampir tidak punya cara untuk memastikan dari mana
beras itu berasal, kapan digiling, dan seperti apa mutunya. Label di kemasan
bisa ditulis siapa saja, dan data di sistem biasa bisa diubah diam-diam.

JejakPangan menutup celah itu di tiga titik:

1. **Mutu diukur alat, bukan ditulis tangan.** Saat batch beras digiling, alat
   uji mutu RiceGrader mengukur kadar air, butir kepala, butir patah, butir
   menir, dan benda asing, lalu mengirim hasilnya langsung ke sistem lewat
   MQTT. Tingkat mutunya dihitung otomatis dengan acuan SNI 6128:2020.
2. **Catatan dikunci di blockchain.** Data batch (asal petani, tanggal panen
   dan giling, berat, hasil uji) disimpan sebagai metadata di IPFS, di-hash,
   lalu dicatat sebagai token ERC-1155 di Polygon. Begitu tercatat, perubahan
   sekecil apa pun di database akan ketahuan karena hash-nya tidak lagi cocok.
3. **Siapa pun bisa memeriksa.** Setiap kemasan membawa QR. Konsumen cukup
   memindainya dengan kamera ponsel, tanpa akun dan tanpa aplikasi tambahan,
   untuk melihat asal beras, hasil uji mutu, riwayat serah terima, dan status
   verifikasinya terhadap blockchain.

Monorepo ini berisi seluruh sistemnya:

```
JejakPangan/
├── Frontend/      React + Vite + Tailwind (landing, verifikasi publik, layar kerja)
├── Backend/       API Express, ingestion data IoT, integrasi blockchain & IPFS
├── Blockchain/    Smart contract ERC-1155 JejakPanganBatch (Hardhat 3)
├── e2e/           Test end-to-end Cypress
├── scripts/       Helper untuk menjalankan workspace
└── package.json   Root workspace, satu pintu untuk semuanya
```

## Siapa saja yang terlibat

| Peran | Masuk lewat | Yang dikerjakan |
|---|---|---|
| **Admin Pabrik** (operator penggilingan) | `/login` dengan wallet atau nomor HP + PIN. Akun baru mendaftar di `/daftar` dan menunggu persetujuan | Mendata petani, mendaftarkan batch, menjalankan penggilingan, melengkapi hasil uji, mencetak QR |
| **Distributor** | `/login` dengan nomor HP + PIN (akun dibuat Admin JejakPangan) | Memindai QR saat barang datang, lalu menerima atau menolak batch |
| **Admin JejakPangan** | `/admin/masuk` (pintu terpisah) | Menyetujui pendaftaran Admin Pabrik, mengelola pengguna, memantau batch dan alat IoT, mengunduh laporan |
| **Konsumen** | Tidak perlu akun | Memindai QR di kemasan atau membuka `/pindai` |
| **Petani** | Tidak punya akun | Datanya diinput Admin Pabrik. Nama petani hanya ditampilkan ke publik bila ada persetujuan, dan koordinat sawah tidak pernah ditampilkan |

## Alur JejakPangan

### Gambaran besar

```mermaid
flowchart LR
    A["Petani<br/>(data diinput)"] --> B["Admin Pabrik<br/>daftar batch"]
    B --> C["Mesin giling<br/>+ RiceGrader"]
    C -->|MQTT| D["Backend<br/>hitung tingkat mutu"]
    D --> E["IPFS<br/>metadata batch"]
    E --> F["Polygon<br/>token ERC-1155"]
    F --> G["QR di kemasan"]
    G --> H["Distributor<br/>terima / tolak"]
    G --> I["Konsumen<br/>pindai & periksa"]
    H -->|serah terima dicatat on-chain| F
```

### Perjalanan satu batch, langkah demi langkah

**1. Mendata petani.** Admin Pabrik mencatat petani mitra: nama, desa, wilayah,
dan lokasi sawah. Persetujuan petani untuk menampilkan namanya ke publik juga
dicatat di sini.

**2. Mendaftarkan batch.** Admin Pabrik membuat batch baru dengan memilih
petani, varietas, tanggal panen, berat gabah, dan **mesin** yang dipakai:

- *Mesin pemutihan* menghasilkan beras putih (disosoh) dan dinilai dengan
  acuan SNI 6128:2020.
- *Mesin tanpa pemutihan* menghasilkan beras giling tanpa sosoh. Beras ini
  tidak diberi kelas SNI; hanya angka hasil ukurnya yang ditampilkan.

**3. Antrean giling.** Kalau mesin yang dipilih sedang kosong, batch langsung
berstatus *Sedang digiling* dan backend mengirim perintah `start` ke gateway
IoT. Kalau mesin sedang dipakai, batch masuk antrean dan otomatis berjalan
begitu batch sebelumnya selesai. Kedua mesin punya antrean sendiri dan bisa
berjalan bersamaan.

**4. Uji mutu oleh IoT.** Selama penggilingan, RiceGrader mengirim pembacaan
berkala, lalu hasil akhir "Selesai Checking". Backend menilai lima parameter:

| Parameter | Standar SNI | Cukup baik | Sedang | Rendah | Sangat rendah |
|---|---|---|---|---|---|
| Kadar air | ≤ 14% | ≤ 16% | ≤ 20% | ≤ 26% | > 26% |
| Butir kepala | ≥ 75% | ≥ 60% | ≥ 40% | ≥ 20% | < 20% |
| Butir patah | ≤ 22% | ≤ 25% | ≤ 40% | ≤ 60% | > 60% |
| Butir menir | ≤ 5% | ≤ 10% | ≤ 25% | ≤ 50% | > 50% |
| Benda asing | ≤ 0,2% | ≤ 0,5% | ≤ 1% | ≤ 2% | > 2% |

Tingkat batch mengikuti parameter yang paling rendah. Hanya kolom "Standar SNI"
yang berasal dari SNI 6128:2020 (di dalamnya tetap dibedakan Premium, Medium I,
dan Medium II); empat tingkat lainnya adalah skala JejakPangan. Batch di bawah
standar **tidak dibuang dari catatan**: hasil ujinya tetap dicatat apa adanya
supaya terbuka. Penilaian ini menilai mutu fisik, bukan keamanan pangan.

Kalau ada parameter yang tidak terkirim dari alat, Admin Pabrik melengkapinya
secara manual, dan sumber tiap angka (`iot` atau `manual`) ikut tercatat.
Batch tidak dinilai sebelum kelima parameter lengkap. Bila hasil IoT tidak
datang dalam 5 menit setelah operator menekan **Giling Selesai**, batch tetap
diproses dan ditandai tanpa data IoT.

**5. Dicatat ke blockchain.** Setelah dinilai, backend:

1. menyusun metadata batch (asal, berat, tanggal, hasil uji, ringkasan sensor)
   dan menyimpannya ke IPFS;
2. menghitung hash dari data batch beserta CID metadata;
3. memanggil `mintBatch` di contract `JejakPanganBatch`, sehingga batch
   menjadi satu token ERC-1155 dengan jumlah unit sesuai jumlah kemasan.

Status batch menjadi *Tercatat di blockchain* dan QR siap dicetak.

**6. QR kemasan.** QR berisi alamat `/v/<kode>`, dengan kode acak 16 karakter
yang tidak bisa ditebak dari nomor batch. QR tersedia sebagai PNG 300 dpi
untuk label cetak dan SVG untuk web.

**7. Serah terima ke distributor.** Saat barang datang, distributor memindai QR
dan masuk dengan akunnya. Di halaman yang sama muncul dua pilihan:

- **Terima Batch**: memilih kondisi (Baik, Cukup, Rusak), boleh melampirkan
  foto. Token berpindah ke distributor (`addHandoff`) dan penerimaannya dicatat
  (`recordReceipt`).
- **Tolak Batch**: memilih alasan (bau apek, kutu/kontaminan, berat tidak
  sesuai, kemasan rusak, atau lainnya) beserta foto bukti.

Laporan serah terima disimpan lengkap, dan hash-nya dicatat on-chain, jadi
isinya bisa dibuktikan tidak diubah belakangan.

**8. Konsumen memeriksa.** Siapa pun yang memindai QR melihat asal beras,
tanggal panen dan giling, tingkat mutu beserta angka tiap parameter, riwayat
serah terima, dan tautan transaksi di Polygonscan. Tombol **Periksa sendiri**
mencocokkan ulang data di browser. Hasil pemeriksaan ditandai dengan:

| Tanda | Artinya |
|---|---|
| **VERIFIED** | Data cocok dengan catatan di blockchain |
| **DATA WARNING** | Data di database berbeda dengan yang tercatat on-chain. Admin JejakPangan otomatis menerima alert |
| **DITOLAK** | Batch ditolak distributor saat serah terima, lengkap dengan alasannya |
| **Belum tercatat** | Batch belum dikunci ke blockchain |
| **DIBATALKAN** | Batch sudah di-burn (misalnya batch uji) dan tidak berlaku |

### Status batch

```mermaid
stateDiagram-v2
    direction LR
    [*] --> queued: daftar, mesin sibuk
    [*] --> milling: daftar, mesin kosong
    queued --> milling: mesin kosong
    milling --> iot_complete: hasil uji lengkap
    iot_complete --> on_chain_minted: mint ERC-1155
    on_chain_minted --> distributed: distributor menerima
    on_chain_minted --> rejected: distributor menolak
    queued --> rejected: dibatalkan
    milling --> rejected: dibatalkan
    on_chain_minted --> burned: di-burn Admin JejakPangan
```

| Status | Label di aplikasi |
|---|---|
| `queued` | Menunggu antrean giling |
| `milling` | Sedang digiling |
| `iot_complete` | Selesai diuji, menunggu pencatatan blockchain |
| `on_chain_minted` | Tercatat di blockchain |
| `distributed` | Diterima distributor |
| `rejected` | Ditolak (oleh distributor atau dibatalkan) |
| `burned` | Di-burn (dibatalkan permanen) |

Rincian teknis tiap langkah, kontrak MQTT untuk perangkat IoT, dan seluruh
endpoint ada di [Backend/README.md](Backend/README.md).

## Cara menggunakan

### Konsumen

1. Pindai QR di kemasan dengan kamera ponsel, atau buka `/pindai` di situs
   JejakPangan dan arahkan kamera ke QR.
2. Lihat tanda di bagian atas: **VERIFIED** berarti data cocok dengan
   blockchain.
3. Gulir untuk melihat asal beras, hasil uji mutu, dan riwayat serah terima.
   Tekan **Periksa sendiri** untuk mencocokkan ulang di browser.

### Admin Pabrik

1. **Daftar akun** di `/daftar` dengan wallet atau nomor HP + PIN, lengkap
   dengan nama penggilingan dan kabupaten/kota. Akun bisa dipakai setelah
   disetujui Admin JejakPangan.
2. **Masuk** di `/login`.
3. **Petani**: tambahkan petani mitra beserta lokasi sawahnya.
4. **Batch baru**: pilih petani, isi data panen, dan pilih mesin. Batch
   langsung digiling atau masuk antrean.
5. **Antrean**: pantau batch yang sedang digiling. Tekan **Giling Selesai**
   saat penggilingan berakhir.
6. **Detail batch**: lengkapi parameter mutu yang belum terkirim dari alat,
   lalu unduh QR setelah batch tercatat di blockchain.
7. **Alert**: tindak lanjuti peringatan, misalnya alat IoT tidak mengirim data.

### Distributor

1. Masuk di `/login` dengan akun dari Admin JejakPangan.
2. Saat batch tiba, pindai QR di kemasan.
3. Pilih **Terima Batch** (isi kondisi) atau **Tolak Batch** (pilih alasan
   dan lampirkan foto).
4. Daftar batch yang pernah ditangani ada di halaman `/distributor`.

### Admin JejakPangan

1. Masuk lewat `/admin/masuk`.
2. **Pengguna**: setujui atau tolak pendaftaran Admin Pabrik, buat akun
   distributor, dan nonaktifkan akun.
3. **Ringkasan** dan **Manajemen batch**: pantau semua batch dari semua
   penggilingan.
4. **Monitoring IoT**: lihat status alat dan masalah pengiriman data.
5. **Laporan**: unduh laporan bulanan dan laporan penolakan dalam bentuk PDF.

## Arsitektur

```mermaid
flowchart TB
    subgraph Pabrik
        RG["RiceGrader"] --> GW["Gateway IoT"]
    end
    GW <-->|MQTT| BE
    FE["Frontend<br/>React + Vite"] <-->|REST /api/v1| BE["Backend<br/>Express 5"]
    BE --> DB[("PostgreSQL")]
    BE --> IPFS["IPFS<br/>(Pinata)"]
    BE --> SC["JejakPanganBatch<br/>ERC-1155 · Polygon Amoy"]
    FE -. login wallet .-> W["Reown AppKit"]
```

| Bagian | Teknologi |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router 7, Zustand, Reown AppKit |
| Backend | Node.js, Express 5, PostgreSQL, MQTT, ethers |
| Blockchain | Solidity, Hardhat 3, OpenZeppelin ERC-1155, Polygon Amoy |
| Test | Vitest, Hardhat test, Slither, Cypress |

## Setup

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

## Jaringan & contract

Contract `JejakPanganBatch` (ERC-1155, satu token per batch) berjalan di
Polygon Amoy (chainId `80002`) pada alamat
[`0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75`](https://amoy.polygonscan.com/address/0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75).
Cara deploy contract sendiri ada di [Blockchain/README.md](Blockchain/README.md).

Akun demo hasil `npm run seed` ([Backend/README.md](Backend/README.md#akun-demo-hasil-npm-run-seed))
hanya untuk pengembangan lokal. Wallet demo `0x7099…79C8` adalah akun bawaan
Hardhat yang kunci privatnya dipublikasikan, jadi jangan pernah dipakai di
jaringan sungguhan.

## Mitra

<p align="center">
  <img src=".github/assets/mitra.png" alt="Institut Teknologi Sepuluh Nopember (ITS), Pemerintah Kota Surabaya, BRIDA Kota Surabaya, dan Telkom University" width="760">
</p>

## Lisensi

Kode di repo ini dirilis dengan [lisensi MIT](LICENSE) © 2026 Tim JejakPangan.

Pengecualian yang tidak tercakup lisensi MIT:

- **Font Stack Sans** di `Frontend/src/assets/fonts/` memakai SIL Open Font
  License 1.1 ([OFL.txt](Frontend/src/assets/fonts/OFL.txt)).
- **Logo mitra** di `Frontend/src/assets/mitra/` dan `.github/assets/mitra.png`
  (ITS, Pemerintah Kota Surabaya, BRIDA Surabaya, Telkom University) adalah merek milik
  masing-masing lembaga dan tidak boleh dipakai ulang tanpa izin mereka.
- **Nama dan logo JejakPangan** dipakai untuk mengenali proyek ini; fork
  sebaiknya memakai nama dan logo sendiri.
