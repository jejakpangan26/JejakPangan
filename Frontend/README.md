# JejakPangan — Frontend

Aplikasi web JejakPangan: landing page, verifikasi publik lewat QR, dan layar
kerja Admin Pabrik, distributor, serta Admin JejakPangan.

React 19 + Vite, Tailwind CSS v4 (dikonfigurasi lewat CSS, tanpa
`tailwind.config.js`), React Router 7, Zustand, dan Reown AppKit untuk login
wallet.

## Menjalankan

Dari **root** repo (bukan dari folder ini), lihat [README utama](../README.md):

```bash
npm install
npm run dev:fe        # hanya Frontend
npm run dev           # Frontend + Backend
```

Tanpa `.env`, `src/services/api.js` memakai `http://localhost:5000/api/v1`.
Variabel lain ada di [.env.example](.env.example) (salin ke `.env.local`).
Nilai `VITE_*` tertanam di hasil build, jadi jangan isi dengan rahasia.

## Rute

| Rute | Halaman | Untuk |
|---|---|---|
| `/` | `pages/Landing.jsx` | Publik |
| `/verify/:tokenId`, `/v/:kode` | `pages/Verify.jsx` | Publik (hasil pindai QR), konfirmasi distributor |
| `/pindai` | `pages/Pindai.jsx` | Publik, pemindai QR dari kamera |
| `/login`, `/daftar` | `pages/Login.jsx`, `pages/Daftar.jsx` | Admin Pabrik dan distributor; pendaftaran Admin Pabrik |
| `/pabrik/*` | `pages/pabrik/` | Admin Pabrik: antrean giling, batch, petani, alert |
| `/distributor` | `pages/distributor/` | Distributor |
| `/admin/masuk` | `pages/Login.jsx` (`portal="admin"`) | Pintu masuk Admin JejakPangan |
| `/admin/*` | `pages/dashboard/` | Admin JejakPangan: ringkasan, batch, petani, IoT, pengguna |

Rute dilindungi `components/ProtectedRoute.jsx`, yang memeriksa peran ke
`GET /auth/me`. Backend tetap memeriksa peran di setiap endpoint.

## Struktur folder

```
src/
├─ pages/        1 file = 1 rute (pabrik/, dashboard/, distributor/, shared/)
├─ components/   komponen lintas halaman; ui/ = komponen dasar layar internal
├─ services/     API (axios), sesi, wallet, pemindai QR
├─ store/        sesi login (Zustand, disimpan di localStorage maks. 1 jam)
├─ utils/        logika murni + unit test-nya (*.test.js)
└─ assets/       logo, font (SIL OFL), logo mitra
```

## Test

```bash
npm test --workspace Frontend      # Vitest
npm run lint --workspace Frontend  # ESLint
```

## Design System

Layar internal (Admin Pabrik dan Admin Sistem) memakai warna dan font yang sama, dengan gaya "buku catatan pabrik":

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
