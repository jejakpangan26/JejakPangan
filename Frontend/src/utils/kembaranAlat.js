// Kembaran visual alat RiceGrader di /admin/iot (diagram JointJS,
// components/iot/DiagramAlat.jsx).
//
// Bagian alat mengikuti dokumen "Implementasi IoT" (revisi Nov 2026). Alat
// dipasang di ujung produksi, setelah penggilingan terakhir dan sebelum beras
// dikemas. Tim IoT memberi dua opsi yang belum final:
// - kecil: manual penuh. Petugas menaruh segenggam beras hasil giling di belt;
//   satu motor PG36 memutar roller lewat coupling.
// - sedang: semi manual. Separator di ujung konveyor (motor PG36) membelokkan
//   sebagian beras dari mesin giling ke belt; konveyor diputar motor PG45 lewat
//   timing belt.
// Keduanya punya box kamera berlampu LED, box elektronik (STM32, Raspberry Pi,
// step down, driver motor BTS), catu daya 24V, panel tombol, dan sensor kadar
// air yang dicolokkan petugas ke karung beras. Tidak ada timbangan.
// Jalur data: Raspberry Pi -> broker MQTT (EMQX Cloud) -> jembatan RiceGrader
// -> JejakPangan.
//
// Status setiap bagian HANYA diturunkan dari data yang benar-benar dikirim alat
// (GET /iot/monitor). RiceGrader v1 mengirim kadar air, hitungan butir per
// kategori, dan waktu sampel; tidak ada sinyal "masih hidup" dan tidak ada data
// motor, konveyor, separator, kelistrikan, atau tombol. Bagian itu ditandai
// "tidak dipantau", bukan ditebak hijau.

import { bacaMetrik, formatNilai, jenisMasalah, masalahAktif, nilaiTidakWajar, relatif, statusAlat } from './iotMonitor';
import { formatNumber } from './format';

const SEHARI_MS = 24 * 60 * 60 * 1000;
// Data dalam 10 menit terakhir: jalur data digambar "mengalir".
export const ALIR_MS = 10 * 60 * 1000;

export const VARIAN_ALAT = {
  kecil: {
    label: 'Opsi kecil',
    ringkas: 'Manual penuh. Petugas mengambil segenggam beras hasil giling dan menaruhnya di belt.',
    ukuran: '±61 × 27 × 31 cm, mudah dipindah',
  },
  sedang: {
    label: 'Opsi sedang',
    ringkas: 'Semi manual. Separator membelokkan sebagian beras dari mesin giling ke belt; sisanya langsung dikemas.',
    ukuran: '±99 × 39 × 38 cm, dipasang tetap',
  },
};
export const VARIAN_BAWAAN = 'kecil';

export function varianSah(varian) {
  return Object.hasOwn(VARIAN_ALAT, varian ?? '') ? varian : VARIAN_BAWAAN;
}

// jenis: mesin | sensor | kendali | listrik | jaringan.
const BAGIAN = {
  karung: { nama: 'Karung beras', jenis: 'mesin' },
  sensorAir: {
    nama: 'Sensor kadar air',
    namaTeknis: 'Grain moisture sensor',
    jenis: 'sensor',
    peran: 'Dicolokkan petugas ke karung beras hasil giling untuk mengukur kadar air. Datanya dibaca STM32.',
    metrik: ['moistureContentPct'],
  },
  separator: {
    nama: 'Separator',
    jenis: 'mesin',
    peran: 'Box akrilik di ujung konveyor. Sebagian beras dari mesin giling dibelokkan ke belt sebagai sampel; sisanya jatuh ke karung untuk dikemas.',
  },
  motorSeparator: {
    nama: 'Motor separator',
    namaTeknis: 'Motor PG36',
    jenis: 'mesin',
    peran: 'Menggerakkan pemisah di dalam separator. Diatur STM32 lewat driver motor.',
  },
  konveyor: { nama: 'Konveyor', jenis: 'mesin' },
  motor: { nama: 'Motor konveyor', jenis: 'mesin' },
  kamera: {
    nama: 'Kamera',
    namaTeknis: 'Di dalam box kamera berlampu LED',
    jenis: 'sensor',
    peran:
      'Memotret sampel yang lewat di atas belt. Box akrilik hitam dan lampu LED menjaga cahaya tetap sama. Fotonya diolah Raspberry Pi untuk menghitung butir utuh, patah, dan menir.',
    metrik: ['headRicePct', 'brokenGrainPct', 'menirPct'],
  },
  stm32: { nama: 'STM32', jenis: 'kendali' },
  pi: {
    nama: 'Raspberry Pi',
    jenis: 'kendali',
    peran: 'Otak alat: mengolah foto sampel, menggabungkannya dengan kadar air dari STM32, lalu mengirim hasilnya lewat internet ke broker MQTT.',
  },
  driver: { nama: 'Driver motor', jenis: 'kendali' },
  driverSeparator: {
    nama: 'Driver motor separator',
    namaTeknis: 'BTS',
    jenis: 'kendali',
    peran: 'Meneruskan perintah STM32 menjadi arus listrik untuk motor separator.',
  },
  stepdown: {
    nama: 'Step down',
    jenis: 'listrik',
    peran: 'Menurunkan tegangan 24V dari catu daya untuk komponen elektronik seperti STM32 dan Raspberry Pi.',
  },
  catu: {
    nama: 'Catu daya 24V',
    jenis: 'listrik',
    peran: 'Sumber listrik dari stopkontak untuk motor, dan lewat step down untuk STM32 serta Raspberry Pi.',
  },
  panel: {
    nama: 'Panel tombol',
    namaTeknis: 'Saklar on-off, tombol operasi, tombol darurat',
    jenis: 'listrik',
    peran: 'Untuk menyalakan dan mengoperasikan alat. Tombol darurat memutus arus ke motor: konveyor berhenti, tetapi alat tetap menyala.',
  },
  broker: {
    nama: 'Broker MQTT',
    namaTeknis: 'EMQX Cloud',
    jenis: 'jaringan',
    peran: 'Layanan di internet yang menerima hasil dari Raspberry Pi. Jembatan RiceGrader mengambil hasil itu dan meneruskannya ke JejakPangan.',
  },
  jejakpangan: {
    nama: 'JejakPangan',
    jenis: 'jaringan',
    peran: 'Menerima hasil, menilai kelas mutu SNI, menyimpannya, lalu menampilkannya di dashboard ini.',
  },
};

// Isi yang berbeda per opsi.
const KHUSUS = {
  kecil: {
    karung: {
      peran: 'Menampung beras hasil penggilingan terakhir dari batch yang sedang digiling. Petugas mengambil segenggam sampel dari sini dan mencolokkan sensor kadar air.',
    },
    konveyor: { peran: 'Belt selebar 8 cm yang membawa sampel beras lewat di bawah box kamera.' },
    motor: { namaTeknis: 'Motor PG36', peran: 'Memutar roller konveyor lewat coupling. Kecepatannya diatur STM32 lewat driver motor.' },
    stm32: { peran: 'Mikrokontroler yang membaca sensor kadar air, mengirim datanya ke Raspberry Pi, dan mengatur kecepatan motor konveyor.' },
    driver: { namaTeknis: 'BTS', peran: 'Meneruskan perintah STM32 menjadi arus listrik untuk motor konveyor.' },
  },
  sedang: {
    karung: {
      peran: 'Menampung beras hasil giling yang dilewatkan separator, sebelum dikemas. Petugas mencolokkan sensor kadar air di sini.',
    },
    konveyor: { peran: 'Belt selebar 20 cm yang membawa sampel dari separator lewat di bawah box kamera.' },
    motor: {
      namaTeknis: 'Motor PG45',
      peran: 'Memutar roller konveyor lewat pulley dan timing belt, karena motornya terlalu besar untuk dipasang langsung di rangka. Kecepatannya diatur STM32 lewat driver motor.',
    },
    stm32: { peran: 'Mikrokontroler yang membaca sensor kadar air, mengirim datanya ke Raspberry Pi, dan mengatur kecepatan motor konveyor dan motor separator.' },
    driver: { nama: 'Driver motor konveyor', namaTeknis: 'BTS', peran: 'Meneruskan perintah STM32 menjadi arus listrik untuk motor konveyor.' },
    panel: {
      peran: 'Untuk menyalakan dan mengoperasikan alat. Tombol darurat memutus arus ke kedua motor: konveyor dan separator berhenti, tetapi alat tetap menyala.',
    },
  },
};

const URUTAN = {
  kecil: ['karung', 'sensorAir', 'konveyor', 'motor', 'kamera', 'stm32', 'pi', 'driver', 'stepdown', 'catu', 'panel', 'broker', 'jejakpangan'],
  sedang: [
    'karung',
    'sensorAir',
    'separator',
    'motorSeparator',
    'konveyor',
    'motor',
    'kamera',
    'stm32',
    'pi',
    'driver',
    'driverSeparator',
    'stepdown',
    'catu',
    'panel',
    'broker',
    'jejakpangan',
  ],
};

// Daftar bagian satu opsi, urut mengikuti jalannya beras lalu data.
export function komponenAlat(varian) {
  const v = varianSah(varian);
  return URUTAN[v].map((id) => ({ id, ...BAGIAN[id], ...KHUSUS[v][id] }));
}

// nada: hijau | kuning | merah | abu (sama dengan utils/iotMonitor.js).
export const STATUS_BAGIAN = {
  normal: { nada: 'hijau', label: 'Normal' },
  bekerja: { nada: 'hijau', label: 'Sedang bekerja' },
  perhatian: { nada: 'kuning', label: 'Perlu dicek' },
  rusak: { nada: 'merah', label: 'Bermasalah' },
  menunggu: { nada: 'abu', label: 'Menunggu data' },
  diam: { nada: 'abu', label: 'Tidak ada kabar' },
  belum: { nada: 'abu', label: 'Belum ada data' },
  kosong: { nada: 'abu', label: 'Tidak ada batch' },
  tidak_dipantau: { nada: 'abu', label: 'Tidak dipantau' },
};

const URUT_KODE = ['rusak', 'perhatian', 'menunggu', 'diam', 'belum', 'normal', 'bekerja', 'kosong', 'tidak_dipantau'];

// Metrik tanpa bagian di sini (mis. weightKg: alat ini tidak menimbang) jatuh
// ke Raspberry Pi, pengirim datanya.
const METRIK_BAGIAN = {
  moistureContentPct: 'sensorAir',
  headRicePct: 'kamera',
  brokenGrainPct: 'kamera',
  menirPct: 'kamera',
  millingDegreePct: 'kamera',
  paddyGrainPer100g: 'kamera',
  foreignMatterPct: 'kamera',
};

const TIDAK_DIPANTAU = {
  konveyor: 'Alat tidak mengirim data konveyor, jadi kondisinya hanya bisa dicek langsung di pabrik.',
  motor: 'Alat tidak mengirim data motor. Bila konveyor diam padahal alat menyala, cek tombol darurat dan driver motor.',
  separator: 'Bagian mekanis tanpa sensor. Kondisinya dicek langsung di pabrik.',
  motorSeparator: 'Alat tidak mengirim data motor separator. Bila sampel tidak masuk ke belt, cek motor ini dan tombol darurat.',
  driver: 'Alat tidak mengirim data driver motor. Bila motor tidak berputar padahal tombol darurat tidak ditekan, periksa driver ini.',
  driverSeparator: 'Alat tidak mengirim data driver motor. Bila separator diam padahal tombol darurat tidak ditekan, periksa driver ini.',
  stepdown: 'Alat tidak mengirim data kelistrikan. Bila STM32 dan Raspberry Pi mati bersamaan, periksa step down dan catu daya.',
  catu: 'Alat tidak mengirim data kelistrikan. Bila semua bagian diam bersamaan, periksa listriknya lebih dulu.',
  panel: 'Posisi saklar dan tombol tidak dikirim alat. Bila konveyor berhenti tetapi alat tetap menyala, mungkin tombol darurat sedang ditekan.',
};

// Bagian alat yang paling mungkin menjadi sumber satu masalah. `tingkat` mengganti
// tingkat bawaan jenis masalah untuk bagian yang hanya "ikut diperiksa".
// Semua bagian yang ditunjuk di sini ada di kedua opsi.
export function bagianMasalah(masalah, defs = []) {
  if (masalah.source === 'alert' && !masalah.fromDevice) return [{ id: 'jejakpangan' }];
  switch (masalah.type) {
    case 'metric_anomaly':
      return [{ id: METRIK_BAGIAN[masalah.metricKey] ?? 'pi' }];
    case 'nilai_tidak_wajar':
    case 'metrik_tidak_valid': {
      const ids = [...new Set(nilaiTidakWajar(masalah.metrics, defs).map((x) => METRIK_BAGIAN[x.key]).filter(Boolean))];
      return ids.length ? ids.map((id) => ({ id })) : [{ id: 'pi' }];
    }
    case 'hasil_tidak_valid':
    case 'payload_tidak_valid': {
      // Rincian dari jembatan RiceGrader (Backend/scripts/jembatan-ricegrader.mjs).
      const teks = (masalah.details ?? []).join(' ');
      const ids = [];
      if (/moisture/.test(teks)) ids.push('stm32');
      if (/classification|kategori/.test(teks)) ids.push('kamera');
      if (!ids.length || /schema_version|device_id|sample_id|timestamp|bukan objek/.test(teks)) ids.push('pi');
      return ids.map((id) => ({ id }));
    }
    case 'sensor_silent':
      // Data berhenti datang: pengirimnya Raspberry Pi, tetapi koneksi ke broker juga bisa penyebabnya.
      return [{ id: 'pi' }, { id: 'broker', tingkat: 'perhatian' }];
    case 'tidak_ada_batch_aktif':
    case 'batch_tidak_ditemukan':
      return [{ id: 'karung' }];
    case 'late_iot_result':
    case 'iot_unavailable':
    case 'batch_sudah_final':
      return [{ id: 'broker' }];
    default:
      return [{ id: 'pi' }];
  }
}

function nilaiMetrik(hasil, keys, defs) {
  if (!hasil) return [];
  return keys
    .filter((key) => typeof hasil.metrics?.[key] === 'number')
    .map((key) => {
      const def = defs.find((d) => d.key === key);
      const baca = bacaMetrik(hasil.metrics[key], def);
      return { key, label: def?.label ?? key, teks: formatNilai(hasil.metrics[key], def), nada: baca.nada, keterangan: baca.label };
    });
}

function bentuk(item, kode, alasan, ekstra = {}) {
  return { ...item, kode, ...STATUS_BAGIAN[kode], alasan, nilai: [], masalah: [], ...ekstra };
}

// alat: satu device dari GET /iot/monitor. masalah: daftar `problems` lengkap.
// generatedAt: waktu data dibuat Backend. stale: halaman gagal memuat data terbaru.
// varian: opsi rancangan alat (VARIAN_ALAT).
export function kembaranAlat(alat, masalah = [], defs = [], { now = Date.now(), generatedAt = null, stale = false, varian = VARIAN_BAWAAN } = {}) {
  const hasil = alat?.recentResults ?? [];
  const dipakai = hasil.find((r) => r.accepted) ?? null;
  const umur = alat?.lastSeenAt ? now - new Date(alat.lastSeenAt).getTime() : null;
  const umum = statusAlat(alat, masalah, now);
  const kapan = relatif(alat?.lastSeenAt, now);

  const perBagian = {};
  for (const m of masalah) {
    if (m.deviceId !== alat?.deviceId || !masalahAktif(m, now)) continue;
    const { tingkat } = jenisMasalah(m);
    if (tingkat !== 'bermasalah' && tingkat !== 'perhatian') continue;
    for (const b of bagianMasalah(m, defs)) {
      (perBagian[b.id] ??= []).push({ masalah: m, tingkat: b.tingkat ?? tingkat });
    }
  }

  // Bagian yang ikut mengirim data: dinilai dari kapan data terakhir datang.
  const dasarData = (teksNormal) => {
    if (umum.kode === 'menunggu') return ['menunggu', umum.alasan];
    if (umur === null) return ['belum', 'Belum pernah ada data dari alat ini.'];
    if (umur < SEHARI_MS) return ['normal', teksNormal];
    return ['diam', `Data terakhir ${kapan}. Wajar bila pabrik sedang tidak menggiling.`];
  };

  const bagian = {};
  for (const item of komponenAlat(varian)) {
    let hasilBagian;
    switch (item.id) {
      case 'karung':
        hasilBagian = alat?.activeBatch
          ? bentuk(item, 'bekerja', `Batch #${alat.activeBatch.tokenId} sedang digiling sejak ${relatif(alat.activeBatch.millingStartedAt, now)}.`)
          : bentuk(item, 'kosong', 'Tidak ada batch yang sedang digiling di mesin ini.');
        break;
      case 'sensorAir': {
        const nilai = nilaiMetrik(dipakai, item.metrik, defs);
        let [kode, alasan] = dasarData(nilai.length ? `Kadar air terakhir ${nilai[0].teks}, diukur ${relatif(dipakai.recordedAt, now)}.` : '');
        if (kode === 'normal' && !nilai.length) [kode, alasan] = ['belum', 'Hasil yang masuk belum berisi kadar air.'];
        hasilBagian = bentuk(item, kode, alasan, { nilai, waktuNilai: nilai.length ? dipakai.recordedAt : null });
        break;
      }
      case 'kamera': {
        const nilai = nilaiMetrik(dipakai, item.metrik, defs);
        const butir = dipakai?.grainCount ? `${formatNumber(dipakai.grainCount, 0)} butir` : 'sampel';
        let [kode, alasan] = dasarData(nilai.length ? `Foto sampel terakhir (${butir}) diolah ${relatif(dipakai.recordedAt, now)}.` : '');
        if (kode === 'normal' && !nilai.length) [kode, alasan] = ['belum', 'Hasil yang masuk belum berisi hitungan butir.'];
        hasilBagian = bentuk(item, kode, alasan, { nilai, butir: dipakai?.grainCount ?? null, waktuNilai: nilai.length ? dipakai.recordedAt : null });
        break;
      }
      case 'stm32': {
        const [kode, alasan] = dasarData(`Kadar air dari STM32 ikut terkirim bersama sampel terakhir (${kapan}).`);
        hasilBagian = bentuk(item, kode, alasan);
        break;
      }
      case 'pi': {
        const [kode, alasan] = dasarData(`Mengirim hasil pemeriksaan terakhir ${kapan}.`);
        hasilBagian = bentuk(item, kode, alasan);
        break;
      }
      case 'broker': {
        const [kode, alasan] = dasarData(`Meneruskan hasil dari Raspberry Pi ke JejakPangan; terakhir ${kapan}.`);
        hasilBagian = bentuk(
          item,
          kode,
          kode === 'diam' ? `Tidak ada data lewat sejak ${kapan}. Bisa karena pabrik tidak menggiling, atau koneksi Raspberry Pi/jembatan terputus.` : alasan
        );
        break;
      }
      case 'jejakpangan':
        hasilBagian = stale
          ? bentuk(item, 'perhatian', 'Halaman ini gagal mengambil data terbaru. Yang tampil adalah data terakhir yang berhasil dimuat.')
          : bentuk(item, 'normal', `Data di halaman ini dimuat ${relatif(generatedAt ?? now, now)}.`);
        break;
      default:
        hasilBagian = bentuk(item, 'tidak_dipantau', TIDAK_DIPANTAU[item.id]);
    }

    const daftar = perBagian[item.id] ?? [];
    if (daftar.length) {
      const berat = daftar.some((d) => d.tingkat === 'bermasalah');
      const judul = jenisMasalah(daftar[0].masalah).judul;
      Object.assign(hasilBagian, STATUS_BAGIAN[berat ? 'rusak' : 'perhatian'], {
        kode: berat ? 'rusak' : 'perhatian',
        alasan: `${judul}${daftar.length > 1 ? ` (+${daftar.length - 1} lainnya)` : ''}.`,
        masalah: daftar.map((d) => d.masalah),
      });
    }
    bagian[item.id] = hasilBagian;
  }

  return {
    varian: varianSah(varian),
    bagian,
    aliran: {
      data: umur !== null && umur < ALIR_MS ? 'aktif' : umur !== null && umur < SEHARI_MS ? 'siaga' : 'mati',
      beras: alat?.activeBatch ? 'aktif' : 'mati',
    },
    // `id` hasil terbaru: berubah = ada data baru sejak muatan sebelumnya.
    sampel: hasil[0] ? { id: hasil[0].id, waktu: hasil[0].recordedAt, butir: hasil[0].grainCount, tokenId: hasil[0].tokenId, dipakai: hasil[0].accepted } : null,
  };
}

// Kalimat ringkas di atas diagram, hanya dari bagian yang dipantau.
export function ringkasanBagian(bagian) {
  const daftar = Object.values(bagian);
  const rusak = daftar.filter((b) => b.kode === 'rusak');
  const perhatian = daftar.filter((b) => b.kode === 'perhatian');
  const nama = (xs) => xs.map((b) => b.nama).join(', ');
  if (rusak.length) {
    return { nada: 'merah', teks: `${rusak.length} bagian bermasalah: ${nama(rusak)}.${perhatian.length ? ` ${perhatian.length} lainnya perlu dicek.` : ''}` };
  }
  if (perhatian.length) return { nada: 'kuning', teks: `${perhatian.length} bagian perlu dicek: ${nama(perhatian)}.` };
  // JejakPangan selalu "normal" selama halaman ini termuat, dan karung hanya
  // menandai ada-tidaknya batch; keduanya bukan bukti alat sedang sehat.
  const alat = daftar.filter((b) => b.id !== 'jejakpangan' && b.id !== 'karung');
  if (alat.some((b) => b.kode === 'normal')) return { nada: 'hijau', teks: 'Semua bagian yang dipantau bekerja normal.' };
  if (alat.some((b) => b.kode === 'menunggu')) return { nada: 'abu', teks: 'Menunggu alat mengirim hasil untuk batch yang sedang digiling.' };
  if (alat.some((b) => b.kode === 'diam')) return { nada: 'abu', teks: 'Alat sedang tidak mengirim data.' };
  return { nada: 'abu', teks: 'Alat belum pernah mengirim data ke JejakPangan.' };
}

// Bagian yang dipilih saat diagram pertama tampil: yang paling butuh perhatian,
// atau Raspberry Pi (otak alat) bila semuanya baik.
export function bagianAwal(bagian) {
  const urut = Object.values(bagian);
  const terburuk = urut.reduce((a, b) => (URUT_KODE.indexOf(b.kode) < URUT_KODE.indexOf(a.kode) ? b : a), urut[0]);
  return terburuk && ['rusak', 'perhatian'].includes(terburuk.kode) ? terburuk.id : 'pi';
}

// Daftar "Bagian alat" diurutkan dari yang paling mendesak; bagian yang tidak
// dipantau dipisah supaya bisa digabung menjadi satu baris (Laporan QA, QA-03).
// Urutan asli dipertahankan untuk bagian dengan status yang sama.
export function susunDaftarBagian(komponen, bagian) {
  const peringkat = (k) => {
    const i = URUT_KODE.indexOf(bagian[k.id]?.kode);
    return i === -1 ? URUT_KODE.length : i;
  };
  const urut = komponen.map((k, i) => ({ k, i })).sort((a, b) => peringkat(a.k) - peringkat(b.k) || a.i - b.i).map(({ k }) => k);
  return {
    utama: urut.filter((k) => bagian[k.id]?.kode !== 'tidak_dipantau'),
    tidakDipantau: urut.filter((k) => bagian[k.id]?.kode === 'tidak_dipantau'),
  };
}
