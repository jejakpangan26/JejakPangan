# Landing "Cerita di Balik Beras" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ganti hero landing dengan diorama SVG bergerak (C), lalu tambah panorama perjalanan (A) dan bab-bab berbasis scroll (B) yang menggantikan "Cara Kerja Sistem".

**Architecture:** Satu set ilustrasi SVG sebagai komponen React `<g>` yang dipakai ulang di tiga bagian. Gerak memakai library `motion` (loop, masuk, scroll-linked). Dua fungsi murni kecil (`babAktif`, `modeBab`) memegang logika yang bisa salah dan diuji dengan Vitest. Sisanya diverifikasi lewat lint, build, scan RYUX, dan render Playwright.

**Tech Stack:** React 19, Vite, Tailwind v4, `motion` (^14.14.0), Vitest (^5.0.0, sama dengan Backend), Playwright MCP untuk render.

**Spec:** `docs/superpowers/specs/2026-11-28-landing-cerita-beras-design.md`

## Global Constraints

- **Jangan commit atau push.** Hans yang commit sendiri. Setiap task berakhir dengan perubahan di working tree.
- Palet UI hanya token di `Frontend/src/index.css` (`@theme`). Jangan tambah atau gabung token.
- Dua nada khusus ilustrasi: `kulit: '#A8693F'`, `tanah: '#6B4A2E'`. Hanya di `ilustrasi/warna.js`, tidak pernah untuk teks, tombol, atau latar bagian.
- Judul memakai `font-['Stack_Sans_Headline']`, seperti di `Landing.jsx`.
- Gaya ilustrasi: berbasis bidang, tanpa outline hitam, gradasi 2–3 nada per objek, cahaya pagi dari kiri atas, langit krem → amber muda (bukan biru), bayangan elips buram, petani bercaping tanpa detail wajah.
- Gerak: hanya `transform` dan `opacity` (plus `pathLength` untuk jalur). Masuk 400–700 ms ease-out. Loop 3–8 s ease-in-out. Parallax kursor maksimal 8 px, hanya `pointer: fine`. Loop berhenti di luar layar. Tanpa pustaka smooth-scroll.
- Filter SVG (`jp-noise`, `jp-bayangan`) dipakai hemat dan tidak pernah berada di grup yang dianimasikan. Target 60 fps di laptop biasa.
- `hero.png` tidak dihapus, hanya tidak di-import lagi.
- `prefers-reduced-motion`: semua loop dan parallax mati; tampil dalam keadaan akhir; B tersusun ke bawah.
- Semua SVG dekoratif `aria-hidden="true"`; cerita ada di teks HTML. Heading: `h1` hero, `h2` judul A dan B, `h3` judul bab.
- Fakta produk hanya dari bagian "Fakta produk" di spec. Tanpa angka, nama, atau kelas mutu spesifik di ilustrasi.
- Copy yang dipatok spec (pakai persis): label titik A `"Petani"`, `"Penggilingan & uji mutu"`, `"Tercatat di blockchain"`, `"Distributor"`, `"Kamu"`; lencana `"Kelas mutu SNI"`; petunjuk strip `"geser →"`. Judul bagian dan teks bab memakai draf di spec, boleh disempurnakan tanpa menambah fakta.
- Setelah setiap edit, hook RYUX scan berjalan otomatis. Perbaiki setiap fail; untuk warn, perbaiki atau tulis alasannya di laporan task.

## Review Focus

1. **Lompat lewat tautan navbar ke tengah B** (`#cara-kerja`): bab aktif dan adegan harus langsung benar, bukan berkedip dari bab 1. → Uji batas `babAktif` (Task 1) + cek render di Task 5.
2. **Lebar layar atau jenis pointer berubah saat halaman terbuka** (tablet diputar, jendela di-resize melewati 768 px): mode B harus ikut berganti tanpa reload. → Uji `modeBab` (Task 1) + listener `matchMedia` (Task 5).
3. **Tautan hash tertutup navbar sticky**: judul `#perjalanan` dan `#cara-kerja` harus terlihat di bawah navbar setelah klik. → `scroll-mt-24` di Task 4 dan 5, dicek render.
4. **Strip horizontal A di ponsel membuat seluruh halaman bisa digeser ke samping**: hanya strip yang boleh scroll horizontal. → Cek `document.documentElement.scrollWidth === clientWidth` pada 360 px di Task 6.
5. **Pengaturan "kurangi gerakan" diaktifkan saat halaman terbuka**: loop berhenti tanpa reload. → `useReducedMotion` bersifat reaktif; cek dengan Playwright `browser_emulate_media` di Task 6.

---

## File Structure

```
Frontend/
  package.json                      + motion, + vitest, + script "test"
  src/components/landing/
    gerak.js                        fungsi murni: babAktif, modeBab
    gerak.test.js
    useModeBab.js                   hook: matchMedia → modeBab
    ilustrasi/
      warna.js                      WARNA (palet + kulit, tanah)
      Defs.jsx                      <defs>: gradasi, bayangan, noise (sekali per <svg>)
      Langit.jsx  Sawah.jsx  RumpunPadi.jsx  Petani.jsx  Penggilingan.jsx
      SensorIot.jsx  BlokRantai.jsx  KarungQr.jsx  TrukDistributor.jsx  PonselPindai.jsx
      LembarIlustrasi.jsx           lembar pratinjau, hanya mode dev
    HeroDiorama.jsx                 bagian C
    PanoramaPerjalanan.jsx          bagian A
    BabPerjalanan.jsx               bagian B
    adegan/
      AdeganTanam.jsx AdeganGiling.jsx AdeganCatat.jsx AdeganDistributor.jsx AdeganPindai.jsx
  src/App.jsx                       + route /dev/ilustrasi (hanya import.meta.env.DEV)
  src/pages/Landing.jsx             susun ulang
```

---

### Task 1: Dependensi, Vitest, dan logika gerak murni

**Files:**
- Modify: `Frontend/package.json`
- Create: `Frontend/src/components/landing/gerak.js`
- Test: `Frontend/src/components/landing/gerak.test.js`

**Interfaces:**
- Produces:
  - `babAktif(progres: number, jumlahBab: number): number`: indeks bab 0-based untuk progres scroll 0..1. Progres di luar 0..1 di-clamp. Pembagian rata: bab `i` aktif untuk `[i/n, (i+1)/n)`; progres 1 → `n-1`.
  - `modeBab({ lebar: number, pointerKasar: boolean, kurangiGerak: boolean }): 'sticky' | 'tumpuk'`: `'sticky'` hanya bila `lebar >= 768 && !pointerKasar && !kurangiGerak`.

- [ ] **Step 1: Pasang dependensi**

Run (dari root repo): `npm install motion@^14.14.0 --workspace Frontend && npm install -D vitest@^5.0.0 --workspace Frontend`
Lalu tambah `"test": "vitest run"` ke `scripts` di `Frontend/package.json`.
Expected: keduanya muncul di `Frontend/package.json`.

- [ ] **Step 2: Tulis test yang gagal**

```js
import { describe, it, expect } from 'vitest';
import { babAktif, modeBab } from './gerak';

describe('babAktif', () => {
  it('membagi progres rata ke 5 bab', () => {
    expect(babAktif(0, 5)).toBe(0);
    expect(babAktif(0.19, 5)).toBe(0);
    expect(babAktif(0.2, 5)).toBe(1);
    expect(babAktif(0.5, 5)).toBe(2);
    expect(babAktif(0.99, 5)).toBe(4);
    expect(babAktif(1, 5)).toBe(4);
  });
  it('meng-clamp progres di luar 0..1', () => {
    expect(babAktif(-0.3, 5)).toBe(0);
    expect(babAktif(1.4, 5)).toBe(4);
  });
});

describe('modeBab', () => {
  it('sticky hanya untuk layar lebar dengan mouse dan gerak diizinkan', () => {
    expect(modeBab({ lebar: 1280, pointerKasar: false, kurangiGerak: false })).toBe('sticky');
    expect(modeBab({ lebar: 768, pointerKasar: false, kurangiGerak: false })).toBe('sticky');
  });
  it('tumpuk untuk ponsel, perangkat sentuh, atau kurangi gerak', () => {
    expect(modeBab({ lebar: 767, pointerKasar: false, kurangiGerak: false })).toBe('tumpuk');
    expect(modeBab({ lebar: 1024, pointerKasar: true, kurangiGerak: false })).toBe('tumpuk');
    expect(modeBab({ lebar: 1280, pointerKasar: false, kurangiGerak: true })).toBe('tumpuk');
  });
});
```

- [ ] **Step 3: Jalankan, pastikan gagal**

Run: `cd Frontend && npx vitest run src/components/landing/gerak.test.js`
Expected: FAIL, modul `./gerak` tidak ditemukan.

- [ ] **Step 4: Implementasi `babAktif` dan `modeBab` di `gerak.js`**

- [ ] **Step 5: Jalankan, pastikan lulus**

Run: `cd Frontend && npx vitest run src/components/landing/gerak.test.js`
Expected: PASS, 4 test.

---

### Task 2: Set ilustrasi SVG + lembar pratinjau dev

**Files:**
- Create: `Frontend/src/components/landing/ilustrasi/*` (lihat File Structure)
- Modify: `Frontend/src/App.jsx` (route dev)

**Interfaces:**
- Consumes: `motion` (Task 1).
- Produces:
  - `WARNA` dari `ilustrasi/warna.js`: `{ krem:'#FBFAF8', hijauTua:'#243E1F', hijauSekunder:'#4F644A', hijauMuda:'#E6E7E2', hijauGaris:'#D4D8D1', amber:'#F8AD2D', amberMuda:'#FAE7C5', merahTanah:'#8B3123', kulit:'#A8693F', tanah:'#6B4A2E' }`.
  - `<Defs />`: render `<defs>` berisi id tetap: `jp-gradasi-langit`, `jp-gradasi-padi-hijau`, `jp-gradasi-padi-kuning`, `jp-bayangan` (filter blur), `jp-noise` (filter turbulence ringan). Dipasang sekali di tiap `<svg>` induk.
  - Setiap komponen objek: elemen `<g>` (bukan `<svg>`), props `{ x = 0, y = 0, skala = 1, bergerak = false }` plus prop khusus di bawah. Saat `bergerak` true, loop internalnya berjalan; saat false, diam dalam pose dasar.
    - `RumpunPadi`: `+ { matang = false, fase = 0 }` (kuning bila matang; `fase` detik penunda loop goyang).
    - `Petani`: `+ { pose = 'panen' | 'berdiri' }`.
    - `Penggilingan`: roda berputar saat `bergerak`.
    - `SensorIot`: `+ { memancar = false }` (gelombang sinyal).
    - `BlokRantai`: `+ { jumlah = 3, menyala = -1 }` (indeks blok yang menyala; -1 tidak ada).
    - `KarungQr`: `+ { berlabel = true }`.
    - `TrukDistributor`, `PonselPindai`: `+ { centang = false }` (tanda selesai).
    - `Langit`, `Sawah`: `+ { lebar, tinggi }` (latar penuh). Langit memakai `jp-gradasi-langit`, awan bergeser saat `bergerak`.
  - Untuk gerak: `useReducedMotion()` di dalam komponen memaksa diam.

- [ ] **Step 1: Buat `warna.js` dan `Defs.jsx`** dengan nilai dan id di atas.

- [ ] **Step 2: Buat sepuluh komponen objek** mengikuti gaya ilustrasi di Global Constraints. Satu skala acuan: tinggi petani berdiri 100 unit pada `skala=1`, objek lain proporsional (rumpun padi ~70, penggilingan ~140, blok ~28 per sisi). Loop: goyang padi rotasi ±3° dari pangkal 3,5 s; roda 360° per 6 s linear; awan geser 8 s; sensor gelombang 2 cincin opacity 3 s; blok denyut skala 1→1,04 4 s; petani turun-naik 2 unit 4 s.

- [ ] **Step 3: Buat `LembarIlustrasi.jsx`** yang menampilkan semua objek dalam dua baris (diam dan `bergerak`), di atas latar `jp-bg`. Tambah ke `App.jsx`: `{import.meta.env.DEV && <Route path="/dev/ilustrasi" element={<LembarIlustrasi />} />}` dengan import lazy.

- [ ] **Step 4: Verifikasi**

Run: `cd Frontend && npx eslint src/components/landing src/App.jsx && npx vite build`
Expected: lint tanpa error; build sukses; tidak ada chunk `LembarIlustrasi` yang dimuat dari halaman produksi (route dibuang di build produksi).
Render: Playwright buka `http://localhost:5177/dev/ilustrasi` di 1280 px, screenshot. Cek: satu cahaya dari kiri atas, tidak ada outline hitam, tidak ada biru, petani dan padi terlihat satu set.

---

### Task 3: C, hero diorama

**Files:**
- Create: `Frontend/src/components/landing/HeroDiorama.jsx`
- Modify: `Frontend/src/pages/Landing.jsx` (kolom kanan hero, href tombol)

**Interfaces:**
- Consumes: komponen dan `WARNA`, `Defs` dari Task 2.
- Produces: `export default function HeroDiorama()`: tanpa props; mengisi slot `w-full max-w-md lg:max-w-xl aspect-square`, `max-w-sm` di bawah 768 px.

- [ ] **Step 1: Implementasi `HeroDiorama`**: satu `<svg viewBox="0 0 400 400" aria-hidden="true">` dengan `clipPath` lingkaran. Isi: langit, bukit, petak sawah, petani `pose="panen"` di depan, penggilingan tengah belakang, `BlokRantai jumlah={3}` kecil di langit kanan, matahari. Masuk: skala 0,92→1 + opacity 600 ms ease-out, lalu lapisan belakang→depan muncul dengan jeda 80 ms. Parallax: lapisan depan geser maks 8 px, belakang maks 3 px mengikuti kursor, hanya bila `matchMedia('(pointer: fine)')` dan tidak `useReducedMotion()`.

- [ ] **Step 2: Pasang di `Landing.jsx`**: ganti `<img src={hero} …>` dengan `<HeroDiorama />`, hapus import `hero.png`, ubah `href` tombol "Pelajari Lebih Lanjut" dari `#tentang` ke `#perjalanan`. Copy tombol tetap.

- [ ] **Step 3: Verifikasi**

Run: `cd Frontend && npx eslint src/pages/Landing.jsx src/components/landing && npx vite build`
Expected: bersih, build sukses.
Render Playwright di 1280 dan 390 px: diorama di kanan (desktop) / di bawah teks (ponsel), tidak terpotong; judul hero tidak bergeser dibanding sebelumnya.

---

### Task 4: A, panorama perjalanan

**Files:**
- Create: `Frontend/src/components/landing/PanoramaPerjalanan.jsx`
- Modify: `Frontend/src/pages/Landing.jsx` (sisipkan setelah hero)

**Interfaces:**
- Consumes: komponen Task 2.
- Produces: `export default function PanoramaPerjalanan()`: `<section id="perjalanan" className="scroll-mt-24 …">`.

- [ ] **Step 1: Implementasi**: `h2` "Dari sawah sampai ke piringmu" + satu kalimat pengantar. Satu `<svg viewBox="0 0 1600 500" aria-hidden="true">` lebar, kiri→kanan: petani + padi matang, penggilingan + `SensorIot`, `BlokRantai` + `KarungQr`, `TrukDistributor`, `PonselPindai`. Jalur `<path>` putus-putus amber menyambung kelima titik; konstanta `AMBANG_TITIK = [0.04, 0.27, 0.5, 0.73, 0.96]` (posisi titik sepanjang jalur, 0..1). Butir: lingkaran amber bercahaya; posisinya dari `motionValue` progres 0→1 (loop 9 s linear) dan `path.getPointAtLength(progres * panjang)`. Objek di titik `i` bereaksi selama `|progres - AMBANG_TITIK[i]| < 0.04` (`memancar`, `menyala`, `centang`). Saat masuk layar: lanskap fade kiri→kanan, jalur `pathLength` 0→1 dalam 700 ms, baru butir berjalan. `useInView` menghentikan loop di luar layar.
Label titik sebagai HTML di bawah SVG, sejajar posisi titik, teks persis dari Global Constraints.

- [ ] **Step 2: Mode ponsel (< 768 px)**: bungkus SVG + label dalam strip `overflow-x-auto snap-x snap-mandatory`, tinggi ~60vw, lebar konten = lebar SVG pada tinggi itu; tiap titik punya anchor `snap-center`. Petunjuk `"geser →"` di awal strip. Hanya strip ini yang overflow horizontal.

- [ ] **Step 3: Tanpa gerak**: jalur utuh, butir diam di ujung (progres 1), semua objek dalam keadaan "sudah dilewati" (`menyala`/`centang` terakhir aktif).

- [ ] **Step 4: Verifikasi**

Run: `cd Frontend && npx eslint src/components/landing && npx vite build`
Expected: bersih, build sukses.
Render Playwright: 1280 px (lanskap utuh, label sejajar titik), 390 px (strip bisa digeser, halaman tidak geser ke samping). Klik tombol hero → judul A terlihat di bawah navbar.

---

### Task 5: B, bab-bab perjalanan

**Files:**
- Create: `Frontend/src/components/landing/useModeBab.js`, `BabPerjalanan.jsx`, `adegan/Adegan*.jsx` (5)
- Modify: `Frontend/src/pages/Landing.jsx` (hapus "Cara Kerja Sistem" lama, sisipkan B setelah A)

**Interfaces:**
- Consumes: `babAktif`, `modeBab` (Task 1); komponen Task 2.
- Produces:
  - `useModeBab(): 'sticky' | 'tumpuk'`: membaca `matchMedia('(min-width: 768px)')`, `matchMedia('(pointer: coarse)')`, `useReducedMotion()`, memanggil `modeBab`, dan berlangganan perubahan `matchMedia` (event `change`) supaya ikut berganti tanpa reload.
  - Setiap adegan: `export default function AdeganX({ aktif: boolean })`: satu `<svg viewBox="0 0 480 480" aria-hidden="true">` dengan `<Defs />`; objek `bergerak={aktif}`.
  - `BabPerjalanan()`: `<section id="cara-kerja" className="scroll-mt-24 …">`.

- [ ] **Step 1: `useModeBab`** sesuai interface.

- [ ] **Step 2: Lima adegan** sesuai spec: Tanam (petani panen, sawah menguning), Giling (karung masuk penggilingan, `SensorIot memancar`, lencana teks SVG `"Kelas mutu SNI"`), Catat (`KarungQr berlabel`, `BlokRantai menyala` di blok terakhir yang baru terkait), Distributor (truk, `centang`), Pindai (`PonselPindai centang`, layar hanya ikon dan garis).

- [ ] **Step 3: `BabPerjalanan`**: konstanta `BAB` = 5 entri `{ judul, teks, Adegan }` dengan judul dan teks dari draf spec. `h2` "Cerita satu karung beras".
  - Mode `'sticky'`: grid dua kolom; kiri `sticky top-24 h-[70vh]` berisi panggung dengan kelima adegan bertumpuk; kanan lima blok teks `min-h-[80vh]` dengan `h3`. `useScroll({ target: kolomTeks, offset: ['start center', 'end center'] })` → `babAktif(progres, 5)`. Adegan aktif opacity 1 dan `translateY 0`, lainnya opacity 0 dan `translateY 12px`, transisi 500 ms. Indikator lima titik di tepi panggung (dekoratif, `aria-hidden`).
  - Mode `'tumpuk'`: tiap bab = adegan di atas teks; adegan muncul (opacity + translateY 400 ms) saat masuk layar via `whileInView`, `viewport={{ once: true, amount: 0.4 }}`; tanpa gerak: langsung tampil.

- [ ] **Step 4: Rapikan `Landing.jsx`**: hapus blok `{/* SECTION CARA KERJA */}`; navbar "Cara Kerja" tetap `#cara-kerja`.

- [ ] **Step 5: Verifikasi**

Run: `cd Frontend && npx vitest run && npx eslint src && npx vite build`
Expected: test lulus, lint bersih, build sukses.
Render Playwright 1280 px: klik navbar "Cara Kerja" → judul B terlihat di bawah navbar dan adegan 1 aktif; scroll ke tengah teks bab 3 → adegan 3 aktif (screenshot). Lebarkan/sempitkan viewport melewati 768 px → mode berganti tanpa reload. 390 px: bab tersusun, tidak ada sticky.

---

### Task 6: Verifikasi menyeluruh dan Delivery Gate

**Files:**
- Modify: hanya untuk memperbaiki temuan.

- [ ] **Step 1: Pemeriksaan otomatis**

Run: `cd Frontend && npx vitest run && npx eslint . && npx vite build && npx @ryuxdsgn/design-intelligence scan src/pages/Landing.jsx src/components/landing`
Expected: semua lulus; tidak ada fail RYUX; setiap warn diperbaiki atau diberi alasan.

- [ ] **Step 2: Render Playwright** di 360, 390, 768, 1280 px, layar penuh (scroll seluruh halaman), screenshot per lebar. Di 360 px jalankan `document.documentElement.scrollWidth === document.documentElement.clientWidth` → harus `true`.

- [ ] **Step 3: Tanpa gerak**: `browser_emulate_media` `reducedMotion: 'reduce'` lalu reload dan cek: diorama diam, jalur A utuh dengan butir di ujung, B tersusun. Lalu aktifkan reduce *tanpa reload* dari keadaan normal: loop harus berhenti.

- [ ] **Step 4: Konsol**: `browser_console_messages` tanpa error atau warning React selama scroll atas→bawah.

- [ ] **Step 5: Laporan** ke Hans: Delivery Gate RYUX lengkap (format di skill `ryux`), counts RX-AS-10, daftar file yang berubah, dan pengingat bahwa belum ada commit.
