# JejakPangan — Frontend

Sistem ketertelusuran pangan berbasis blockchain & IoT. Repo ini adalah bagian **frontend**, dibangun pakai React + Vite (bukan Next.js seperti di PRD awal — keputusan tim FE karena belum terbiasa dan waktu pengembangan terbatas).

> **Status: dalam pengembangan aktif.** README ini sifatnya sementara, akan diperbarui seiring progress.

## Tech Stack

- React + Vite
- Tailwind CSS v4 (via `@tailwindcss/vite` plugin)
- React Router v6 (routing + nested routes)
- Zustand (state management, auth session)
- Axios (HTTP client, belum terhubung ke backend asli)

## Menjalankan Project

```bash
npm install
npm run dev
```

Belum butuh file `.env` untuk development — `src/services/api.js` fallback ke `http://localhost:5000/api` kalau `VITE_API_URL` tidak di-set. Kalau backend jalan di port/host lain, buat `.env` di root:

```
VITE_API_URL=http://localhost:xxxx/api
```

## Design System

Acuan visual: landing page (Figma "JejakPangan — UI Design", frame "02 · Landing Page" dan "Foundations & Components"). Layar internal (Admin Pabrik dan Admin Sistem) memakai warna dan font yang sama, dengan gaya "buku catatan pabrik":

- Data tampil sebagai tabel atau baris bergaris tipis, bukan kumpulan kartu. Garis hijau tua (`border-jp-hijau-tua`) membuka bagian, garis tipis (`border-jp-hijau-garis`) memisahkan baris.
- Hierarki dari ukuran huruf dan jarak. Sudut `rounded-md`, tanpa bayangan kecuali elemen melayang.
- Status berupa titik dan teks (`TandaStatus`), bukan pil. Saringan berupa tab bergaris bawah.
- Ikon hanya bila membantu mengenali tindakan atau tingkat masalah. Penjelasan hanya bila pengguna butuh untuk bertindak.

### Warna

Semua warna didaftarkan sebagai token di `src/index.css` (`@theme`) dan dipakai lewat kelas Tailwind, misalnya `bg-jp-putih` atau `text-jp-tinta`. Jangan memakai kelas warna bawaan Tailwind (`bg-white`, `text-gray-900`, `red-600`) atau hex lepas di kode baru. Warna baru ditambahkan sebagai token dulu, lalu dicatat di tabel ini.

| Token | Hex | Dipakai untuk |
|---|---|---|
| `jp-krem` | `#FBFAF8` | Latar halaman (GSM) |
| `jp-hijau-tua` | `#243E1F` | Tombol utama, aksen, status selesai (GSM) |
| `jp-amber` | `#F8AD2D` | Tombol aksen, sorotan (GSM). Bukan untuk teks di atas krem |
| `jp-hijau-sekunder` | `#4F644A` | Teks pendukung bernuansa hijau |
| `jp-hijau-nonaktif` | `#9AA596` | Elemen nonaktif saja, bukan teks |
| `jp-hijau-garis` | `#D4D8D1` | Garis antarbaris dan tepi isian |
| `jp-hijau-muda` | `#E6E7E2` | Latar chip, ikon, info |
| `jp-amber-muda` | `#FAE7C5` | Latar peringatan, status berproses |
| `jp-amber-teks` | `#94600A` | Teks kecil amber di atas krem |
| `jp-merah-tanah` | `#8B3123` | Ditolak, galat, tombol bahaya |
| `jp-merah-muda` | `#F0E6E3` | Latar galat |
| `jp-putih` | `#FFFFFF` | Kartu dan header di atas latar krem |
| `jp-tinta` | `#101828` | Judul dan teks utama |
| `jp-tinta-sedang` | `#1E2939` | Teks tebal sekunder |
| `jp-abu-teks` | `#4A5565` | Teks pendukung |
| `jp-secondary` | `#4D4D4D` | Paragraf isi landing |
| `jp-abu-garis` | `#F3F4F6` | Garis tipis, latar netral |
| `jp-ungu` | `#6B3FC9` | Hash transaksi dan status on-chain |
| `jp-alur-1` s.d. `jp-alur-5` | `#A3B898` ... `#243E1F` | Hanya tanda grafik tahap alur |

Warna khusus ilustrasi SVG landing (kulit, tanah, daun) ada di `src/components/landing/ilustrasi/warna.js` dan tidak dipakai untuk teks, tombol, atau latar. Hitam murni tidak dipakai.

Bayangan: hanya `shadow-jp-angkat`, untuk elemen melayang seperti dropdown.

### Font

**Stack Sans Headline** untuk judul (`font-heading`) dan **Stack Sans Text** untuk isi (`font-body`), disimpan sendiri di `src/assets/fonts/` dan didaftarkan di `src/fonts.css` (lisensi SIL OFL 1.1). Jangan memuat font dari Google Fonts: `<link>`-nya menahan tampilan sampai selesai diunduh.

### Komponen dasar layar internal (`src/components/ui/`)

| Komponen | Isi |
|---|---|
| `Tombol` | Tombol. Varian `utama`, `aksen`, `kedua`, `bahaya`, `bahaya-garis`, `polos`; ukuran `sedang` dan `kecil`, keduanya minimal 44px. Prop `ke` untuk tautan router |
| `KepalaHalaman` | Judul halaman, subjudul, tautan kembali, tombol aksi |
| `Seksi`, `JudulSeksi` | Bagian halaman dengan garis di atasnya, dan judulnya |
| `KotakAngka` | Kotak satu angka untuk Ringkasan dan Antrean |
| `KotakCari`, `TabSaring`, `NavigasiHalaman` | Pencarian, saringan status, dan pindah halaman untuk daftar |
| `TandaStatus` | Titik berwarna dan teks status. Untuk batch pakai `pabrik/StatusBatch` |
| `Banner` | Pesan sebaris: `info`, `sukses`, `peringatan`, `galat` |
| `Keadaan` | `Pemuat`, `Kosong`, `Galat` |
| `kelas.js` | `kelasInput()` untuk isian formulir, `kelasTombol()` untuk elemen yang tampil sebagai tombol, `TABEL` untuk tabel data |

Kerangka halaman Admin Pabrik: `src/components/pabrik/PabrikLayout.jsx` (prop `title`, `subjudul`, `aksi`, `kembali`, `lebar`).

### Batch uji

Batch dengan `isTest: true` diberi tanda "Batch uji" di samping statusnya (`components/pabrik/TandaUji.jsx`). Tab status di daftar batch hanya memuat batch biasa supaya jumlahnya sama dengan Ringkasan; batch uji ada di tab "Batch uji" dan "Semua" (`paramSaring` di `utils/batchStatus.js`). Admin JejakPangan bisa menghapusnya dari halaman detail. Aturan lengkapnya di `Backend/README.md`.

### Penanda mode simulasi

Saat Backend memakai `CHAIN_MODE=simulated` dan bukan production, header Admin Pabrik menampilkan label kecil "Simulasi". Di production label ini tidak tampil, termasuk bila hosting sengaja memakai mode simulasi untuk demo. Tidak ada penanda per batch: Backend menolak pencatatan simulasi ke database bersama, jadi batch simulasi hanya ada di database lokal. Logikanya di `src/services/modeChain.js`.

### Aturan lain

- Mobile-first (375-414px), target sentuh minimal 44px.
- Tidak membuat `tailwind.config.js`; Tailwind v4 dikonfigurasi lewat CSS.

## Status Halaman

| Route | File | Role | Status |
|---|---|---|---|
| `/` | `Landing.jsx` | Publik | ✅ Selesai |
| `/login` | `Login.jsx` | Publik | ✅ Selesai (auth masih mock, lihat bagian Backend) |
| `/input` | `InputBatch.jsx` (F-01) | Petani | ✅ Selesai |
| `/riwayat` | `Riwayat.jsx` (F-04) | Petani | ✅ Selesai |
| `/verify/:batchId` | `Verify.jsx` (F-05, F-06, F-10) | Publik + Distributor | 🔴 **Belum dibuat sama sekali** |
| `/dashboard` | `Dashboard.jsx` | Admin | 🟡 Layout shell doang (sidebar + `Outlet`) |
| `/dashboard` (index) | `dashboard/Overview.jsx` (F-09) | Admin | 🟡 Masih dummy |
| `/dashboard/batches` | `dashboard/ManajemenBatch.jsx` | Admin | 🟡 Masih dummy |
| `/dashboard/iot` | `dashboard/MonitoringIot.jsx` (F-07/F-08) | Admin | 🟡 Masih dummy |
| `/dashboard/users` | `dashboard/Pengguna.jsx` | Admin | 🟡 Masih dummy |
| `/dashboard/settings` | `dashboard/Settings.jsx` | Admin | 🟡 Masih dummy, scope belum ditentukan (tidak ada di PRD) |

## Struktur Folder

```
src/
├─ pages/              # 1 file = 1 route
│  └─ dashboard/        # nested routes di bawah /dashboard
├─ components/          # komponen dipakai lintas halaman (FarmerSidebar, ProtectedRoute)
├─ store/useAuthStore.js  # session: user, token, role, hasRole()
├─ services/api.js      # axios instance
└─ assets/              # gambar, penamaan simple (logo.png, hero.png, partner-1.png dst)
```

## Auth & Role

Role disimpan di `useAuthStore` (`role: 'farmer' | 'distributor' | 'admin'`), dibaca dari `user.role` saat `setCredentials()` dipanggil. Route dilindungi lewat `<ProtectedRoute allowedRoles={[...]}>`, redirect ke `/login` kalau role tidak sesuai.

**Login saat ini masih mock** (belum ada backend): role ditentukan dari digit pertama nomor HP yang diinput — `1` → farmer, `2` → distributor, `3` → admin. Ini sementara, dihapus begitu integrasi API asli.

---

## Untuk Backend

Belum ada pemanggilan API asli dari frontend manapun — semua state saat ini dummy/lokal (`useState`). Berikut kebutuhan endpoint berdasarkan apa yang sudah dibangun di FE, supaya kontrak datanya nyambung pas integrasi:

### 1. Auth
`POST /api/auth/login` — body `{ phone, pin }`.
Response **wajib** menyertakan objek `user` dengan field `role` (persis salah satu dari: `farmer` | `distributor` | `admin`) — FE langsung baca `user.role` tanpa mapping tambahan. Header selanjutnya pakai `Authorization: Bearer <token>` (interceptor sudah otomatis nempelin dari localStorage).

### 2. Input Batch (F-01) — `POST /api/batches`
Field yang dikirim FE: `farmerName`, `riceVariety`, `harvestDate`, `weightKg`, `locationLat`/`locationLng`, `notes` (optional), `millName` (optional), `internalBatchNumber` (optional), + foto (multipart, maks 5 file, JPG/PNG, maks 5MB/file).

### 3. Riwayat (F-04) — `GET /api/batches` (scoped ke petani yang login)
FE butuh tiap item punya: `batchId`, `riceVariety`, `harvestDate`, `weightKg`, `status`. **Enum status harus persis 6 nilai ini**: `pending`, `hashed`, `on_chain`, `in_transit`, `delivered`, `rejected` — FE mapping warna badge berdasarkan string ini apa adanya. Kalau `status = rejected`, sertakan field alasan penolakan.

QR hanya ditampilkan aktif di FE kalau status `on_chain`/`in_transit`/`delivered` — selain itu FE render tombol disabled "QR belum tersedia", jadi backend tidak perlu generate QR untuk status di luar itu.

### 4. Verifikasi Konsumen (F-05) — `GET /api/verify/:batchId` (public)
**Ini yang paling penting**: response harus punya flag eksplisit `verified: boolean`. FE punya 2 tampilan yang berbeda total (bukan cuma beda teks) — kalau `verified: false`, seluruh data batch (foto, varietas, tanggal, berat) akan disembunyikan di FE, jadi backend juga sebaiknya tidak perlu mengembalikan detail sensitif itu kalau hash tidak cocok.

### 5. Konfirmasi Distributor (F-06) — `POST /api/batches/:id/accept`
Body: `kondisiFisik` (enum: `baik` | `cukup` | `rusak`), `catatan` (optional), foto bukti (multipart).

### 6. Penolakan Distributor (F-10) — `POST /api/batches/:id/reject`
Body: `alasan` — **harus salah satu dari 5 string tetap ini** (FE pakai persis ini di dropdown): `"Beras berbau tidak normal / apek"`, `"Ditemukan kutu atau kontaminan"`, `"Berat tidak sesuai yang tertera"`, `"Kemasan rusak / QR Code tidak terbaca"`, `"Kondisi lainnya"`. Kalau `"Kondisi lainnya"`, field `catatanDetail` wajib diisi (FE validasi wajib di sisi client, tapi sebaiknya divalidasi juga di backend). Plus foto bukti (multipart).

### Belum ada kontrak untuk:
Dashboard admin (F-09, F-08, F-11) — semua sub-halaman (`Overview`, `ManajemenBatch`, `MonitoringIot`, `Pengguna`) masih dummy, belum ada bentuk data yang di-define dari sisi FE. Akan diupdate begitu halaman-halaman itu selesai dibangun.

## TODO Frontend (urutan prioritas)
1. `Verify.jsx` (F-05, F-06, F-10) — belum ada sama sekali
2. `dashboard/Overview.jsx` (F-09)
3. `dashboard/ManajemenBatch.jsx`, `MonitoringIot.jsx`, `Pengguna.jsx`
4. Integrasi API asli menggantikan seluruh mock state
5. `dashboard/Settings.jsx` — scope belum ditentukan 
```