# Backend — JejakPangan

API, ingestion data IoT, dan integrasi blockchain.

**Referensi API lengkap untuk Frontend: [dokumentasi API][api]**

## Menjalankan

Semua perintah dari **root repo**, bukan dari dalam folder ini.

```bash
npm install                        # sekali saja, dari root
cp Backend/.env.example Backend/.env
# isi DATABASE_URL, JWT_SECRET, IOT_API_KEY

npm run migrate --workspace Backend
npm run seed    --workspace Backend   # akun demo, development saja
npm run dev:be                        # atau `npm run dev` untuk FE + BE sekaligus
```

### Database: Supabase

Ambil connection string dari **Dashboard → Connect → Session pooler (port 5432)**:

```
postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

Pakai **pooler**, jangan `db.<ref>.supabase.co` langsung. Host langsung itu
IPv6-only, sementara runner GitHub Actions IPv4-only — CI akan gagal connect
dengan pesan yang tidak menjelaskan apa-apa.

SSL menyala otomatis untuk host non-lokal (`DATABASE_SSL=auto`), jadi tidak ada
yang perlu diingat saat pindah dari laptop ke server.

#### Sertifikat: di-pin, bukan diabaikan

Supabase memakai CA miliknya sendiri (`Supabase Root 2021 CA`), bukan CA publik.
Akibatnya koneksi gagal dengan `self-signed certificate in certificate chain`.

Jalan pintas yang biasa dipakai orang — `rejectUnauthorized: false` — **tidak
dipakai di sini**. Mematikan verifikasi berarti koneksi ke database bisa disadap
tanpa terdeteksi, dan di sanalah seluruh data batch mitra berada.

Gantinya, CA-nya di-pin: `certs/supabase-prod-ca-2021.crt` diunduh dari sumber
resmi Supabase lewat HTTPS terverifikasi, lalu sidik jari SHA-256-nya dicocokkan
dengan root CA yang benar-benar disodorkan pooler — dan cocok:

```
80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:
82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA
```

Rantai sertifikat dan nama host tetap diverifikasi penuh; hanya akar
kepercayaannya yang kita tentukan sendiri. File `.crt` itu **sertifikat publik,
bukan rahasia** — memang harus ikut ter-commit supaya CI dan anggota tim lain
bisa connect.

**Backend berbicara ke Postgres secara langsung lewat `pg`, bukan lewat
PostgREST atau `@supabase/supabase-js`.** Alasannya: kita butuh SQL mentah,
transaksi multi-tabel saat commit batch, dan agregasi JSONB — tiga hal yang
justru dipersulit oleh lapisan REST. Supabase di sini dipakai sebagai Postgres
terkelola, bukan sebagai backend.

> **Kunci API.** `service_role` dan `sb_secret_*` menembus Row Level Security
> sepenuhnya — perlakukan setara password database. Hanya di `Backend/.env`
> (gitignored), tidak pernah di Frontend, tidak pernah di chat. Yang boleh
> masuk browser hanya `anon` / `sb_publishable_*`.

### CI tetap memakai Postgres sementara

Job CI menjalankan migrasi terhadap container Postgres yang dibuat dan dibuang
tiap run, **bukan** terhadap Supabase. Test tidak boleh menyentuh database yang
dipakai mitra, dan migrasi yang gagal di CI tidak boleh meninggalkan Supabase
dalam keadaan setengah jadi.

Cek sistemnya hidup dan sedang jalan dalam mode apa:

```bash
curl http://localhost:5000/api/v1/health
```

## Tiga sakelar yang menentukan perilaku sistem

Ini inti dari cara Backend dibangun. Tiga pertanyaan besar yang **belum
diputuskan tim** ([dokumen review][review] butir 1, 2, 3 dan 4) tidak
dijadikan asumsi di dalam kode — masing-masing jadi satu sakelar di `.env`.
Menggantinya tidak mengubah satu baris pun di route atau controller.

| Variabel | Pilihan | Menjawab |
|---|---|---|
| `AUTH_PROVIDER` | `phone_pin` \| `wallet` | Petani login pakai PIN atau wallet (butir 1) |
| `CHAIN_MODE` | `simulated` \| `polygon` | Blockchain sungguhan atau belum (butir 3, 4) |
| — | tabel `metric_definitions` | Sensor mana yang dipakai (butir 2) |

### `CHAIN_MODE=simulated`

Ini yang membuat pekerjaan tidak berhenti menunggu tim blockchain. Seluruh alur
**petani → IoT → hash → QR → verifikasi → handoff** berjalan penuh tanpa smart
contract, tanpa faucet, dan tanpa RPC. Catatan "on-chain" ditulis ke tabel
`chain_records` dengan `network='simulated'`.

Bentuk input dan output-nya identik dengan adapter Polygon, jadi saat contract
siap: ganti satu baris di `.env`, tidak ada kode yang disentuh.

Mode ini selalu terlihat di response `/health` dan di payload verifikasi —
supaya tidak ada yang salah mengira data pilot sudah benar-benar terkunci.

### Metrik IoT adalah data, bukan skema

PRD v1.1 memakai BME680 (suhu udara + RH). Design IoT memakai grain moisture
sensor + kamera. Keduanya belum direkonsiliasi.

Karena itu metrik **tidak** dijadikan kolom. Semuanya masuk `iot_readings.metrics`
(JSONB), dengan satuan, rentang sah, ambang anomali, dan presisi desimal
didefinisikan sebagai baris di tabel `metric_definitions`.

Konsekuensinya: mengganti atau menambah sensor cukup `UPDATE` satu baris.
Tanpa migrasi, tanpa deploy, tanpa menyentuh kode validasi maupun evaluator
anomali.

> Semua nilai `anomaly_min` / `anomaly_max` hasil seed masih **placeholder**.
> Angkanya harus dikonfirmasi ke Bapanas No. 2/2023 sebelum pilot — yang salah
> di sini ikut terkunci di hash blockchain.

## Hashing

Serialisasi kanonik mengacu RFC 8785 (JCS) dengan satu aturan lebih ketat:
**angka JavaScript ditolak**. Semua nilai numerik wajib string dengan desimal
tetap, karena float biner tidak punya representasi desimal yang unik — dan
hash yang tidak deterministik tidak bisa diperbaiki setelah on-chain.

Setiap batch menyimpan `hash_version` dan `hash_salt` sendiri. Menambah field
nanti berarti membuat `v2.js` baru; `v1.js` tidak disentuh, sehingga batch lama
tetap terverifikasi.

`test/hash.test.js` memuat **golden vectors** dengan nilai hash yang sudah
dikunci. Kalau test itu merah, bukan test-nya yang diperbaiki — itu tanda
perubahan yang akan membuat semua batch lama gagal verifikasi.

## Struktur

```
src/
├── config.js              validasi env saat boot, berhenti kalau salah
├── app.js                 express app (dipisah dari server, supaya bisa di-test)
├── index.js               entrypoint + graceful shutdown
├── auth/
│   ├── index.js           resolver provider + JWT
│   └── providers/         phonePin.js | wallet.js  ← satu interface
├── services/
│   ├── hash/              canonical.js, v1.js, registry versi
│   └── chain/             simulated.js | polygon.js ← satu interface
├── middleware/            auth, iotKey, errorHandler
├── routes/
└── db/pool.js             pool + withTransaction
db/
├── migrate.mjs            runner migrasi, tiap file dalam satu transaksi
└── migrations/
```

## Format response

Setiap endpoint, termasuk saat error, menjawab dengan bentuk yang sama
(konvensi PRD §5.1). Frontend boleh mengandalkan ini tanpa pengecualian:

```json
{ "success": true, "data": {}, "message": "OK", "error": null }
{ "success": false, "data": null, "message": "...", "error": { "code": "BAD_REQUEST", "details": [] } }
```

## Test

```bash
npm test --workspace Backend
```

Test tidak butuh Postgres jalan — `/health` memang harus tetap menjawab saat
database mati, karena itulah gunanya.

## Status

Sudah jalan dan terverifikasi ujung ke ujung terhadap Supabase:

- scaffold, config, error handling, format response, graceful shutdown
- auth JWT + role middleware + lapisan adapter identitas
- hashing kanonik berversi + golden vector test
- **F-01** buat batch + validasi penuh (enum varietas, anti-backdating 30 hari, batas berat)
- **F-02** unggah foto (adapter Pinata + simulasi)
- **F-03** hash SHA-256 + commit ke chain (adapter simulasi + stub Polygon)
- **F-05** verifikasi publik, termasuk deteksi data diubah (AC-07) dan gating consent nama petani
- **F-06 / F-10** konfirmasi dan penolakan distributor
- **F-07** ingestion IoT dengan idempotency (AC-11) dan orphan readings
- **F-08** deteksi anomali + alert + acknowledge
- **F-09** ringkasan dashboard, status gateway, time-series
- **F-11** laporan bulanan JSON/CSV
- penilaian mutu di backend dengan ruleset berversi

Belum dikerjakan:

- **F-04** generate QR Code — sengaja diserahkan ke Frontend (`qrcode.react` sudah ter-install);
  backend hanya menyediakan `batchId` dan status `on_chain`
- notifikasi ke petani saat batch ditolak
- `POST /auth/refresh`

Masih menunggu keputusan tim (lihat dokumen review):

- ambang mutu di `src/services/grading.js` masih **placeholder**, belum mengacu Bapanas No.2/2023
- ambang anomali di `metric_definitions` juga placeholder
- daftar metrik mengikuti Design IoT, belum direkonsiliasi dengan PRD v1.1

[review]: https://claude.ai/code/artifact/d734ba96-ed57-4795-a400-ad1965526043
[api]: https://claude.ai/code/artifact/5a089e8c-b822-4f4f-a8a5-46345247cf50
