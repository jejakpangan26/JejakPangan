import { readFileSync } from 'node:fs';
import { bungkusTeks, DokumenPdf, lebarTeks } from '../lib/pdf.js';
import { bacaPng } from '../lib/png.js';
import { LABEL_STATUS } from './batches.js';
import { QUALITY_CLASS_LABEL } from './quality.js';

// Versi PDF dari laporan bulanan dan laporan penolakan (F-11): untuk dicetak
// atau dibagikan, bukan diolah. Karena itu kolomnya dipilih yang terbaca manusia
// (tanpa UUID batch dan tx hash); data lengkap tetap ada di CSV/JSON.

const ZONA = 'Asia/Jakarta';
// Sama dengan token warna Frontend (src/index.css).
const WARNA = {
  hijauTua: '#243E1F',
  hijauSekunder: '#4F644A',
  hijauSelesai: '#3D5D34',
  hijauMuda: '#E6E7E2',
  garis: '#D4D8D1',
  krem: '#FBFAF8',
  kremRedup: '#C9D1C5',
  putih: '#FFFFFF',
  selang: '#F6F7F3',
  amber: '#F8AD2D',
  amberTeks: '#94600A',
  merah: '#8B3123',
};

// A4 mendatar supaya tabel 11 kolom tetap muat dengan huruf 8 pt.
const LEBAR = 842;
const TINGGI = 595;
const MARGIN = 36;
const LEBAR_ISI = LEBAR - 2 * MARGIN;
const BATAS_BAWAH = TINGGI - 48;

// Logo dibaca sekali saat pertama dibutuhkan; salinan dari Frontend/src/assets/logo.png.
let logo;
const ambilLogo = () => (logo ??= bacaPng(readFileSync(new URL('../assets/logo-jejakpangan.png', import.meta.url))));
const RASIO_LOGO = 402 / 393;

const fmtAngka = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const fmtTanggal = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: ZONA });
const fmtTanggalPanjang = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA });
const fmtJam = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: ZONA });
const fmtBulan = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtTanggalKalender = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const KOSONG = '–';

// Label penyebab penolakan, sama dengan kartu "Kenapa batch ditolak" di Ringkasan.
const PENYEBAB = { quality: 'Tidak lolos uji mutu', distributor: 'Ditolak distributor', cancelled: 'Dibatalkan' };

/** 'YYYY-MM' -> 'November 2026'. */
export function labelBulan(month) {
  const [y, m] = month.split('-').map(Number);
  return fmtBulan.format(new Date(Date.UTC(y, m - 1, 1)));
}

const waktu = (v) => (v ? `${fmtTanggal.format(new Date(v))} ${fmtJam.format(new Date(v))}` : KOSONG);
const angka = (v) => (v === null || v === undefined || v === '' ? KOSONG : fmtAngka.format(Number(v)));
const teks = (v) => (v === null || v === undefined || v === '' ? KOSONG : String(v));
// Beras tanpa pemutihan memang tidak diberi kelas SNI (services/mesin.js).
const kelas = (v, r = null) => {
  if (v) return QUALITY_CLASS_LABEL[v] ?? v;
  return r?.milling_type === 'tanpa_sosoh' ? 'Tanpa kelas SNI' : KOSONG;
};

// harvest_date dikirim pg sebagai 'YYYY-MM-DD' tanpa zona waktu (db/pool.js).
function tanggalKalender(ymd) {
  if (!ymd) return KOSONG;
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  return fmtTanggalKalender.format(new Date(Date.UTC(y, m - 1, d)));
}

function statusBatch(r) {
  if (r.status === 'rejected' && PENYEBAB[r.rejection_source]) return `Ditolak: ${PENYEBAB[r.rejection_source]}`;
  return LABEL_STATUS[r.status] ?? r.status;
}

// Isi sel boleh teks biasa atau { teks, tebal, warna, titik } untuk penekanan
// (mis. nomor batch tebal, status dengan titik warna).
const bentukSel = (s) => (s !== null && typeof s === 'object' ? s : { teks: s });

function kepalaPertama(doc, { judul, periode, dibuat, keterangan }) {
  doc.kotak(0, 0, LEBAR, 84, { isi: WARNA.hijauTua });
  doc.kotak(0, 84, LEBAR, 3, { isi: WARNA.amber });
  doc.gambar(ambilLogo(), MARGIN, 21, 40, 40 * RASIO_LOGO);
  doc.teks('JejakPangan', MARGIN + 52, 41, { ukuran: 16, tebal: true, warna: WARNA.krem });
  doc.teks('Sistem ketertelusuran beras', MARGIN + 52, 56, { ukuran: 8.5, warna: WARNA.kremRedup });
  doc.teks(judul, MARGIN, 41, { ukuran: 17, tebal: true, warna: WARNA.krem, rata: 'kanan', lebar: LEBAR_ISI });
  doc.teks(`Periode ${periode}`, MARGIN, 57, { ukuran: 10, tebal: true, warna: WARNA.amber, rata: 'kanan', lebar: LEBAR_ISI });
  const meta = [`Dicetak ${fmtTanggalPanjang.format(dibuat)} pukul ${fmtJam.format(dibuat)} WIB`, keterangan].filter(Boolean).join(' · ');
  doc.teks(meta, MARGIN, 108, { ukuran: 8.5, warna: WARNA.hijauSekunder });
  return 122;
}

function kepalaLanjutan(doc, { judul, periode }) {
  doc.kotak(0, 0, LEBAR, 44, { isi: WARNA.hijauTua });
  doc.kotak(0, 44, LEBAR, 2, { isi: WARNA.amber });
  doc.gambar(ambilLogo(), MARGIN, 11, 22, 22 * RASIO_LOGO);
  doc.teks('JejakPangan', MARGIN + 30, 27, { ukuran: 11, tebal: true, warna: WARNA.krem });
  doc.teks(`${judul} · ${periode} (lanjutan)`, MARGIN, 27, { ukuran: 9, tebal: true, warna: WARNA.krem, rata: 'kanan', lebar: LEBAR_ISI });
  return 62;
}

function kartuRingkasan(doc, y, ringkasan) {
  const jarak = 10;
  const w = (LEBAR_ISI - jarak * (ringkasan.length - 1)) / ringkasan.length;
  const tinggi = ringkasan.some((k) => k.catatan) ? 62 : 50;
  ringkasan.forEach(({ label, nilai, catatan, warna = WARNA.hijauTua }, i) => {
    const x = MARGIN + i * (w + jarak);
    doc.kotakBulat(x, y, w, tinggi, 6, { isi: WARNA.putih, garis: WARNA.garis });
    doc.kotakBulat(x + 10, y + 11, 3, tinggi - 22, 1.5, { isi: warna });
    doc.teks(bungkusTeks(label, w - 32, 7.5, { barisMaks: 1 })[0], x + 20, y + 17, { ukuran: 7.5, warna: WARNA.hijauSekunder });
    doc.teks(bungkusTeks(nilai, w - 32, 17, { tebal: true, barisMaks: 1 })[0], x + 20, y + 38, {
      ukuran: 17,
      tebal: true,
      warna: WARNA.hijauTua,
    });
    if (catatan) {
      doc.teks(bungkusTeks(catatan, w - 32, 7, { barisMaks: 1 })[0], x + 20, y + 52, { ukuran: 7, warna: WARNA.hijauSekunder });
    }
  });
  return y + tinggi + 16;
}

// Bar bertumpuk "berapa batch di tiap status", dengan legenda di bawahnya.
function barSebaran(doc, y, sebaran) {
  const total = sebaran.reduce((t, s) => t + s.jumlah, 0);
  doc.teks('Sebaran status batch', MARGIN, y + 8, { ukuran: 8, tebal: true, warna: WARNA.hijauTua });
  const yBar = y + 15;
  const terisi = sebaran.filter((s) => s.jumlah > 0);
  if (!total) {
    doc.kotakBulat(MARGIN, yBar, LEBAR_ISI, 8, 4, { isi: WARNA.hijauMuda });
  } else {
    const celah = 2;
    const lebarBersih = LEBAR_ISI - celah * (terisi.length - 1);
    let x = MARGIN;
    terisi.forEach((s) => {
      const w = (lebarBersih * s.jumlah) / total;
      doc.kotakBulat(x, yBar, w, 8, Math.min(4, w / 2), { isi: s.warna });
      x += w + celah;
    });
  }
  let x = MARGIN;
  sebaran.forEach((s) => {
    const label = `${s.label} ${fmtAngka.format(s.jumlah)}${total ? ` (${Math.round((s.jumlah / total) * 100)}%)` : ''}`;
    doc.lingkaran(x + 3, yBar + 21, 3, { isi: s.warna });
    doc.teks(label, x + 10, yBar + 24, { ukuran: 7.5, warna: WARNA.hijauTua });
    x += 10 + lebarTeks(label, 7.5) + 18;
  });
  return yBar + 44;
}

/**
 * Laporan bertabel generik: kepala berlogo, kartu ringkasan, sebaran status
 * (opsional), tabel yang berlanjut ke halaman berikut (judul kolom diulang),
 * dan nomor halaman.
 */
export function tabelPdf({ judul, periode, keterangan, ringkasan = [], sebaran, kolom, baris, pesanKosong, dibuat = new Date() }) {
  const doc = new DokumenPdf({ lebar: LEBAR, tinggi: TINGGI, judul: `${judul} - ${periode}`, dibuat });
  doc.tambahHalaman();

  let y = kepalaPertama(doc, { judul, periode, dibuat, keterangan });
  if (ringkasan.length) y = kartuRingkasan(doc, y, ringkasan);
  if (sebaran) y = barSebaran(doc, y, sebaran);

  const posisiX = [];
  kolom.reduce((x, k) => {
    posisiX.push(x);
    return x + k.lebar;
  }, MARGIN);
  const PAD_X = 4;
  const PAD_Y = 6.5;
  const GESER_TITIK = 9;
  // Kolom angka (rata kanan) diberi jarak ekstra di kanan supaya tidak menempel ke kolom berikutnya.
  const JARAK_KANAN = 7;

  const gambarBaris = (sel, { ukuran, tinggiBaris, tebal, warna, isi, barisMaks }) => {
    const isiSel = sel.map((s, i) => {
      const c = bentukSel(s);
      const lebar = kolom[i].lebar - 2 * PAD_X - (c.titik ? GESER_TITIK : 0) - (kolom[i].rata === 'kanan' ? JARAK_KANAN : 0);
      return { ...c, baris: bungkusTeks(c.teks, lebar, ukuran, { tebal: c.tebal ?? tebal, barisMaks: kolom[i].barisMaks ?? barisMaks }), lebar };
    });
    const jumlahBaris = Math.max(1, ...isiSel.map((c) => c.baris.length));
    const tinggi = 2 * PAD_Y + (jumlahBaris - 1) * tinggiBaris + ukuran;
    return {
      tinggi,
      gambar(yAtas) {
        if (isi) doc.kotak(MARGIN, yAtas, LEBAR_ISI, tinggi, { isi });
        isiSel.forEach((c, i) => {
          const x = posisiX[i] + PAD_X;
          if (c.titik) doc.lingkaran(x + 3, yAtas + PAD_Y + ukuran * 0.5, 3, { isi: c.titik });
          c.baris.forEach((l, j) => {
            doc.teks(l, x + (c.titik ? GESER_TITIK : 0), yAtas + PAD_Y + ukuran * 0.8 + j * tinggiBaris, {
              ukuran,
              tebal: c.tebal ?? tebal,
              warna: c.warna ?? warna,
              rata: kolom[i].rata ?? 'kiri',
              lebar: c.lebar,
            });
          });
        });
        doc.garis(MARGIN, yAtas + tinggi, MARGIN + LEBAR_ISI, yAtas + tinggi, { warna: WARNA.garis });
      },
    };
  };

  const kepalaTabel = gambarBaris(
    kolom.map((k) => k.judul),
    { ukuran: 7.5, tinggiBaris: 9, tebal: true, warna: WARNA.krem, isi: WARNA.hijauTua, barisMaks: 2 }
  );
  kepalaTabel.gambar(y);
  y += kepalaTabel.tinggi;

  if (!baris.length) {
    doc.kotak(MARGIN, y, LEBAR_ISI, 48, { isi: WARNA.selang });
    doc.teks(pesanKosong, MARGIN, y + 28, { ukuran: 9, warna: WARNA.hijauSekunder, rata: 'tengah', lebar: LEBAR_ISI });
  }

  baris.forEach((sel, i) => {
    const b = gambarBaris(sel, {
      ukuran: 8,
      tinggiBaris: 10,
      warna: WARNA.hijauTua,
      isi: i % 2 ? WARNA.selang : null,
      barisMaks: 3,
    });
    if (y + b.tinggi > BATAS_BAWAH) {
      doc.tambahHalaman();
      y = kepalaLanjutan(doc, { judul, periode });
      kepalaTabel.gambar(y);
      y += kepalaTabel.tinggi;
    }
    b.gambar(y);
    y += b.tinggi;
  });

  // Kaki setiap halaman, ditulis setelah jumlah halaman diketahui.
  const total = doc.jumlahHalaman;
  for (let n = 1; n <= total; n += 1) {
    doc.keHalaman(n);
    const yKaki = TINGGI - 22;
    doc.garis(MARGIN, yKaki - 14, MARGIN + LEBAR_ISI, yKaki - 14, { warna: WARNA.garis });
    doc.gambar(ambilLogo(), MARGIN, yKaki - 8.5, 10, 10 * RASIO_LOGO);
    doc.teks(`JejakPangan · ${judul} · ${periode}`, MARGIN + 15, yKaki, { ukuran: 7.5, warna: WARNA.hijauSekunder });
    doc.teks(`Halaman ${n} dari ${total}`, MARGIN, yKaki, {
      ukuran: 7.5,
      warna: WARNA.hijauSekunder,
      rata: 'kanan',
      lebar: LEBAR_ISI,
    });
  }

  return doc.keBuffer();
}

const SELESAI = ['on_chain_minted', 'distributed'];
const warnaStatus = (r) => (r.status === 'rejected' ? WARNA.merah : SELESAI.includes(r.status) ? WARNA.hijauSelesai : WARNA.amber);
const persen = (n, total) => `${Math.round((n / total) * 100)}%`;

/** Laporan Bulanan Batch. `rows` = hasil query GET /reports/monthly (terbaru dulu). */
export function pdfLaporanBulanan({ month, rows, dibuat }) {
  const periode = labelBulan(month);
  const jumlah = (kolom) => rows.reduce((t, r) => t + (r[kolom] === null ? 0 : Number(r[kolom])), 0);
  const hitung = (cek) => rows.filter(cek).length;

  const tercatat = hitung((r) => SELESAI.includes(r.status));
  const ditolak = rows.filter((r) => r.status === 'rejected');
  const proses = rows.length - tercatat - ditolak.length;
  const selesaiGiling = hitung((r) => r.final_weight_kg !== null && r.final_weight_kg !== undefined);
  const rincianTolak = Object.entries(PENYEBAB)
    .map(([kode, label]) => [label, ditolak.filter((r) => r.rejection_source === kode).length])
    .filter(([, n]) => n > 0)
    .map(([label, n]) => `${n} ${label.toLowerCase()}`)
    .join(' · ');

  return tabelPdf({
    judul: 'Laporan Bulanan Batch',
    periode,
    dibuat,
    keterangan: rows.length ? 'Batch diurutkan dari yang paling baru didaftarkan' : null,
    ringkasan: [
      { label: 'Total batch', nilai: fmtAngka.format(rows.length), catatan: `didaftarkan pada ${periode}` },
      { label: 'Berat gabah masuk', nilai: `${fmtAngka.format(jumlah('weight_kg'))} kg`, catatan: 'total semua batch', warna: WARNA.hijauSekunder },
      {
        label: 'Berat beras akhir',
        nilai: `${fmtAngka.format(jumlah('final_weight_kg'))} kg`,
        catatan: `dari ${fmtAngka.format(selesaiGiling)} batch yang selesai digiling`,
        warna: WARNA.amber,
      },
      {
        label: 'Tercatat di blockchain',
        nilai: fmtAngka.format(tercatat),
        catatan: rows.length ? `${persen(tercatat, rows.length)} dari total batch` : 'belum ada batch',
        warna: WARNA.hijauSelesai,
      },
      { label: 'Ditolak', nilai: fmtAngka.format(ditolak.length), catatan: rincianTolak || 'tidak ada penolakan', warna: WARNA.merah },
    ],
    sebaran: [
      { label: 'Tercatat di blockchain', jumlah: tercatat, warna: WARNA.hijauSelesai },
      { label: 'Dalam proses', jumlah: proses, warna: WARNA.amber },
      { label: 'Ditolak', jumlah: ditolak.length, warna: WARNA.merah },
    ],
    kolom: [
      { judul: 'Batch', lebar: 36 },
      { judul: 'Desa', lebar: 90 },
      { judul: 'Varietas', lebar: 76 },
      { judul: 'Tanggal panen', lebar: 62 },
      { judul: 'Berat masuk (kg)', lebar: 62, rata: 'kanan' },
      { judul: 'Berat akhir (kg)', lebar: 62, rata: 'kanan' },
      { judul: 'Kemasan', lebar: 54, rata: 'kanan' },
      { judul: 'Kelas mutu', lebar: 72 },
      { judul: 'Status', lebar: 144 },
      { judul: 'Scan', lebar: 34, rata: 'kanan' },
      { judul: 'Didaftarkan', lebar: 78 },
    ],
    baris: rows.map((r) => [
      { teks: `#${r.token_id}`, tebal: true },
      teks(r.village_name),
      teks(r.rice_variety),
      tanggalKalender(r.harvest_date),
      angka(r.weight_kg),
      angka(r.final_weight_kg),
      angka(r.unit_count),
      kelas(r.quality_class, r),
      { teks: statusBatch(r), titik: warnaStatus(r), warna: r.status === 'rejected' ? WARNA.merah : undefined },
      angka(r.jumlah_scan),
      waktu(r.created_at),
    ]),
    pesanKosong: `Tidak ada batch yang didaftarkan pada ${periode}.`,
  });
}

/** Laporan Penolakan. `rows` = hasil query GET /reports/rejections (terbaru dulu). */
export function pdfLaporanPenolakan({ month, rows, dibuat }) {
  const periode = labelBulan(month);
  const hitung = (sumber) => fmtAngka.format(rows.filter((r) => r.rejection_source === sumber).length);

  return tabelPdf({
    judul: 'Laporan Penolakan',
    periode,
    dibuat,
    keterangan: rows.length ? 'Batch diurutkan dari penolakan paling baru' : null,
    ringkasan: [
      { label: 'Total batch ditolak', nilai: fmtAngka.format(rows.length), warna: WARNA.merah },
      { label: PENYEBAB.quality, nilai: hitung('quality'), warna: WARNA.amber },
      { label: PENYEBAB.distributor, nilai: hitung('distributor'), warna: WARNA.hijauSekunder },
      { label: PENYEBAB.cancelled, nilai: hitung('cancelled'), warna: WARNA.garis },
    ],
    kolom: [
      { judul: 'Batch', lebar: 34 },
      { judul: 'Varietas', lebar: 80 },
      { judul: 'Penyebab', lebar: 104 },
      { judul: 'Alasan', lebar: 280, barisMaks: 5 },
      { judul: 'Kelas mutu', lebar: 72 },
      { judul: 'Ditolak pada', lebar: 90 },
      { judul: 'Oleh', lebar: 110 },
    ],
    baris: rows.map((r) => [
      { teks: `#${r.token_id}`, tebal: true },
      teks(r.rice_variety),
      PENYEBAB[r.rejection_source] ?? teks(r.rejection_source),
      teks(r.rejection_reason),
      kelas(r.quality_class, r),
      waktu(r.ditolak_pada),
      teks(r.oleh),
    ]),
    pesanKosong: `Tidak ada batch yang ditolak pada ${periode}.`,
  });
}
