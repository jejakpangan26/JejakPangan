import { deflateSync } from 'node:zlib';

// Penulis PDF minimal untuk laporan tabel, tanpa dependensi.
// Mendukung teks, kotak (juga bersudut bulat), garis, lingkaran, dan gambar PNG.
//
// Sengaja tidak memakai pdfkit/jsPDF: yang dibutuhkan cuma teks, kotak, dan
// garis, sedangkan pdfkit menarik fontkit dan belasan paket lain ke
// node_modules dan lock file (lihat riwayat npm audit/overrides monorepo ini).
//
// Batasannya: hanya font standar Helvetica dan Helvetica-Bold yang sudah ada
// di setiap pembaca PDF, dengan encoding WinAnsi (Latin-1 plus tanda baca
// seperti … – —). Itu cukup untuk teks berbahasa Indonesia; huruf di luar
// itu diganti huruf dasarnya (ā -> a) atau "?".
//
// Koordinat memakai titik (1/72 inci) dengan asal di KIRI ATAS halaman, seperti
// layout di layar; konversi ke sistem PDF (asal kiri bawah) dilakukan di sini.

// Lebar glyph Helvetica (AFM Adobe) untuk karakter 32..126, satuan 1/1000 em.
const LEBAR_REGULER = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const LEBAR_TEBAL = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
export const _lebarGlyph = { reguler: LEBAR_REGULER, tebal: LEBAR_TEBAL };

// Di luar ASCII lebarnya diperkirakan; sedikit kelebaran lebih aman daripada
// teks yang menabrak kolom sebelah.
const LEBAR_LAIN = new Map([[0x85, 1000], [0x97, 1000], [0x96, 556], [0x95, 350], [0xb7, 278], [0xa0, 278]]);

// Karakter Unicode yang punya tempat di blok 0x80-0x9F WinAnsi.
const CP1252 = new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84], [0x2026, 0x85], [0x2020, 0x86],
  [0x2021, 0x87], [0x02c6, 0x88], [0x2030, 0x89], [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c],
  [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92], [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95],
  [0x2013, 0x96], [0x2014, 0x97], [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b],
  [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f],
]);

function kodeHuruf(ch) {
  const cp = ch.codePointAt(0);
  if (cp >= 0x20 && cp < 0x7f) return cp;
  if (cp >= 0xa0 && cp <= 0xff) return cp;
  if (CP1252.has(cp)) return CP1252.get(cp);
  // ā, ṭ, dll.: pakai huruf dasarnya kalau ada.
  const dasar = ch.normalize('NFD').codePointAt(0);
  if (dasar >= 0x20 && dasar < 0x7f) return dasar;
  return 0x3f; // '?'
}

const SPASI = /\s/u;
const KONTROL = /\p{Cc}/u;

/** Teks -> daftar kode WinAnsi. Spasi jenis apa pun jadi spasi biasa, karakter kontrol dibuang. */
export function keWinAnsi(teks) {
  const kode = [];
  for (const ch of String(teks ?? '').normalize('NFC')) {
    if (SPASI.test(ch)) kode.push(0x20);
    else if (KONTROL.test(ch)) continue;
    else kode.push(kodeHuruf(ch));
  }
  return kode;
}

function lebarKode(kode, tebal) {
  if (kode >= 32 && kode <= 126) return (tebal ? LEBAR_TEBAL : LEBAR_REGULER)[kode - 32];
  return LEBAR_LAIN.get(kode) ?? 600;
}

/** Lebar teks dalam titik pada ukuran font tertentu. */
export function lebarTeks(teks, ukuran, tebal = false) {
  return (keWinAnsi(teks).reduce((total, k) => total + lebarKode(k, tebal), 0) * ukuran) / 1000;
}

/**
 * Memecah teks menjadi baris-baris yang muat dalam `lebarMaks`. Kata yang lebih
 * panjang dari satu baris dipotong per huruf. Bila melebihi `barisMaks`, baris
 * terakhir diakhiri "…".
 */
export function bungkusTeks(teks, lebarMaks, ukuran, { tebal = false, barisMaks = Infinity } = {}) {
  const ukur = (s) => lebarTeks(s, ukuran, tebal);
  const kata = String(teks ?? '').split(/\s+/u).filter(Boolean);
  const baris = [];
  let kini = '';

  for (const k of kata) {
    const calon = kini ? `${kini} ${k}` : k;
    if (ukur(calon) <= lebarMaks) {
      kini = calon;
      continue;
    }
    if (kini) baris.push(kini);
    let sisa = Array.from(k);
    while (sisa.length > 1 && ukur(sisa.join('')) > lebarMaks) {
      let n = sisa.length - 1;
      while (n > 1 && ukur(sisa.slice(0, n).join('')) > lebarMaks) n -= 1;
      baris.push(sisa.slice(0, n).join(''));
      sisa = sisa.slice(n);
    }
    kini = sisa.join('');
  }
  if (kini) baris.push(kini);

  if (baris.length <= barisMaks) return baris;
  const hasil = baris.slice(0, barisMaks);
  let akhir = Array.from(hasil[barisMaks - 1]);
  while (akhir.length && ukur(`${akhir.join('')}…`) > lebarMaks) akhir.pop();
  hasil[barisMaks - 1] = `${akhir.join('').trimEnd()}…`;
  return hasil;
}

const angka = (v) => String(Number(Number(v).toFixed(2)));

function rgb(hex) {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => angka(Number.parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
}

// String literal PDF yang seluruhnya ASCII: byte di luar ASCII ditulis sebagai
// escape oktal, supaya isi stream aman diperlakukan sebagai teks.
function literal(kode) {
  let s = '';
  for (const k of kode) {
    if (k === 0x28 || k === 0x29 || k === 0x5c) s += `\\${String.fromCharCode(k)}`;
    else if (k >= 0x20 && k < 0x7f) s += String.fromCharCode(k);
    else s += `\\${k.toString(8).padStart(3, '0')}`;
  }
  return `(${s})`;
}

// Teks metadata (judul dokumen) sebagai UTF-16BE agar huruf apa pun tampil
// benar di panel properti pembaca PDF.
function teksUtf16(teks) {
  let hex = 'FEFF';
  for (let i = 0; i < teks.length; i += 1) hex += teks.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${hex}>`;
}

function tanggalPdf(waktu) {
  // Selalu dalam WIB, sama dengan zona waktu di isi laporan.
  const wib = new Date(waktu.getTime() + 7 * 3600_000).toISOString();
  return `(D:${wib.slice(0, 19).replace(/[-T:]/g, '')}+07'00')`;
}

export class DokumenPdf {
  constructor({ lebar = 595, tinggi = 842, judul = '', dibuat = new Date() } = {}) {
    this.lebar = lebar;
    this.tinggi = tinggi;
    this.judul = judul;
    this.dibuat = dibuat;
    this.halaman = [];
    this.aktif = null;
    this.gambarDipakai = new Map(); // objek gambar dari bacaPng -> nama /ImN
  }

  get jumlahHalaman() {
    return this.halaman.length;
  }

  tambahHalaman() {
    this.aktif = [];
    this.halaman.push(this.aktif);
    return this.halaman.length;
  }

  /** Pindah ke halaman ke-n (mulai 1), mis. untuk menulis footer "Halaman x dari y". */
  keHalaman(n) {
    this.aktif = this.halaman[n - 1];
  }

  /** `y` adalah garis dasar (baseline) teks, diukur dari atas halaman. */
  teks(isi, x, y, { ukuran = 9, tebal = false, warna = '#000000', rata = 'kiri', lebar = 0 } = {}) {
    const kode = keWinAnsi(isi);
    if (!kode.length) return;
    let tx = x;
    if (rata !== 'kiri') {
      const w = (kode.reduce((t, k) => t + lebarKode(k, tebal), 0) * ukuran) / 1000;
      tx = rata === 'kanan' ? x + lebar - w : x + (lebar - w) / 2;
    }
    this.aktif.push(
      `BT /${tebal ? 'F2' : 'F1'} ${angka(ukuran)} Tf ${rgb(warna)} rg ${angka(tx)} ${angka(this.tinggi - y)} Td ${literal(kode)} Tj ET`
    );
  }

  /** Persegi panjang dengan sudut kiri atas di (x, y). */
  kotak(x, y, w, h, { isi, garis, tebalGaris = 0.5 } = {}) {
    if (!isi && !garis) return;
    const ops = ['q'];
    if (isi) ops.push(`${rgb(isi)} rg`);
    if (garis) ops.push(`${rgb(garis)} RG ${angka(tebalGaris)} w`);
    ops.push(`${angka(x)} ${angka(this.tinggi - y - h)} ${angka(w)} ${angka(h)} re`);
    ops.push(isi && garis ? 'B' : isi ? 'f' : 'S', 'Q');
    this.aktif.push(ops.join(' '));
  }

  /** Persegi panjang bersudut bulat (jari-jari r), sudut kiri atas di (x, y). */
  kotakBulat(x, y, w, h, r, { isi, garis, tebalGaris = 0.5 } = {}) {
    if (!isi && !garis) return;
    const k = 0.5523 * r; // kurva Bezier yang mendekati seperempat lingkaran
    const kiri = x;
    const kanan = x + w;
    const atas = this.tinggi - y;
    const bawah = this.tinggi - y - h;
    const t = (...v) => v.map(angka).join(' ');
    const ops = ['q'];
    if (isi) ops.push(`${rgb(isi)} rg`);
    if (garis) ops.push(`${rgb(garis)} RG ${angka(tebalGaris)} w`);
    ops.push(
      `${t(kiri + r, bawah)} m`,
      `${t(kanan - r, bawah)} l`,
      `${t(kanan - r + k, bawah, kanan, bawah + r - k, kanan, bawah + r)} c`,
      `${t(kanan, atas - r)} l`,
      `${t(kanan, atas - r + k, kanan - r + k, atas, kanan - r, atas)} c`,
      `${t(kiri + r, atas)} l`,
      `${t(kiri + r - k, atas, kiri, atas - r + k, kiri, atas - r)} c`,
      `${t(kiri, bawah + r)} l`,
      `${t(kiri, bawah + r - k, kiri + r - k, bawah, kiri + r, bawah)} c`,
      'h',
      isi && garis ? 'B' : isi ? 'f' : 'S',
      'Q'
    );
    this.aktif.push(ops.join(' '));
  }

  /** Lingkaran penuh berpusat di (cx, cy). */
  lingkaran(cx, cy, r, { isi }) {
    this.kotakBulat(cx - r, cy - r, 2 * r, 2 * r, r, { isi });
  }

  /** Gambar hasil bacaPng (lib/png.js) di kotak (x, y, w, h); dipakai ulang antarhalaman. */
  gambar(png, x, y, w, h) {
    if (!this.gambarDipakai.has(png)) this.gambarDipakai.set(png, `Im${this.gambarDipakai.size + 1}`);
    const nama = this.gambarDipakai.get(png);
    this.aktif.push(`q ${angka(w)} 0 0 ${angka(h)} ${angka(x)} ${angka(this.tinggi - y - h)} cm /${nama} Do Q`);
  }

  garis(x1, y1, x2, y2, { warna = '#000000', tebal = 0.5 } = {}) {
    this.aktif.push(
      `q ${rgb(warna)} RG ${angka(tebal)} w ${angka(x1)} ${angka(this.tinggi - y1)} m ${angka(x2)} ${angka(this.tinggi - y2)} l S Q`
    );
  }

  keBuffer() {
    if (!this.halaman.length) this.tambahHalaman();
    const objek = [];
    const tambah = (isi) => objek.push(isi);

    const katalog = tambah(null);
    const induk = tambah(null);
    const f1 = tambah('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = tambah('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

    const aliranGambar = (kamus, data) => {
      const isi = deflateSync(data);
      return tambah(
        Buffer.concat([
          Buffer.from(`<< ${kamus} /BitsPerComponent 8 /Filter /FlateDecode /Length ${isi.length} >>\nstream\n`, 'latin1'),
          isi,
          Buffer.from('\nendstream', 'latin1'),
        ])
      );
    };
    const xobjek = [...this.gambarDipakai].map(([png, nama]) => {
      const ukuran = `/Type /XObject /Subtype /Image /Width ${png.lebar} /Height ${png.tinggi}`;
      const masker = png.alfa ? aliranGambar(`${ukuran} /ColorSpace /DeviceGray`, png.alfa) : null;
      const n = aliranGambar(`${ukuran} /ColorSpace /DeviceRGB${masker ? ` /SMask ${masker} 0 R` : ''}`, png.rgb);
      return `/${nama} ${n} 0 R`;
    });
    const sumberXobjek = xobjek.length ? ` /XObject << ${xobjek.join(' ')} >>` : '';

    const anak = this.halaman.map((ops) => {
      const isi = deflateSync(Buffer.from(ops.join('\n'), 'latin1'));
      const aliran = tambah(
        Buffer.concat([
          Buffer.from(`<< /Length ${isi.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
          isi,
          Buffer.from('\nendstream', 'latin1'),
        ])
      );
      return tambah(
        `<< /Type /Page /Parent ${induk} 0 R /MediaBox [0 0 ${this.lebar} ${this.tinggi}] ` +
          `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${sumberXobjek} >> /Contents ${aliran} 0 R >>`
      );
    });

    objek[katalog - 1] = `<< /Type /Catalog /Pages ${induk} 0 R >>`;
    objek[induk - 1] = `<< /Type /Pages /Kids [${anak.map((n) => `${n} 0 R`).join(' ')}] /Count ${anak.length} >>`;
    const info = tambah(
      `<< /Title ${teksUtf16(this.judul)} /Producer (JejakPangan) /CreationDate ${tanggalPdf(this.dibuat)} >>`
    );

    // Baris kedua berisi byte > 127 supaya alat transfer memperlakukan berkas sebagai biner.
    const bagian = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    let posisi = bagian[0].length;
    const offset = objek.map((isi, i) => {
      const buf = Buffer.concat([
        Buffer.from(`${i + 1} 0 obj\n`, 'latin1'),
        Buffer.isBuffer(isi) ? isi : Buffer.from(isi, 'latin1'),
        Buffer.from('\nendobj\n', 'latin1'),
      ]);
      bagian.push(buf);
      const awal = posisi;
      posisi += buf.length;
      return awal;
    });

    // Tiap entri xref tepat 20 byte: 10 digit, spasi, 5 digit, spasi, f/n, spasi, LF.
    const xref =
      `xref\n0 ${objek.length + 1}\n0000000000 65535 f \n` +
      offset.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('') +
      `trailer\n<< /Size ${objek.length + 1} /Root ${katalog} 0 R /Info ${info} 0 R >>\n` +
      `startxref\n${posisi}\n%%EOF\n`;
    bagian.push(Buffer.from(xref, 'latin1'));
    return Buffer.concat(bagian);
  }
}
