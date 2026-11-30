import { bungkusTeks, DokumenPdf } from '../lib/pdf.js';
import { LABEL_STATUS } from './batches.js';
import { QUALITY_CLASS_LABEL } from './quality.js';

// Versi PDF dari laporan bulanan dan laporan penolakan (F-11): untuk dicetak
// atau dibagikan, bukan diolah. Karena itu kolomnya dipilih yang terbaca manusia
// (tanpa UUID batch dan tx hash); data lengkap tetap ada di CSV/JSON.

const ZONA = 'Asia/Jakarta';
const WARNA = {
  hijauTua: '#243E1F',
  hijauSekunder: '#4F644A',
  garis: '#D4D8D1',
  krem: '#FBFAF8',
  selang: '#F3F4F0',
  amber: '#F8AD2D',
};

// A4 mendatar supaya tabel 11 kolom tetap muat dengan huruf 8 pt.
const LEBAR = 842;
const TINGGI = 595;
const MARGIN = 36;
const LEBAR_ISI = LEBAR - 2 * MARGIN;
const BATAS_BAWAH = TINGGI - 44;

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
const kelas = (v) => (v ? QUALITY_CLASS_LABEL[v] ?? v : KOSONG);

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

/**
 * Laporan bertabel generik: kepala dokumen, kotak ringkasan, tabel yang
 * berlanjut ke halaman berikut (judul kolom diulang), dan nomor halaman.
 */
export function tabelPdf({ judul, periode, ringkasan = [], kolom, baris, pesanKosong, dibuat = new Date() }) {
  const doc = new DokumenPdf({ lebar: LEBAR, tinggi: TINGGI, judul: `${judul} - ${periode}`, dibuat });
  doc.tambahHalaman();

  // Kepala halaman pertama.
  doc.kotak(MARGIN, MARGIN, 28, 3, { isi: WARNA.amber });
  doc.teks('JejakPangan', MARGIN, MARGIN + 16, { ukuran: 9, tebal: true, warna: WARNA.hijauSekunder });
  doc.teks(judul, MARGIN, MARGIN + 38, { ukuran: 18, tebal: true, warna: WARNA.hijauTua });
  doc.teks(
    `Periode ${periode} · Dicetak ${fmtTanggalPanjang.format(dibuat)} pukul ${fmtJam.format(dibuat)} WIB`,
    MARGIN,
    MARGIN + 54,
    { ukuran: 9, warna: WARNA.hijauSekunder }
  );

  let y = MARGIN + 68;
  if (ringkasan.length) {
    const jarak = 8;
    const w = (LEBAR_ISI - jarak * (ringkasan.length - 1)) / ringkasan.length;
    ringkasan.forEach(([label, nilai], i) => {
      const x = MARGIN + i * (w + jarak);
      doc.kotak(x, y, w, 40, { isi: WARNA.krem, garis: WARNA.garis });
      doc.teks(bungkusTeks(label, w - 20, 7.5, { barisMaks: 1 })[0], x + 10, y + 14, { ukuran: 7.5, warna: WARNA.hijauSekunder });
      doc.teks(bungkusTeks(nilai, w - 20, 13, { tebal: true, barisMaks: 1 })[0], x + 10, y + 31, {
        ukuran: 13,
        tebal: true,
        warna: WARNA.hijauTua,
      });
    });
    y += 40 + 16;
  }

  const posisiX = [];
  kolom.reduce((x, k) => {
    posisiX.push(x);
    return x + k.lebar;
  }, MARGIN);
  const PAD_X = 4;
  const PAD_Y = 5;

  const gambarBaris = (sel, { ukuran, tinggiBaris, tebal, warna, isi, barisMaks }) => {
    const isiSel = sel.map((s, i) => bungkusTeks(s, kolom[i].lebar - 2 * PAD_X, ukuran, { tebal, barisMaks: kolom[i].barisMaks ?? barisMaks }));
    const jumlahBaris = Math.max(1, ...isiSel.map((l) => l.length));
    const tinggi = 2 * PAD_Y + (jumlahBaris - 1) * tinggiBaris + ukuran;
    return {
      tinggi,
      gambar(yAtas) {
        if (isi) doc.kotak(MARGIN, yAtas, LEBAR_ISI, tinggi, { isi });
        isiSel.forEach((lines, i) => {
          lines.forEach((l, j) => {
            doc.teks(l, posisiX[i] + PAD_X, yAtas + PAD_Y + ukuran * 0.8 + j * tinggiBaris, {
              ukuran,
              tebal,
              warna,
              rata: kolom[i].rata ?? 'kiri',
              lebar: kolom[i].lebar - 2 * PAD_X,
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
    doc.teks(pesanKosong, MARGIN, y + 22, { ukuran: 9, warna: WARNA.hijauSekunder, rata: 'tengah', lebar: LEBAR_ISI });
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
      doc.teks(`${judul} · ${periode} (lanjutan)`, MARGIN, MARGIN + 12, { ukuran: 9, tebal: true, warna: WARNA.hijauTua });
      y = MARGIN + 24;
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
    doc.garis(MARGIN, yKaki - 12, MARGIN + LEBAR_ISI, yKaki - 12, { warna: WARNA.garis });
    doc.teks(`JejakPangan · ${judul} · ${periode}`, MARGIN, yKaki, { ukuran: 7.5, warna: WARNA.hijauSekunder });
    doc.teks(`Halaman ${n} dari ${total}`, MARGIN, yKaki, {
      ukuran: 7.5,
      warna: WARNA.hijauSekunder,
      rata: 'kanan',
      lebar: LEBAR_ISI,
    });
  }

  return doc.keBuffer();
}

/** Laporan Bulanan Batch. `rows` = hasil query GET /reports/monthly. */
export function pdfLaporanBulanan({ month, rows, dibuat }) {
  const periode = labelBulan(month);
  const jumlah = (kolom) => rows.reduce((t, r) => t + (r[kolom] === null ? 0 : Number(r[kolom])), 0);
  const hitung = (cek) => rows.filter(cek).length;

  return tabelPdf({
    judul: 'Laporan Bulanan Batch',
    periode,
    dibuat,
    ringkasan: [
      ['Total batch', fmtAngka.format(rows.length)],
      ['Berat gabah masuk', `${fmtAngka.format(jumlah('weight_kg'))} kg`],
      ['Berat beras akhir', `${fmtAngka.format(jumlah('final_weight_kg'))} kg`],
      ['Tercatat di blockchain', fmtAngka.format(hitung((r) => ['on_chain_minted', 'distributed'].includes(r.status)))],
      ['Ditolak', fmtAngka.format(hitung((r) => r.status === 'rejected'))],
    ],
    kolom: [
      { judul: 'Batch', lebar: 34 },
      { judul: 'Desa', lebar: 96 },
      { judul: 'Varietas', lebar: 80 },
      { judul: 'Tanggal panen', lebar: 62 },
      { judul: 'Berat masuk (kg)', lebar: 60, rata: 'kanan' },
      { judul: 'Berat akhir (kg)', lebar: 60, rata: 'kanan' },
      { judul: 'Kemasan', lebar: 46, rata: 'kanan' },
      { judul: 'Kelas mutu', lebar: 72 },
      { judul: 'Status', lebar: 148 },
      { judul: 'Scan', lebar: 34, rata: 'kanan' },
      { judul: 'Didaftarkan', lebar: 78 },
    ],
    baris: rows.map((r) => [
      `#${r.token_id}`,
      teks(r.village_name),
      teks(r.rice_variety),
      tanggalKalender(r.harvest_date),
      angka(r.weight_kg),
      angka(r.final_weight_kg),
      angka(r.unit_count),
      kelas(r.quality_class),
      statusBatch(r),
      angka(r.jumlah_scan),
      waktu(r.created_at),
    ]),
    pesanKosong: `Tidak ada batch yang didaftarkan pada ${periode}.`,
  });
}

/** Laporan Penolakan. `rows` = hasil query GET /reports/rejections. */
export function pdfLaporanPenolakan({ month, rows, dibuat }) {
  const periode = labelBulan(month);
  const hitung = (sumber) => fmtAngka.format(rows.filter((r) => r.rejection_source === sumber).length);

  return tabelPdf({
    judul: 'Laporan Penolakan',
    periode,
    dibuat,
    ringkasan: [
      ['Total batch ditolak', fmtAngka.format(rows.length)],
      [PENYEBAB.quality, hitung('quality')],
      [PENYEBAB.distributor, hitung('distributor')],
      [PENYEBAB.cancelled, hitung('cancelled')],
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
      `#${r.token_id}`,
      teks(r.rice_variety),
      PENYEBAB[r.rejection_source] ?? teks(r.rejection_source),
      teks(r.rejection_reason),
      kelas(r.quality_class),
      waktu(r.ditolak_pada),
      teks(r.oleh),
    ]),
    pesanKosong: `Tidak ada batch yang ditolak pada ${periode}.`,
  });
}
