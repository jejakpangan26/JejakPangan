# Landing JejakPangan: cerita di balik beras (desain)

Tanggal: 2026-11-28 · Status: menunggu persetujuan Hans (pertanyaan reviewer sudah dijawab)

## Maksud

Landing page (`Frontend/src/pages/Landing.jsx`) dibaca **masyarakat umum**. Tujuannya (kata Hans):
pengunjung *langsung merasakan hangatnya website ini dan penuh cerita di balik beras dan petani*.
Teknologi (blockchain, IoT) adalah pemeran pendukung yang menjamin cerita itu benar, bukan bintangnya.

Sekarang hero berisi judul, paragraf, satu tombol, dan satu gambar padi (`hero.png`, raster 360×360).
Desain ini mengganti gambar padi dengan ilustrasi yang bercerita, lalu menambah dua bagian bercerita
di bawahnya.

## Tujuan

1. Dalam beberapa detik pertama, pengunjung melihat bahwa beras punya perjalanan: petani, padi,
   penggilingan, blockchain.
2. Rasanya hangat: ilustrasi gaya buku cerita, cahaya pagi, gerak pelan seperti angin di sawah.
3. Saat scroll, cerita mendekat: dari gambaran besar ke tiap tahap.
4. Gerak halus di semua perangkat, dan tetap terbaca utuh tanpa gerak.

## Bukan tujuan

- Mengubah palet warna, font, navbar, atau footer.
- Mengubah copy hero yang sudah ada (judul, paragraf, tombol "Pelajari Lebih Lanjut").
- Mengubah bagian "Kenapa JejakPangan Diperlukan?", "Apa yang JejakPangan Selesaikan", dan mitra
  (selain tetap ada di bawah bagian baru).
- Halaman verifikasi, login, atau dashboard.

## Anti-tujuan (gagal walau secara teknis jalan)

- Terasa dingin seperti dashboard teknologi: node abstrak, neon, garis sirkuit. (Versi node three.js
  sudah dicoba dan ditolak.)
- Scroll dibajak: halaman tidak boleh mengambil alih scroll bawaan browser atau memaksa kecepatan.
- Cerita hanya bisa dipahami lewat animasi: tanpa gerak, isinya harus tetap utuh.
- Klaim produk yang tidak benar (lihat "Fakta produk" di bawah).

## Batasan

- Stack: React 19 + Vite + Tailwind v4 (token di `src/index.css`, blok `@theme`). Tanpa SSR.
- Palet: `jp-primary` #243E1F, `jp-action` #F8AD2D, `jp-bg` #FBFAF8, `jp-hijau-sekunder` #4F644A,
  `jp-hijau-muda` #E6E7E2, `jp-hijau-garis` #D4D8D1, `jp-amber-muda` #FAE7C5, `jp-merah-tanah` #8B3123.
  Token lama (`jp-bg/primary/action`) dan token palet (`jp-krem/hijau-tua/amber`) sengaja dobel; jangan
  digabung.
- Font: `Stack Sans Headline` (Google Fonts, 300/400/700) untuk judul; sans bawaan untuk teks.
- Ilustrasi digambar sendiri sebagai SVG (keputusan Hans). Tidak ada aset raster baru.
- Belum ada test runner di Frontend.

## Pendekatan yang dipertimbangkan

**Sumber aset**
1. Ilustrasi lukisan dari tim, dirangkai dan digerakkan: paling hangat, tapi menunggu aset.
2. **SVG digambar ulang, gaya ilustrasi detail (dipilih Hans).** Bisa langsung dikerjakan dan tiap
   bagian bisa digerakkan. Batasnya: ilustrasi, bukan realistis. Petani digambar sederhana.
3. 3D low-poly three.js: paling "wah", tapi cenderung dingin dan figur manusia sulit bagus.

Saat Hans minta "lebih realistis", ditawarkan foto pilot asli, SVG detail, atau foto stok. Hans tetap
memilih **SVG ilustrasi detail**.

**Struktur**: tiga sketsa ditunjukkan (A panorama, B bab-bab saat scroll, C diorama). Hans memilih
**urutan C → A → B**.

**Penggerak animasi**
1. **Motion (library React) (dipilih Hans).** Gerak berbasis scroll dan gerak berulang didukung
   langsung, menghormati "kurangi gerakan", cocok dengan gaya React.
2. GSAP ScrollTrigger: kuat, tapi imperatif dan kurang menyatu dengan React.
3. CSS murni: paling ringan, tapi bab berbasis scroll sulit dibuat halus.
three.js dicoret: ilustrasi SVG datar tidak butuh WebGL (~130 KB).

## Fakta produk (sumber: `Backend/README.md`, "Alur PRD v1.2")

Isi cerita hanya boleh memakai fakta ini:

1. Petani **tidak punya akun**. Data petani didaftarkan Admin Pabrik.
2. Batch gabah digiling di pabrik. **Gateway IoT** di mesin giling merekam reading selama penggilingan.
3. Hasilnya dinilai dari **7 parameter mutu** menjadi kelas **SNI 6128:2020** (Premium, Medium I,
   Medium II). Yang di bawah standar ditolak dan tidak dicatat ke blockchain.
4. Batch yang lolos **dicatat ke blockchain** (token ERC-1155 di Polygon), lalu **QR** bisa dibuat.
5. **Distributor** menerima atau menolak, dan serah terima itu tercatat.
6. **Siapa pun** bisa memindai QR. Halaman verifikasi publik menghitung ulang hash-nya.

Fakta yang sudah tampil di halaman: pilot di Gresik, Sidoarjo, dan Madura; beras dari Jawa Timur.

## Desain

### Urutan halaman

```
Navbar (tetap)
C  Hero: judul + tombol (tetap) │ diorama bulat (baru)
A  Panorama perjalanan (baru, id="perjalanan")
B  Bab-bab perjalanan (baru, menggantikan "Cara Kerja Sistem", membawa id="cara-kerja")
Kenapa JejakPangan Diperlukan? (tetap)
Apa yang JejakPangan Selesaikan (tetap)
Mitra (tetap) · Footer (tetap)
```

Tautan:
- Tombol hero "Pelajari Lebih Lanjut" pindah dari `#tentang` ke **`#perjalanan`** (bagian A). Kalau
  tetap ke `#tentang`, tombol satu-satunya di hero melompati seluruh cerita. Copy tombol tidak
  berubah. *(Keputusan Claude, dari pertanyaan reviewer.)*
- Navbar: "Tentang" tetap ke `#tentang`; "Cara Kerja" ke `#cara-kerja` (sekarang bagian B).

A dan B punya peran berbeda: A adalah **gambaran besar** (seluruh perjalanan dalam satu pandangan),
B adalah **versi dekat** (tiap tahap satu per satu). Polanya dari jauh lalu mendekat, jadi tidak
terasa mengulang.

### Gaya ilustrasi (ditulis sebelum menggambar)

Ilustrasi buku cerita yang detail:
- Bentuk organik berbasis bidang, **tanpa outline hitam**. Tiap objek memakai gradasi 2–3 nada.
- **Cahaya pagi hangat dari kiri atas.** Langit gradasi krem → amber muda, bukan biru.
- Bayangan lembut (elips buram) di bawah objek; satu sumber cahaya untuk semua adegan.
- Tekstur halus: pola titik tipis atau filter noise SVG ringan pada tanah dan dinding.
- Manusia proporsional sederhana: siluet dengan caping, tanpa detail wajah.
- Warna dari palet, ditambah **dua nada khusus ilustrasi (disetujui Hans, 2026-11-28):** sawo matang
  `#A8693F` untuk kulit dan cokelat tanah `#6B4A2E` untuk tanah dan kayu. Keduanya didefinisikan
  sebagai konstanta di dalam folder `ilustrasi/` saja, **bukan** token `@theme`, dan tidak pernah
  dipakai di UI (teks, tombol, latar bagian).
- Satu set: semua adegan memakai skala, cahaya, dan nada yang sama, supaya tokoh yang muncul di
  C, A, dan B terlihat sebagai tokoh yang sama.

Tokoh dan objek yang dipakai ulang (komponen SVG terpisah supaya konsisten):
petani bercaping, rumpun padi (hijau dan menguning), karung gabah/beras, bangunan penggilingan
dengan roda, perangkat sensor IoT kecil, blok blockchain (kotak bersegel amber dengan ikon butir),
label QR, truk distributor, tangan memegang ponsel.

Makna yang harus terbaca per objek:
- Blok blockchain: **segel yang mengunci catatan**, bukan kubus neon. Kotak hangat berbingkai amber,
  saling terkait seperti mata rantai.
- Sensor IoT: alat kecil di mesin giling dengan gelombang sinyal halus, tanda "diukur, bukan ditebak".

### C. Hero: diorama bulat

Kiri tetap: judul, paragraf, tombol yang sudah ada. Kanan: diorama bulat (menggantikan `hero.png`,
ukuran slot sama: `max-w-md lg:max-w-xl`, rasio 1:1).

Isi diorama: bukit dan petak sawah, petani memanen di depan, penggilingan kecil di tengah belakang,
dua-tiga blok blockchain melayang kecil di langit kanan, matahari pagi.

Gerak:
- Masuk (sekali saat halaman dibuka): diorama membesar dari 0,92 dan muncul (600 ms, ease-out),
  lalu isinya muncul bertahap dari belakang ke depan (jeda 80 ms per lapis).
- Berulang (pelan, terus): padi bergoyang (rotasi kecil dari pangkal, 3–4 s, fase berbeda tiap
  rumpun), roda penggilingan berputar, awan bergeser, blok berdenyut halus, petani menunduk-naik
  pelan.
- Parallax kecil mengikuti kursor (desktop saja): lapisan depan bergeser lebih jauh dari lapisan
  belakang, maksimal sekitar 8 px.

### A. Panorama perjalanan

Judul bagian (draf copy, boleh disempurnakan): **"Dari sawah sampai ke piringmu"**, dengan satu kalimat
pengantar.

Satu lanskap lebar, dibaca kiri ke kanan: petani di sawah → penggilingan dengan sensor IoT →
blok-blok blockchain dan karung berlabel QR → truk distributor → tangan memindai QR. Jalur putus-putus
amber menghubungkan semuanya. **Sebutir beras** (titik amber bercahaya) berjalan di jalur itu dari kiri
ke kanan, berulang. Saat melewati tiap titik, objek di sana bereaksi sebentar (sensor memancar, blok
menyala, layar ponsel berkedip centang).

Tiap titik punya label pendek di bawahnya (teks HTML sungguhan, bukan di dalam SVG):
"Petani", "Penggilingan & uji mutu", "Tercatat di blockchain", "Distributor", "Kamu".

Gerak:
- Saat bagian masuk layar: lanskap muncul dari kiri ke kanan, jalur tergambar (stroke), lalu butir
  mulai berjalan.
- Butir berjalan berulang selama bagian terlihat; berhenti saat di luar layar.

### B. Bab-bab perjalanan

Judul bagian (draf): **"Cerita satu karung beras"**.

Desktop: dua kolom. Kiri: panggung ilustrasi yang **menempel** (sticky) selama bagian ini di-scroll.
Kanan: lima bab teks yang di-scroll biasa. Saat satu bab sampai di tengah layar, panggung berganti ke
adegan bab itu (crossfade + gerak kecil, tersambung ke progres scroll). Indikator lima titik di tepi
panggung menunjukkan bab aktif.

Lima bab (judul + 1–2 kalimat, isi dari fakta produk; copy final menyusul):
1. **Ditanam dan dipanen petani.** Petani merawat padi sampai panen. Datanya didaftarkan pabrik
   penggilingan mitra.
2. **Digiling dan diuji mutunya.** Sensor di mesin giling merekam selama proses, lalu beras dinilai
   dari tujuh parameter mutu menjadi kelas SNI.
3. **Dicatat di blockchain.** Beras yang lolos uji dicatat ke blockchain, sehingga catatannya tidak
   bisa diubah diam-diam, lalu diberi QR.
4. **Diterima distributor.** Setiap serah terima ikut tercatat.
5. **Sampai di tanganmu.** Pindai QR di kemasan untuk melihat seluruh perjalanannya.

Adegan per bab: (1) petani memanen di sawah menguning; (2) gabah masuk penggilingan, sensor
memancar, label kelas mutu muncul; (3) karung mendapat label QR, satu blok menyala dan terkait ke
rantai; (4) truk berangkat, centang serah terima; (5) tangan memindai QR, layar menampilkan rute
singkat.

Ponsel di bab 5 boleh menampilkan bentuk halaman verifikasi, tapi **tanpa angka atau nama yang
seolah data asli**. Cukup ikon dan garis.

Label mutu di bab 2 adalah **lencana umum bertuliskan "Kelas mutu SNI"**, bukan nama kelas tertentu
seperti "Premium". Nama kelas pada batch karangan bisa terbaca sebagai klaim tentang batch sungguhan.
*(Keputusan Claude, dari pertanyaan reviewer.)*

### Gerak: aturan umum

- Library: `motion` (Motion untuk React). `useScroll` + `useTransform` untuk B dan progres A;
  `useInView` untuk memulai/menghentikan loop; `useReducedMotion` untuk mode tanpa gerak.
- Hanya animasikan `transform` dan `opacity`. Gerak SVG lewat `transform` grup, bukan mengubah atribut
  path tiap frame (kecuali `pathLength` untuk jalur yang tergambar).
- Satu kepribadian gerak: pelan dan lentur. Masuk 400–700 ms ease-out; loop 3–8 s ease-in-out.
- Loop berhenti saat bagiannya di luar layar.
- Tidak ada pustaka smooth-scroll; scroll bawaan browser tidak diubah.

### Tanpa gerak (prefers-reduced-motion)

- C: diorama tampil diam dalam keadaan akhir; tidak ada parallax.
- A: jalur tampil utuh, butir diam di ujung, semua objek dalam keadaan "sudah dilewati". Di ponsel,
  strip geser tetap bisa digeser (itu kendali pengunjung, bukan animasi).
- B: tidak sticky. Lima bab tersusun ke bawah, masing-masing dengan adegannya sendiri, diam.

### Ukuran layar

- **< 768 px (ponsel)**
  - C: diorama di bawah teks (seperti tumpukan sekarang), lebar penuh dengan batas
    `max-w-sm`.
  - A: lanskap tidak diperkecil sampai tak terbaca. Ditampilkan sebagai **strip horizontal yang bisa
    digeser jari** (scroll horizontal bawaan + `scroll-snap` per titik), tinggi sekitar 60vw, dengan
    label di bawah tiap titik. Pengunjung yang menggeser, bukan timer, jadi cerita terbaca tanpa gerak.
    Butir tetap berjalan di jalurnya bila gerak diizinkan. Petunjuk geser kecil ("geser →") di awal
    strip. Lanskap digambar sebagai satu SVG lebar, tanpa perlu dipotong ulang.
    *(Keputusan Claude, dari pertanyaan reviewer.)*
  - B: tidak sticky. Bab tersusun ke bawah, adegan tiap bab muncul saat masuk layar.
- **Perangkat sentuh (`pointer: coarse`), berapa pun lebarnya**: B tidak sticky, sama seperti ponsel.
  Address bar di tablet juga membuat sticky + scroll-scrub tersendat. Sticky hanya untuk
  `pointer: fine` dan lebar ≥ 768 px. *(Keputusan Claude.)*
- **768–1023 px dengan mouse**: C dua kolom; A lanskap utuh; B sticky dengan panggung lebih kecil.
- **≥ 1024 px**: seperti di atas, lebar maksimal `max-w-7xl` mengikuti hero.

### Aksesibilitas

- Semua SVG dekoratif `aria-hidden`; ceritanya ada di teks HTML (judul bab `h3`, label titik).
- Urutan heading: `h1` hero, `h2` judul A dan B, `h3` judul bab.
- Kontras teks mengikuti token yang ada (teks gelap di atas krem).
- Fokus keyboard tidak terpengaruh animasi; tidak ada elemen interaktif baru selain yang sudah ada.

### Performa

- SVG sebagai komponen React inline, digambar sekali.
- Filter noise/blur SVG dipakai hemat (sekali per adegan, ukuran kecil). Filter mahal saat dianimasikan.
- Target: animasi stabil 60 fps di laptop biasa. Tidak ada jank saat scroll di B.

### Letak kode (usulan)

```
src/components/landing/
  ilustrasi/        komponen SVG yang dipakai ulang (Petani, RumpunPadi, Penggilingan,
                    SensorIot, BlokRantai, KarungQr, TrukDistributor, PonselPindai, Langit, Sawah)
  HeroDiorama.jsx   bagian C (kolom kanan)
  PanoramaPerjalanan.jsx  bagian A
  BabPerjalanan.jsx       bagian B
src/pages/Landing.jsx     menyusun ulang urutan; hapus "Cara Kerja Sistem" lama dan import hero.png
```

`hero.png` tidak lagi dipakai di landing. File-nya dibiarkan (tidak dihapus) sampai Hans memutuskan.

## Yang diserahkan ke builder

- Bentuk detail tiap ilustrasi, dalam batas gaya di atas.
- Copy final judul bagian, pengantar, dan teks bab, mengikuti fakta produk dan nada hangat.
- Timing dan easing persis, dalam rentang di atas.
- Cara membagi adegan B (komponen per adegan atau satu panggung dengan state).

## Pertanyaan terbuka (di luar lingkup, dicatat)

- Logo mitra (`partner-1..4.png`) berukuran 67 byte (kosong), tapi tetap tampil berjalan. Perlu logo
  asli atau bagian ini disembunyikan sementara.
- Angka "20 Juta+" dan "74,9%" di "Kenapa JejakPangan Diperlukan?" menyebut BPOM. Sumbernya belum
  ditautkan di halaman.
