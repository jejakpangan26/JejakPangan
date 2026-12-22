import { inflateSync } from 'node:zlib';
import { describe, it, expect } from 'vitest';
import { _lebarGlyph, bungkusTeks, DokumenPdf, keWinAnsi, lebarTeks } from '../src/lib/pdf.js';
import { labelBulan, pdfLaporanBulanan, pdfLaporanPenolakan } from '../src/services/laporanPdf.js';

const DIBUAT = new Date('2026-11-30T12:25:00Z'); // 19.25 WIB

// Isi semua content stream (setelah di-inflate) sebagai teks, untuk mencari string yang ditulis.
function isiHalaman(buf) {
  const s = buf.toString('latin1');
  const hasil = [];
  const re = /<<([^\n]*)>>\nstream\n/g; // bukan "endstream"
  let m;
  while ((m = re.exec(s))) {
    if (m[1].includes('/Subtype /Image')) continue; // aliran gambar (logo), bukan isi halaman
    const awal = m.index + m[0].length;
    const akhir = s.indexOf('\nendstream', awal);
    hasil.push(inflateSync(buf.subarray(awal, akhir)).toString('latin1'));
  }
  return hasil;
}

function cekStruktur(buf) {
  const s = buf.toString('latin1');
  expect(s.startsWith('%PDF-1.4\n')).toBe(true);
  expect(s.endsWith('%%EOF\n')).toBe(true);

  const startxref = Number(s.match(/startxref\n(\d+)\n%%EOF\n$/)[1]);
  expect(s.slice(startxref, startxref + 4)).toBe('xref');

  // Setiap offset di tabel xref harus menunjuk tepat ke awal "n 0 obj".
  const [, jumlah] = s.slice(startxref).match(/^xref\n0 (\d+)\n/);
  const entri = s.slice(startxref).split('\n').slice(3, 2 + Number(jumlah));
  entri.forEach((e, i) => {
    expect(e).toMatch(/^\d{10} 00000 n $/);
    const offset = Number(e.slice(0, 10));
    expect(s.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
  });
  return Number(s.match(/\/Type \/Pages .*\/Count (\d+)/)[1]);
}

const batch = (i, lain = {}) => ({
  token_id: i,
  batch_id: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`,
  village_name: 'Sukorejo',
  rice_variety: 'IR64',
  harvest_date: '2026-11-03',
  weight_kg: '1250.5',
  final_weight_kg: '800',
  unit_count: 160,
  quality_class: 'MediumI',
  status: 'distributed',
  rejection_source: null,
  jumlah_scan: 3,
  created_at: new Date('2026-11-04T01:00:00Z'),
  ...lain,
});

describe('lib/pdf', () => {
  it('tabel lebar glyph lengkap untuk ASCII 32..126', () => {
    expect(_lebarGlyph.reguler).toHaveLength(95);
    expect(_lebarGlyph.tebal).toHaveLength(95);
  });

  it('teks diubah ke WinAnsi; huruf di luar Latin-1 diganti', () => {
    expect(keWinAnsi('Aé…–·')).toEqual([0x41, 0xe9, 0x85, 0x96, 0xb7]);
    expect(keWinAnsi('ā')).toEqual([0x61]);
    expect(keWinAnsi('漢😀')).toEqual([0x3f, 0x3f]);
    expect(keWinAnsi('a\nb c\u0007')).toEqual([0x61, 0x20, 0x62, 0x20, 0x63]);
  });

  it('lebar teks mengikuti metrik Helvetica', () => {
    expect(lebarTeks('a', 10)).toBeCloseTo(5.56);
    expect(lebarTeks('ii', 10)).toBeCloseTo(4.44);
    expect(lebarTeks('a', 10, true)).toBeCloseTo(5.56);
    expect(lebarTeks('b', 10, true)).toBeCloseTo(6.11);
  });

  it('memecah baris per kata dan memotong dengan elipsis', () => {
    const baris = bungkusTeks('Lolos uji mutu, menunggu pencatatan blockchain', 100, 8);
    expect(baris.length).toBeGreaterThan(1);
    baris.forEach((b) => expect(lebarTeks(b, 8)).toBeLessThanOrEqual(100));
    expect(baris.join(' ')).toBe('Lolos uji mutu, menunggu pencatatan blockchain');

    const dua = bungkusTeks('satu dua tiga empat lima enam tujuh delapan sembilan sepuluh', 60, 8, { barisMaks: 2 });
    expect(dua).toHaveLength(2);
    expect(dua[1].endsWith('…')).toBe(true);
    expect(lebarTeks(dua[1], 8)).toBeLessThanOrEqual(60);
  });

  it('kata yang lebih panjang dari kolom dipotong per huruf tanpa macet', () => {
    const baris = bungkusTeks('0x' + 'a'.repeat(80), 50, 8);
    expect(baris.length).toBeGreaterThan(1);
    baris.forEach((b) => expect(lebarTeks(b, 8)).toBeLessThanOrEqual(50));
    expect(bungkusTeks('W', 1, 8)).toEqual(['W']);
    expect(bungkusTeks('', 50, 8)).toEqual([]);
  });

  it('menghasilkan PDF dengan xref yang valid dan tanda kurung ter-escape', () => {
    const doc = new DokumenPdf({ judul: 'Uji (coba)', dibuat: DIBUAT });
    doc.tambahHalaman();
    doc.teks('Halo (dunia) \\ é', 36, 50);
    doc.kotak(36, 60, 100, 20, { isi: '#243E1F', garis: '#D4D8D1' });
    doc.garis(36, 90, 136, 90);
    const buf = doc.keBuffer();
    expect(cekStruktur(buf)).toBe(1);
    expect(isiHalaman(buf)[0]).toContain('(Halo \\(dunia\\) \\\\ \\351) Tj');
    expect(buf.toString('latin1')).toContain("/CreationDate (D:20261130192500+07'00')");
  });
});

describe('lib/png + gambar PDF', () => {
  it('logo PNG RGBA dibaca dan disisipkan sebagai gambar dengan SMask', async () => {
    const { readFileSync } = await import('node:fs');
    const { bacaPng } = await import('../src/lib/png.js');
    const png = bacaPng(readFileSync(new URL('../src/assets/logo-jejakpangan.png', import.meta.url)));
    expect([png.lebar, png.tinggi]).toEqual([393, 402]);
    expect(png.rgb).toHaveLength(393 * 402 * 3);
    expect(png.alfa).toHaveLength(393 * 402);
    // Pusat logo berwarna amber dan tidak transparan; sudut kiri atas transparan.
    expect(png.alfa[0]).toBe(0);

    const doc = new DokumenPdf();
    doc.tambahHalaman();
    doc.gambar(png, 10, 10, 40, 41);
    doc.tambahHalaman();
    doc.gambar(png, 10, 10, 20, 20); // halaman kedua memakai objek gambar yang sama
    const buf = doc.keBuffer();
    expect(cekStruktur(buf)).toBe(2);
    const s = buf.toString('latin1');
    expect(s.match(/\/Subtype \/Image/g)).toHaveLength(2); // RGB + SMask, sekali saja
    expect(s).toMatch(/\/ColorSpace \/DeviceRGB \/SMask \d+ 0 R/);
  });

  it('PNG rusak ditolak', async () => {
    const { bacaPng } = await import('../src/lib/png.js');
    expect(() => bacaPng(Buffer.from('bukan png'))).toThrow('Bukan berkas PNG');
  });
});

describe('services/laporanPdf', () => {
  it('label bulan dalam bahasa Indonesia', () => {
    expect(labelBulan('2026-11')).toBe('November 2026');
    expect(labelBulan('2027-01')).toBe('Januari 2027');
  });

  it('laporan bulanan: ringkasan, isi baris, dan nomor halaman', () => {
    const rows = [
      batch(1),
      batch(2, { status: 'rejected', rejection_source: 'quality', final_weight_kg: null, quality_class: 'BelowStandard' }),
      batch(3, { status: 'on_chain_minted', village_name: null }),
    ];
    const buf = pdfLaporanBulanan({ month: '2026-11', rows, dibuat: DIBUAT });
    expect(cekStruktur(buf)).toBe(1);
    const isi = isiHalaman(buf).join('\n');
    expect(isi).toContain('(Laporan Bulanan Batch) Tj');
    expect(isi).toContain('(Periode November 2026) Tj');
    expect(isi).toContain('(Dicetak 30 November 2026 pukul 19.25 WIB \\267 Batch diurutkan dari yang paling baru didaftarkan) Tj');
    expect(isi).toContain('(dari 2 batch yang selesai digiling) Tj');
    expect(isi).toContain('(67% dari total batch) Tj');
    expect(isi).toContain('(1 tidak lolos uji mutu) Tj');
    expect(isi).toContain('(Dalam proses 0 \\(0%\\)) Tj');
    expect(isi).toContain('/Im1 Do'); // logo JejakPangan
    expect(isi).toContain('(3.751,5 kg) Tj'); // total berat masuk
    expect(isi).toContain('(1.600 kg) Tj'); // total berat akhir, null dilewati
    expect(isi).toContain('(Ditolak: Tidak lolos uji mutu) Tj');
    expect(isi).toContain('(Di bawah standar) Tj');
    expect(isi).toContain('(3 Nov 2026) Tj'); // tanggal panen tidak bergeser zona waktu
    expect(isi).toContain('(4 Nov 2026 08.00) Tj'); // created_at dalam WIB
    expect(isi).toContain('(Halaman 1 dari 1) Tj');
  });

  it('laporan bulanan berlanjut ke halaman berikut dengan judul kolom diulang', () => {
    const rows = Array.from({ length: 80 }, (_, i) => batch(i + 1));
    const buf = pdfLaporanBulanan({ month: '2026-11', rows, dibuat: DIBUAT });
    const halaman = cekStruktur(buf);
    expect(halaman).toBeGreaterThan(1);
    const isi = isiHalaman(buf);
    expect(isi).toHaveLength(halaman);
    isi.forEach((h, i) => {
      expect(h).toContain('(Kelas mutu) Tj');
      expect(h).toContain(`(Halaman ${i + 1} dari ${halaman}) Tj`);
    });
    expect(isi[1]).toContain('\\(lanjutan\\)) Tj');
    expect(isi.join('\n')).toContain('(#80) Tj');
  });

  it('bulan tanpa data tetap menghasilkan PDF dengan pesan kosong', () => {
    const buf = pdfLaporanBulanan({ month: '2026-02', rows: [], dibuat: DIBUAT });
    expect(cekStruktur(buf)).toBe(1);
    expect(isiHalaman(buf)[0]).toContain('(Tidak ada batch yang didaftarkan pada Februari 2026.) Tj');
  });

  it('laporan penolakan: penyebab, alasan panjang, dan pelaku', () => {
    const rows = [
      {
        token_id: 7,
        rice_variety: 'Ciherang',
        rejection_source: 'distributor',
        rejection_reason: 'Karung basah dan bau apek saat diterima di gudang. '.repeat(12),
        quality_class: 'Premium',
        ditolak_pada: new Date('2026-11-20T03:30:00Z'),
        oleh: 'Distributor Bulog Ngawi',
      },
      { token_id: 8, rice_variety: 'IR64', rejection_source: 'cancelled', rejection_reason: null, quality_class: null, ditolak_pada: null, oleh: null },
    ];
    const buf = pdfLaporanPenolakan({ month: '2026-11', rows, dibuat: DIBUAT });
    expect(cekStruktur(buf)).toBe(1);
    const isi = isiHalaman(buf)[0];
    expect(isi).toContain('(Ditolak distributor) Tj');
    expect(isi).toContain('(Dibatalkan) Tj');
    expect(isi).toContain('(20 Nov 2026 10.30) Tj');
    expect(isi).toContain('(Distributor Bulog Ngawi) Tj');
    expect(isi).toContain('\\205) Tj'); // alasan yang terlalu panjang dipotong dengan elipsis
  });
});
