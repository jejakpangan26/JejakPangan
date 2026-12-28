// Bahasa admin untuk halaman Ringkasan (/admin). Data dari
// GET /reports/summary dan GET /iot/monitor; aturan di sini diuji tanpa
// browser (ringkasan.test.js).

import { jenisMasalah } from './iotMonitor';

// Urutan alur batch PRD v1.2 (Backend/README.md, "Alur PRD v1.2"). `kunci`
// = nama di `batch.byStatus` (camelCase), `status` = nilai di /batches.
export const TAHAP_ALUR = [
  { kunci: 'queued', status: 'queued', judul: 'Antre giling', arti: 'Sudah didaftarkan, menunggu mesin giling kosong.' },
  { kunci: 'milling', status: 'milling', judul: 'Sedang digiling', arti: 'Digiling sambil diukur mutunya oleh alat IoT.' },
  { kunci: 'iotComplete', status: 'iot_complete', judul: 'Selesai diuji', arti: 'Sedang atau menunggu dicatat ke blockchain.' },
  { kunci: 'onChainMinted', status: 'on_chain_minted', judul: 'Tercatat di blockchain', arti: 'QR siap dicetak; menunggu diterima distributor.' },
  { kunci: 'distributed', status: 'distributed', judul: 'Diterima distributor', arti: 'Serah terima tercatat. Rantai pasok selesai.' },
];

export const TAHAP_LAIN = [
  { kunci: 'rejected', status: 'rejected', judul: 'Ditolak', arti: 'Ditolak distributor, dibatalkan, atau tidak lolos aturan mutu lama.' },
  { kunci: 'draft', status: 'draft', judul: 'Arsip lama', arti: 'Data sebelum PRD v1.2, hanya bisa dibaca.' },
];

export const SUMBER_PENOLAKAN = [
  { kunci: 'quality', judul: 'Tidak lolos uji mutu', arti: 'Aturan sebelum 28 Des 2026. Sekarang batch di bawah SNI tetap dicatat.' },
  { kunci: 'distributor', judul: 'Ditolak distributor', arti: 'Ditolak saat serah terima; alasannya tercatat.' },
  { kunci: 'cancelled', judul: 'Dibatalkan', arti: 'Dibatalkan Admin Pabrik sebelum selesai.' },
];

export function persen(bagian, total) {
  return total > 0 ? Math.round((bagian / total) * 100) : 0;
}

// Jumlah batch per tahap, plus kelompok besar untuk kalimat ringkas.
export function alurBatch(batch) {
  const by = batch?.byStatus ?? {};
  const n = (k) => by[k] ?? 0;
  const total = batch?.total ?? 0;
  const isi = (t) => ({ ...t, jumlah: n(t.kunci), persen: persen(n(t.kunci), total) });
  return {
    total,
    tahap: TAHAP_ALUR.map(isi),
    lain: TAHAP_LAIN.map(isi),
    berjalan: n('queued') + n('milling') + n('iotComplete'),
    tercatat: n('onChainMinted') + n('distributed'),
    ditolak: n('rejected'),
  };
}

// Pemindaian QR hari ini dibanding kemarin. arah: naik | turun | sama | null.
export function selisihHarian(hariIni = 0, kemarin = 0) {
  if (!kemarin) {
    return hariIni ? { arah: 'naik', teks: 'Kemarin belum ada pemindaian' } : { arah: null, teks: 'Belum ada pemindaian kemarin dan hari ini' };
  }
  const beda = Math.round(((hariIni - kemarin) / kemarin) * 100);
  if (beda === 0) return { arah: 'sama', teks: `Sama dengan kemarin (${kemarin})` };
  return { arah: beda > 0 ? 'naik' : 'turun', teks: `${beda > 0 ? '+' : ''}${beda}% dari kemarin (${kemarin})` };
}

// Daftar hal yang perlu ditindaklanjuti Admin Sistem, terpenting dulu.
// alat: hasil ringkasSemua(); masalah: `problems` dari /iot/monitor.
export function perluTindakan({ summary, alat, masalah = [] }) {
  const daftar = [];
  const pendaftar = summary?.registrations?.pending ?? 0;
  if (pendaftar) {
    daftar.push({
      id: 'pendaftaran-menunggu',
      nada: 'kuning',
      judul: `${pendaftar} pendaftaran Admin Pabrik menunggu persetujuan`,
      arti: 'Periksa data penggilingannya, lalu setujui atau tolak agar pendaftar tahu hasilnya.',
      ke: '/admin/pengguna',
      aksi: 'Tinjau',
    });
  }
  if (alat?.bermasalah) {
    daftar.push({
      id: 'alat-bermasalah',
      nada: 'merah',
      judul: `${alat.bermasalah} alat IoT bermasalah`,
      arti: 'Ada tanda kerusakan pada alat pemeriksa mutu. Hasil ukurnya bisa tidak terpakai.',
      ke: '/admin/iot',
      aksi: 'Lihat alat',
    });
  }

  // Masalah data & blockchain (bukan dari alat) yang belum ditandai, per jenis.
  const perJenis = new Map();
  for (const m of masalah) {
    if (m.source !== 'alert' || m.fromDevice || m.acknowledgedAt) continue;
    const jenis = jenisMasalah(m);
    if (jenis.tingkat === 'info') continue;
    const ada = perJenis.get(m.type) ?? { jenis, jumlah: 0 };
    ada.jumlah += 1;
    perJenis.set(m.type, ada);
  }
  const urut = [...perJenis.values()].sort((a, b) => (a.jenis.tingkat === 'bermasalah' ? -1 : 0) - (b.jenis.tingkat === 'bermasalah' ? -1 : 0));
  for (const { jenis, jumlah } of urut) {
    daftar.push({
      id: `data-${jenis.judul}`,
      nada: jenis.tingkat === 'bermasalah' ? 'merah' : 'kuning',
      judul: `${jenis.judul}${jumlah > 1 ? ` (${jumlah} batch)` : ''}`,
      arti: jenis.tindakan,
      ke: '/admin/iot',
      aksi: 'Lihat rincian',
    });
  }

  if (alat?.perluDicek) {
    daftar.push({
      id: 'alat-perlu-dicek',
      nada: 'kuning',
      judul: `${alat.perluDicek} alat IoT perlu dicek`,
      arti: 'Ada kejanggalan, misalnya mutu di luar batas atau hasil terlambat.',
      ke: '/admin/iot',
      aksi: 'Lihat alat',
    });
  }

  const menungguRantai = summary?.batch?.byStatus?.iotComplete ?? 0;
  if (menungguRantai) {
    daftar.push({
      id: 'menunggu-rantai',
      nada: 'info',
      judul: `${menungguRantai} batch menunggu dicatat ke blockchain`,
      arti: 'Biasanya tercatat otomatis dalam beberapa menit. Bila tertahan lama, Admin Pabrik bisa mencatatnya dari halaman batch.',
      ke: '/admin/batch?status=iot_complete',
      aksi: 'Lihat batch',
    });
  }
  return daftar;
}

// Sapaan menurut jam di WIB, bukan jam perangkat.
export function sapaan(tanggal = new Date()) {
  const jam = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hourCycle: 'h23' }).format(tanggal));
  if (jam < 11) return 'Selamat pagi';
  if (jam < 15) return 'Selamat siang';
  if (jam < 18) return 'Selamat sore';
  return 'Selamat malam';
}
