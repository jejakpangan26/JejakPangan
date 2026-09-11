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

Warna & font mengikuti Graphic Standard Manual (GSM), sudah disuntik di `src/index.css` via `@theme`:

| Token | Hex | Kegunaan |
|---|---|---|
| `--color-jp-bg` | `#FBFAF8` | Background utama |
| `--color-jp-primary` | `#243E1F` | Teks utama, aksen hijau |
| `--color-jp-action` | `#F8AD2D` | Tombol aksi utama |
| `--color-jp-secondary` | `#4D4D4D` | Teks sekunder |

Font: **Stack Sans Headline** (Google Fonts, dimuat via `<link>` di `index.html`), dipakai khusus untuk judul/heading lewat class `font-['Stack_Sans_Headline']`. Body text pakai font default.

`vite.config.js`, `index.css`, dan `tailwind.config.js` (tidak ada, sengaja tidak dibuat — Tailwind v4 pakai config berbasis CSS) **tidak boleh diubah** tanpa koordinasi, banyak halaman lain bergantung ke setup ini.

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