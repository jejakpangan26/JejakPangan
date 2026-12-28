# Backend — JejakPangan

API, ingestion data IoT (MQTT + HTTP), dan integrasi blockchain. Mengikuti
**PRD v1.2** beserta activity & sequence diagram Admin Pabrik.

**Referensi API lengkap untuk Frontend: [dokumentasi API][api]**

## Menjalankan

Semua perintah dari **root repo**, bukan dari dalam folder ini.

```bash
npm install                                  # sekali saja, dari root
cp Backend/.env.example Backend/.env         # isi DATABASE_URL, JWT_SECRET, IOT_API_KEY

npm run migrate --workspace Backend
npm run seed    --workspace Backend          # akun + petani demo, development saja
npm run dev:be                               # atau `npm run dev` untuk FE + BE sekaligus
```

Mencoba alur IoT tanpa perangkat keras (tiga terminal):

```bash
npm run broker --workspace Backend           # broker MQTT dev di 1883; lewati kalau Mosquitto sudah jalan di 1883
# Backend/.env: MQTT_URL=mqtt://127.0.0.1:1883, lalu npm run dev:be
node Backend/scripts/simulate-device.mjs --fast --profile premium
```

Script yang menerima opsi (`simulate-device.mjs`, `login-wallet.mjs`) sengaja dijalankan
langsung dengan `node`. PowerShell membuang `--` pada `npm run <script> -- --opsi`, sehingga
opsinya ditelan npm dan script hanya menerima sisanya. Kalau tetap lewat npm di PowerShell,
kutip tandanya: `npm run simulate:device --workspace Backend '--' --fast`.

Simulator meniru gateway di pabrik: menunggu batch aktif, mengirim reading tiap
2 detik (`--fast`), lalu hasil akhir. Profil: `premium`, `medium1`, `medium2`,
`below`, `incomplete` (tanpa benda asing, harus diisi manual QA).

Cek sistem hidup dan sedang jalan dalam mode apa:

```bash
curl http://localhost:5000/api/v1/health
```

### Akun demo (hasil `npm run seed`)

| Role                             | Login                              | Keterangan                                                                                                          |
| -------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `admin` (Admin Sistem)         | HP`081234567004`, PIN `123456` |                                                                                                                     |
| `distributor`                  | HP`081234567003`, PIN `123456` |                                                                                                                     |
| `mill_operator` (Admin Pabrik) | wallet`0x7099…79C8`             | Kunci privat = akun#1 Hardhat, **diketahui publik**: `0x59c6…690d`. Impor ke MetaMask hanya untuk uji coba |

Petani **tidak punya akun** (PRD v1.2). Datanya diinput Admin Pabrik.

## Alur PRD v1.2

```
Admin Pabrik (wallet) ─ daftar petani ─ daftar batch
        │
        ▼
  mesin kosong? ── ya ──► milling ── MQTT: state + "start" ──► gateway IoT
        │                                                         │
       tidak                                  reading tiap 30 dtk │
        ▼                                                         │
     queued (antre, jalan otomatis saat mesin kosong)             │
                                                                  ▼
                              hasil "Selesai Checking" (5 parameter mutu SNI)
                                                                  │
                         kelas SNI 6128:2020 ◄────────────────────┘
                  BelowStandard │            │ Premium / Medium I / Medium II
                                ▼            ▼
                           rejected     iot_complete
                        (tidak on-chain)     │  metadata ERC-1155 → IPFS
                                             │  hash v2 → mintBatch
                                             ▼
                                      on_chain_minted ── QR siap
                                             │
                           distributor: accept / reject (addHandoff + recordReceipt)
                                             ▼
                                   distributed / rejected
```

| Status              | Arti                                                                          |
| ------------------- | ----------------------------------------------------------------------------- |
| `draft`           | Batch sebelum PRD v1.2 (hash v1). Tidak diproses alur baru                    |
| `queued`          | Terdaftar, menunggu mesin giling kosong                                       |
| `milling`         | Sedang digiling; IoT merekam                                                  |
| `iot_complete`    | Selesai diuji, sedang/menunggu dicatat ke blockchain                          |
| `on_chain_minted` | Token ERC-1155 tercetak, QR bisa dibuat                                       |
| `distributed`     | Diterima distributor                                                          |
| `rejected`        | Ditolak.`rejectionSource`: `quality`, `distributor`, atau `cancelled` |
| `burned`          | Dibatalkan permanen setelah tercatat (mis. batch uji). Lihat "Burn batch" di bawah |

### Burn batch (batch uji)

`POST /batches/:id/burn` (Admin Sistem saja), body `{ reason, confirmTokenId }`.
Hanya untuk batch `on_chain_minted` yang belum diterima distributor. Contract
tidak punya fungsi burn, jadi wallet recorder mengirim seluruh unit token ke
alamat mati `0x000000000000000000000000000000000000dEaD` lewat
`safeTransferFrom` ERC-1155 (`services/burn.js`). Catatan mint (hash + CID)
tetap ada di contract, tapi siapa pun bisa melihat token itu sudah dimusnahkan
lewat `balanceOf(0x...dEaD, tokenId)`.

Setelah di-burn, batch tidak muncul di daftar (kecuali difilter
`status=burned`), ringkasan, laporan bulanan, monitor IoT, maupun daftar alert.
`GET /verify/kode/:kode` dan `GET /verify/:id` hanya mengirim badge `BURNED`
beserta bukti transaksinya, tanpa data produk, dan `GET /qr/:kode` menjawab 409. `confirmTokenId` harus sama
dengan nomor batch sebagai pengaman salah klik.

### Batch uji

Batch dengan `isTest: true` hanya untuk pengujian. Alurnya sama sampai
`iot_complete`, tetapi batch tidak pernah dicatat ke blockchain (`commit`
menjawab 409, worker melewatinya), tidak punya QR, dan tidak dihitung di
`/reports/*`. Penandanya ada dua:

- `isTest: true` di body `POST /batches` (pilihan "Batch uji" di formulir);
- otomatis untuk semua batch yang didaftarkan dari Backend `development` yang
  tersambung ke database bersama (`src/lib/batchUji.js`).

`GET /batches?isTest=true|false` menyaringnya. `DELETE /batches/:id` (Admin
JejakPangan saja) menghapus batch uji beserta data ikutannya; batch biasa selalu
ditolak dengan 409.

### Kode QR kemasan

QR berisi `/v/<kode>`, 16 karakter acak dari `batches.kode_verifikasi`
(migrasi 012). `GET /verify/kode/:kode` mengirim data lengkap;
`GET /verify/:nomor` hanya status, karena nomor batch berurutan dan bisa
ditebak. Kode hanya ada di respons yang butuh login (`batch.qr`). Jangan
menulisnya ke metadata IPFS atau blockchain: `external_url` di metadata sengaja
memakai halaman per nomor. Metadata itu sendiri (desa, berat, mutu) tetap publik.

### Ringkasan sensor

Hasil alat mutu (RiceGrader) yang diterima untuk batch diringkas
(`services/sensor.js`: alat, sampel, waktu ukur, jumlah butir, nilai terukur)
dan disimpan di metadata IPFS sebagai `properties.sensor`, bersama
`properties.qualitySources` (sumber tiap parameter: `iot`/`manual`).
Keduanya tidak termasuk `hashInput`, tapi ikut terkunci karena CID metadata
tercatat di contract dan termasuk dalam hash v2, jadi tidak perlu hash v3.
`GET /verify/kode/:kode` mengirim ringkasan yang sama, dan tombol "Periksa sendiri" di
halaman verifikasi mencocokkannya di browser.

`GET /health` menampilkan `verifyBaseUrl`, yaitu URL yang tercetak di QR. Cek
nilainya sebelum mint pertama di lingkungan baru, karena URL itu ikut terkunci
di metadata.

**Operator tetap punya tombol "Giling Selesai"** sebagai jaring pengaman: kalau
hasil IoT tidak datang dalam `IOT_RESULT_TIMEOUT_SEC` (5 menit), batch diproses
tanpa data IoT, `iotDataFlag=false`, dan parameter mutu bernilai `N/A` di hash
(AC-13). "Trigger mesin giling" di diagram untuk saat ini adalah notifikasi ke
operator lewat `GET /milling/queue`; mesin belum bisa dipicu backend.

Parameter mutu yang tidak terkirim dari alat diisi QA lewat
`PATCH /batches/:id/quality`. Batch tidak akan dinilai sebelum kelima parameter
yang dinilai lengkap, karena parameter yang tidak terukur tidak boleh dianggap lolos.

**Lima tingkat mutu** (28 Des 2026, ruleset `jejakpangan-5-tingkat-v1`). Batch
di bawah SNI tidak ditolak; hasil ujinya tetap dicatat ke blockchain. Tingkat
batch mengikuti parameter yang paling rendah.

| Parameter    | Standar SNI | Cukup baik | Sedang | Rendah | Sangat rendah |
| ------------ | ----------- | ---------- | ------ | ------ | ------------- |
| Kadar air    | ≤ 14%       | ≤ 16%      | ≤ 20%  | ≤ 26%  | > 26%         |
| Butir kepala | ≥ 75%       | ≥ 60%      | ≥ 40%  | ≥ 20%  | < 20%         |
| Butir patah  | ≤ 22%       | ≤ 25%      | ≤ 40%  | ≤ 60%  | > 60%         |
| Butir menir  | ≤ 5%        | ≤ 10%      | ≤ 25%  | ≤ 50%  | > 50%         |
| Benda asing  | ≤ 0,2%      | ≤ 0,5%     | ≤ 1%   | ≤ 2%   | > 2%          |

Hanya kolom "Standar SNI" yang berasal dari SNI 6128:2020 (batas Medium II;
Premium dan Medium I tetap dibedakan). Empat tingkat lainnya skala JejakPangan:
butir patah 25% dan 40% mengikuti Peraturan Badan Pangan Nasional 2/2023,
sisanya disesuaikan dengan sampel RiceGrader Desember 2026. Tingkat ini menilai
mutu fisik, bukan keamanan pangan.

Sejak 28 Des 2026 derajat sosoh **tidak dipakai**.
Bersama butir gabah, parameter ini menjadi batasan masalah penelitian. Alat
boleh tetap mengirim `millingDegreePct` dan `paddyGrainPer100g`: payload-nya
diterima, tetapi kedua nilai itu diabaikan (tidak disimpan, dinilai, maupun
ditampilkan) dan bernilai `N/A` di hash batch baru. Batch lama yang sudah
tercatat di blockchain tetap bisa diverifikasi. Kelas mutu karena itu bukan
bukti pemenuhan seluruh syarat SNI 6128:2020.

Sejak ruleset `sni-6128-2020-v2` (14 Des 2026) butir gabah tidak lagi menjadi
syarat kelas mutu. Penggantinya, `testedGrainCount` (butir beras yang diuji),
diisi dari `grainCount` hasil IoT atau manual lewat endpoint yang sama. Angka ini
hanya keterangan ukuran sampel: tidak menentukan kelas, tidak menahan
finalisasi, dan tidak ikut hash v2 (`paddyGrainPer100g` batch baru = `N/A`).

## Kontrak IoT (untuk tim IoT)

Jalur utama MQTT (QoS 1). `<p>` = `MQTT_TOPIC_PREFIX` (default `jejakpangan`),
`<id>` = ID gateway (harus sama dengan `MILL_DEVICE_ID`, default `gateway-01`).

| Topik                         | Arah                                       | Isi                                                                               |
| ----------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------- |
| `<p>/devices/<id>/state`    | backend → perangkat,**retained**    | `{activeBatch: {tokenId, batchUuid, startedAt} \| null}`                         |
| `<p>/devices/<id>/cmd`      | backend → perangkat                       | `{commandId, cmd: "start" \| "finalize" \| "stop", batchId, batchUuid, issuedAt}` |
| `<p>/devices/<id>/readings` | perangkat → backend                       | time-series, lihat di bawah                                                       |
| `<p>/devices/<id>/result`   | perangkat → backend                       | hasil akhir, lihat di bawah                                                       |
| `<p>/devices/<id>/status`   | perangkat → backend, retained + Last Will | `{online: true \| false, firmware?}`                                             |

Reading (tiap 30 detik; `batchId` boleh dihilangkan, backend memakai batch aktif):

```json
{
  "ingestId": "gateway-01-1790246328831-17",
  "recordedAt": "2026-09-24T10:38:48+07:00",
  "batchId": 37,
  "metrics": { "moistureContentPct": 13.4, "weightKg": 120.5, "temperatureC": 29.1, "humidityPct": 65 }
}
```

Hasil akhir "Selesai Checking":

```json
{
  "ingestId": "gateway-01-result-37-1790246328831",
  "recordedAt": "2026-09-24T10:39:30+07:00",
  "batchId": 37,
  "grainCount": 50,
  "metrics": {
    "moistureContentPct": 13.2, "headRicePct": 88.4,
    "brokenGrainPct": 10.2, "menirPct": 0.3,
    "foreignMatterPct": 0.012, "weightKg": 240.5
  }
}
```

- `ingestId` wajib **stabil** saat replay buffer offline: kirim ulang dengan ID
  yang sama tidak menggandakan data (AC-11).
- `recordedAt` = waktu sensor membaca, bukan waktu kirim (AC-11).
- Nama metrik dan rentang sahnya: `GET /api/v1/metrics/definitions`. Nilai di
  luar rentang sah ditolak (sensor rusak) dan disimpan sebagai orphan.
- Gateway yang tidak bisa MQTT: `POST /iot/readings`, `POST /iot/results`,
  `POST /iot/status` dengan header `X-IoT-Key`, `deviceId` di body; dan
  `GET /iot/devices/<id>/state` sebagai pengganti topik retained.

Backend memakai sesi MQTT persisten (`clean: false`, `MQTT_CLIENT_ID` tetap):
reading yang dikirim saat backend restart ditahan broker, tidak hilang.

Untuk server pilot, pakai Mosquitto dengan `allow_anonymous false`,
`password_file`, dan ACL: gateway hanya boleh publish ke topiknya sendiri dan
subscribe `state`/`cmd`-nya sendiri.

## Jembatan RiceGrader (go-live)

Perangkat asli adalah RiceGrader. Sejak 29 Nov 2026 ("Dokumentasi Teknis
RiceGrader v2.0"), Raspberry Pi menerbitkan `ricegrader/<device_id>/telemetry`
(QoS 1, `schema_version` 1) ke **EMQX Cloud Serverless** lewat MQTTS. Mosquitto
LAN, subscriber C++, dan SQLite sudah tidak dipakai. Topic dan payload tidak
berubah, jadi pemetaan di bawah tetap berlaku.

Backend tidak subscribe sendiri, karena dua alasan. App di hosting dimatikan saat
sepi, dan MQTT tidak bisa membangunkannya. Selain itu, subscriber bawaan
(`services/mqtt.js`) memakai kontrak topik `jejakpangan/devices/+/...`. Yang
subscribe adalah [`scripts/jembatan-ricegrader.mjs`](scripts/jembatan-ricegrader.mjs).
Skrip ini berjalan di Raspberry Pi dan meneruskan setiap telemetry ke
`POST /iot/results` lewat HTTPS.

```
Pi --MQTTS--> EMQX Cloud --+--> Rule Engine -> HTTP -> Vercel -> Neon (dashboard RiceGrader, milik tim IoT)
                           +--> jembatan (di Pi) --HTTPS + X-IoT-Key--> Backend -> Supabase -> hash -> Amoy
```

| Payload RiceGrader v1          | Backend                                                        |
| ------------------------------ | -------------------------------------------------------------- |
| `moisture.value`               | `metrics.moistureContentPct`                                   |
| `intact / total_grains x 100`  | `metrics.headRicePct`                                          |
| `broken / total_grains x 100`  | `metrics.brokenGrainPct`                                       |
| `menir / total_grains x 100`   | `metrics.menirPct`                                             |
| `total_grains`                 | `grainCount`                                                   |
| `timestamp`                    | `recordedAt`                                                   |
| `device_id:sample_id`          | `ingestId`: kiriman ulang tidak menggandakan data              |
| `batch_id`                     | tidak dipakai: batch = yang sedang digiling di `MILL_DEVICE_ID` |
| `yellow`, `damaged`            | belum dikirim: belum ada metrik aktif (menambahnya mengubah isi hash, keputusan tim) |

- Persentase RiceGrader dihitung dari **jumlah butir**, sedangkan SNI 6128:2020
  berbasis **bobot** (dokumen RiceGrader bagian 10.2).
- Parameter dinilai yang tidak dikirim RiceGrader (mis. benda asing): QA
  mengisinya lewat `PATCH /batches/:id/quality` sebelum batch dinilai.
- Urutan kerja: operator memulai penggilingan batch di aplikasi, **baru**
  menjalankan `rice_publisher`. Hasil yang datang tanpa batch aktif dicatat
  sebagai ditolak (`tidak_ada_batch_aktif`).
- Dua mesin, satu alat: bila hanya satu batch berjalan, hasil otomatis masuk ke
  batch itu. Bila dua batch berjalan, operator memilih batch yang sedang diukur
  di layar Antrean (`PUT /milling/sensor-position`); sebelum dipilih, hasil
  ditolak dengan alasan `batch_belum_dipilih` dan alat perlu mengirim sampel baru.

### Pasang di Raspberry Pi

1. Akun EMQX khusus jembatan, dibuat oleh pemegang console EMQX. Di Access
   Control → Authentication, buat user `jejakpangan`. Lalu di Authorization →
   tab **Username** → `jejakpangan`, buat dua aturan ini saja:

   | Topic                    | Action    | Permission |
   | ------------------------ | --------- | ---------- |
   | `ricegrader/+/telemetry` | Subscribe | Allow      |
   | `#`                      | Publish   | Deny       |

   Jangan pakai deny `#` dengan Action "Publish & Subscribe". Pada uji
   29 Nov, aturan itu mengalahkan aturan Allow apa pun urutannya, sehingga
   semua subscribe ditolak. Jangan juga menaruh deny `#` di tab All Users,
   karena aturan itu ikut memblokir akun publisher Pi (`ricepi`).

2. Node.js dan jembatan (satu file, dependensinya hanya `mqtt`):

   ```bash
   sudo apt install -y nodejs npm
   mkdir -p ~/jembatan-ricegrader && cd ~/jembatan-ricegrader
   cp /path/ke/JejakPangan/Backend/scripts/jembatan-ricegrader.mjs .
   npm init -y >/dev/null && npm install mqtt@5
   node jembatan-ricegrader.mjs --contoh    # hasil pemetaan contoh payload, tanpa koneksi
   ```

   Jembatan butuh Node.js 18.3 atau lebih baru, karena memakai `fetch`
   bawaan. Cek dengan `node -v`. Raspberry Pi OS Bookworm sudah memberi v18,
   tetapi Bullseye masih v12, jadi di Bullseye pasang Node.js dari NodeSource.

3. Rahasia di `/etc/jejakpangan/jembatan.env` (`chmod 600`). File CA tidak
   diperlukan, karena sertifikat EMQX berantai ke DigiCert Global Root G2 yang
   sudah dipercaya Node.

   ```
   JP_API_URL=https://jejakpangan.com/api/v1
   JP_IOT_KEY=<sama dengan IOT_API_KEY Backend>
   MQTT_URL=mqtts://pc611641.ala.asia-southeast1.emqxsl.com:8883
   MQTT_USER=jejakpangan
   MQTT_PASSWORD=<password jejakpangan>
   MQTT_CLIENT_ID=jejakpangan-jembatan
   ```

   `MQTT_CLIENT_ID` adalah kunci sesi persisten. Jangan samakan dengan client
   ID publisher (`ricegrader-pi-ricegrader-001`). Jalankan juga hanya satu
   jembatan dengan client ID ini, karena dua instance akan saling menendang.

4. Service `/etc/systemd/system/jembatan-ricegrader.service`:

   ```ini
   [Unit]
   Description=Jembatan RiceGrader ke JejakPangan
   After=network-online.target
   Wants=network-online.target

   [Service]
   User=<user Pi>
   WorkingDirectory=/home/<user Pi>/jembatan-ricegrader
   EnvironmentFile=/etc/jejakpangan/jembatan.env
   ExecStart=/usr/bin/node jembatan-ricegrader.mjs
   Restart=always
   RestartSec=5

   [Install]
   WantedBy=multi-user.target
   ```

   ```bash
   sudo systemctl daemon-reload && sudo systemctl enable --now jembatan-ricegrader
   journalctl -fu jembatan-ricegrader
   ```

   Kalau berhasil, log menampilkan `MQTT tersambung ke pc611641...:8883`, lalu
   `Mendengarkan ricegrader/+/telemetry -> .../iot/results`. Kalau muncul
   `Subscribe ... ditolak broker`, periksa aturan di langkah 1.

Di Backend (hosting): `MQTT_URL` kosong, `MILL_DEVICE_ID` sama dengan
`DEVICE_ID` Raspberry Pi (`ricegrader-001`), dan `IOT_API_KEY` acak minimal 32
karakter. Periksa dengan `npm run cek`.

**Data tidak hilang, dengan batas dari EMQX Serverless.** Jembatan memakai sesi
persisten (QoS 1, `clean: false`) dan baru mengirim PUBACK setelah Backend
menjawab. Selama Backend atau internet mati, pesan antre di EMQX dan dikirim
ulang berurutan. Bedanya dengan Mosquitto LAN, EMQX Serverless hanya menahan
sesi yang terputus **paling lama 2 jam dan paling banyak 1000 pesan**, dan batas
ini tidak bisa diubah. Karena itu jembatan harus menyala selama Pi mengirim
data, dan itulah sebabnya jembatan dipasang di Pi. Pesan yang terlewat tetap
tersimpan di Neon milik RiceGrader, tetapi tidak masuk ke JejakPangan.

Pesan yang terus membuat Backend error 5xx dipindah ke `gagal-kirim.jsonl`
setelah 30 percobaan, supaya tidak memblokir pesan lain. Skenario yang sudah
diuji: retry saat 503; jembatan dimatikan paksa lalu hidup lagi (pesan tidak
hilang dan tidak ganda); payload rusak tercatat di `orphan_readings`; kontrak
dengan validasi Backend yang sungguhan; dan uji ujung ke ujung lewat EMQX
Cloud ke Backend production (29 Nov).

## Hashing (v2, PRD v1.2)

Field yang di-hash persis daftar PRD F-03 ditambah `hashVersion`: `batchId`
(= tokenId), `farmerId`, `riceVariety`, `harvestDate`, tujuh parameter mutu,
`qualityClass`, `weightKg`, `unitCount`, `ipfsCID` (CID metadata).

- **JSON kanonik (RFC 8785), bukan gabungan string.** Gabungan tanpa pemisah
  ambigu: `"1"+"23"` = `"12"+"3"`. Angka ditulis sebagai string desimal tetap.
- **Tanpa salt.** Salt di v1 melindungi nama petani; di v2 nama sudah diganti
  `farmerId` anonim, dan seluruh field hash dipublikasikan di metadata IPFS
  (`properties.hashInput`) supaya siapa pun bisa memverifikasi tanpa backend.
  Golden vector v2 sudah dicocokkan dengan implementasi Python independen.
- Jumlah desimal dibekukan di `v2.js`. Benda asing memakai 3 desimal: dibulatkan
  ke 2, nilai 0,024% ikut jadi 0,02% dan batch naik ke Premium tanpa hak.
- Batch lama tetap diverifikasi dengan `v1.js`. Mengubah v2 = buat `v3.js`.

Verifikasi publik menghitung ulang hash dari database **di setiap request**.
Yang di-cache (Redis kalau `REDIS_URL` diisi, memori kalau tidak) hanya hasil
baca blockchain yang sudah tercatat. Data yang dirusak di database langsung
memunculkan `DATA_WARNING` + alert admin (AC-07), tidak tertunda 5 menit.

## Tiga sakelar

| Variabel                    | Pilihan                      | Keterangan                                                   |
| --------------------------- | ---------------------------- | ------------------------------------------------------------ |
| `AUTH_PROVIDERS`          | `phone_pin,wallet`         | Metode login yang aktif; keduanya bisa bersamaan             |
| `CHAIN_MODE`              | `simulated` \| `polygon` | Blockchain sungguhan atau tabel`chain_records`             |
| tabel`metric_definitions` | data, bukan skema            | Rentang sah + ambang anomali tiap metrik; ubah tanpa migrasi |

`CHAIN_MODE=simulated` menjalankan seluruh alur tanpa RPC atau faucet, dan
setiap response menandainya `simulated: true`. Pencatatan simulasi hanya boleh ke
database lokal: bila `DATABASE_URL` menunjuk host lain (misalnya Supabase),
commit, serah terima, dan burn ditolak dengan `409 CHAIN_SIMULATED_BLOCKED`, dan
worker tidak mencatat otomatis (`src/lib/pengamanSimulasi.js`).
Pindah ke Polygon: lihat `Blockchain/README.md`.

## Database: Supabase

Pakai **Session pooler** (port 5432):

```
postgresql://postgres.<project-ref>:<PASSWORD>@aws-0-<region>.pooler.supabase.com:5432/postgres
```

- Jangan `db.<ref>.supabase.co` (IPv6-only; runner CI IPv4-only).
- Jangan Transaction pooler (6543): antrean dan commit memakai advisory lock
  yang butuh sesi tetap.
- CA Supabase di-pin di `certs/supabase-prod-ca-2021.crt`; verifikasi TLS
  tidak pernah dimatikan. Sidik jari SHA-256:
  `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`

Backend bicara ke Postgres lewat `pg`, bukan PostgREST: butuh SQL mentah,
transaksi multi-tabel, dan agregasi JSONB.

## Nama wilayah dari koordinat

`GET /geo/wilayah?lat=&lng=` (wajib login) mengembalikan `provinsi`, `kabKota`,
`kecamatan`, `kelDesa`, dan `sumber` untuk kartu lokasi sawah di Frontend.

- Kecamatan dan kel/desa dari **Nominatim (OpenStreetMap)**. Data OSM di
  pedesaan Indonesia masih bolong, jadi field yang tidak ketemu bernilai `null`
  dan Frontend menandainya sebagai perkiraan. Request ke Nominatim diantre
  maksimal 1/detik (kebijakan pemakaian) dan hasilnya di-cache 30 hari.
- Kab/kota cadangan dari `data/indonesia-kabkota.json` (GADM, 394 kab/kota,
  sebelum pemekaran terbaru), dipakai kalau Nominatim gagal atau tidak
  menjawab kab/kota.
- `GEOCODER_URL` kosong mematikan Nominatim (test memakai ini).

## Test

```bash
npm test --workspace Backend            # unit + integrasi (integrasi dilewati kalau DB tidak ada)
```

| Jenis          | File                                                   | Butuh                                            |
| -------------- | ------------------------------------------------------ | ------------------------------------------------ |
| Unit           | `app`, `hash`, `hash-v2`, `quality`, `units`, `wilayah` | tidak ada                                        |
| Integrasi HTTP | `flow.int.test.js`                                   | Postgres yang sudah dimigrasi                    |
| Integrasi MQTT | `mqtt.int.test.js`                                   | Postgres (broker aedes dijalankan di dalam test) |

Test integrasi membuat akun, petani, dan batch sendiri, lalu menghapusnya lagi.
Menjalankan terhadap Supabase dev:

```bash
TEST_DATABASE_URL="<connection string>" npm run test:int --workspace Backend
```

Terhadap blockchain sungguhan (node Hardhat lokal, contract sudah di-deploy):

```bash
TEST_CHAIN_MODE=polygon TEST_CHAIN_ID=31337 TEST_CHAIN_RPC_URL=http://127.0.0.1:8545 \
TEST_CHAIN_CONTRACT_ADDRESS=<alamat> TEST_CHAIN_RECORDER_PRIVATE_KEY=<kunci akun #0 Hardhat> \
TEST_CHAIN_EXPLORER_URL= TEST_DATABASE_URL="..." npm run test:int --workspace Backend
```

`test/hash*.test.js` memuat **golden vector**. Kalau merah, bukan test-nya yang
diperbaiki: perubahan itu akan membuat batch yang sudah on-chain gagal verifikasi.

## Struktur

```
src/
├── config.js              validasi env saat boot
├── app.js / index.js      express app / server + MQTT + worker
├── auth/providers/        phonePin.js | wallet.js (EIP-4361)
├── routes/                auth, users, farmers, batches, milling, verify (+QR), iot, reports, geo
└── services/
    ├── milling.js         pendaftaran, antrean per mesin, finalisasi, timeout
    ├── iot.js             ingestion bersama MQTT & HTTP
    ├── mqtt.js            klien broker, topik, perintah
    ├── quality.js         tingkat mutu, acuan SNI 6128:2020
    ├── commit.js          metadata IPFS → hash v2 → mint
    ├── handoff.js         serah terima & penolakan distributor
    ├── verify.js          verifikasi publik
    ├── wilayah.js         nama wilayah dari koordinat (Nominatim + data/indonesia-kabkota.json)
    ├── hash/              canonical.js, v1.js, v2.js
    ├── chain/             simulated.js | polygon.js, abi.js, custody.js
    ├── ipfs/              pinata.js | simulated.js
    └── workers.js         antrean, timeout IoT, sensor diam, retry commit
scripts/                   dev-broker.mjs, simulate-device.mjs
```

## Format response

Setiap endpoint, termasuk saat error, memakai bentuk yang sama (PRD §6.1):

```json
{ "success": true, "data": {}, "message": "OK", "error": null }
{ "success": false, "data": null, "message": "...", "error": { "code": "BAD_REQUEST", "details": [{ "field": "pin", "message": "..." }] } }
```

## Status

Sudah jalan dan diuji end-to-end (Supabase + MQTT + node Hardhat lokal):
F-01 s.d. F-11 kecuali yang di bawah.

Belum / di luar backend:

- Deploy contract ke Amoy (butuh persetujuan Hans atas perubahan contract,
  RPC, dan wallet minter berisi POL)
- `PATCH /batches/:id/status` bebas dari PRD §6.2 sengaja tidak dibuat:
  perubahan status hanya lewat aksi yang tercatat (batal, selesai giling, dsb.)
- Notifikasi Telegram (F-08 opsional)
- F-12 YOLO (opsional)

[api]: https://claude.ai/code/artifact/5a089e8c-b822-4f4f-a8a5-46345247cf50
