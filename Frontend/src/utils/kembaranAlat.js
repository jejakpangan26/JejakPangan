// Kembaran visual alat RiceGrader di /dashboard/iot (diagram JointJS,
// components/iot/DiagramAlat.jsx).
//
// Bagian alat mengikuti dokumen "Design IoT": hopper, sensor kadar air (seeds
// grain moisture sensor), spill way, konveyor + motor, kamera, timbangan, dan
// box controller berisi ESP32-C3, Raspberry Pi, dan catu daya. Ditambah jalur
// datanya: server IoT pabrik (Mosquitto + jembatan RiceGrader) lalu JejakPangan.
//
// Status setiap bagian HANYA diturunkan dari data yang benar-benar dikirim alat
// (GET /iot/monitor). RiceGrader v1 mengirim kadar air, hitungan butir per
// kategori, dan waktu sampel; tidak ada sinyal "masih hidup" dan tidak ada data
// motor, konveyor, spill way, catu daya, atau timbangan. Bagian itu ditandai
// "tidak dipantau", bukan ditebak hijau.

import { bacaMetrik, formatNilai, jenisMasalah, masalahAktif, nilaiTidakWajar, relatif, statusAlat } from './iotMonitor';
import { formatNumber } from './format';

const SEHARI_MS = 24 * 60 * 60 * 1000;
// Data dalam 10 menit terakhir: jalur data digambar "mengalir".
export const ALIR_MS = 10 * 60 * 1000;

export const KOMPONEN = [
  {
    id: 'hopper',
    nama: 'Hopper',
    jenis: 'mesin',
    peran: 'Wadah beras dari batch yang sedang digiling. Sampel 20–50 butir diambil otomatis dari sini.',
  },
  {
    id: 'sensorAir',
    nama: 'Sensor kadar air',
    namaTeknis: 'Seeds grain moisture sensor',
    jenis: 'sensor',
    peran: 'Menancap di dinding hopper dan mengukur kadar air beras.',
    metrik: ['moistureContentPct'],
  },
  {
    id: 'spillway',
    nama: 'Spill way',
    jenis: 'mesin',
    peran: 'Saluran yang mengalirkan sampel beras dari hopper ke konveyor, lalu ke timbangan.',
  },
  {
    id: 'konveyor',
    nama: 'Konveyor',
    jenis: 'mesin',
    peran: 'Membawa sampel beras lewat di bawah kamera.',
  },
  {
    id: 'motor',
    nama: 'Motor',
    jenis: 'mesin',
    peran: 'Menggerakkan konveyor. Dinyalakan oleh ESP32.',
  },
  {
    id: 'kamera',
    nama: 'Kamera',
    jenis: 'sensor',
    peran: 'Memotret sampel di atas konveyor. Fotonya diolah Raspberry Pi untuk menghitung butir utuh, patah, dan menir.',
    metrik: ['headRicePct', 'brokenGrainPct', 'menirPct'],
  },
  {
    id: 'timbangan',
    nama: 'Timbangan',
    jenis: 'sensor',
    peran: 'Menimbang beras yang keluar dari spill way (load cell).',
    metrik: ['weightKg'],
  },
  {
    id: 'esp32',
    nama: 'ESP32-C3',
    jenis: 'kendali',
    peran: 'Membaca sensor kadar air, menyaring datanya, mengirimkannya ke Raspberry Pi lewat MQTT, dan menyalakan motor.',
  },
  {
    id: 'pi',
    nama: 'Raspberry Pi',
    jenis: 'kendali',
    peran: 'Otak alat: mengolah foto (OpenCV), menggabungkannya dengan kadar air, lalu mengirim hasilnya ke server IoT pabrik.',
  },
  {
    id: 'catu',
    nama: 'Catu daya',
    jenis: 'mesin',
    peran: 'Sumber listrik untuk ESP32, Raspberry Pi, dan motor.',
  },
  {
    id: 'server',
    nama: 'Server IoT pabrik',
    jenis: 'jaringan',
    peran: 'Komputer di jaringan pabrik yang menjalankan broker MQTT dan jembatan RiceGrader. Meneruskan hasil ke JejakPangan lewat internet.',
  },
  {
    id: 'jejakpangan',
    nama: 'JejakPangan',
    jenis: 'jaringan',
    peran: 'Menerima hasil, menilai kelas mutu SNI, menyimpannya, lalu menampilkannya di dashboard ini.',
  },
];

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

const METRIK_BAGIAN = {
  moistureContentPct: 'sensorAir',
  headRicePct: 'kamera',
  brokenGrainPct: 'kamera',
  menirPct: 'kamera',
  millingDegreePct: 'kamera',
  paddyGrainPer100g: 'kamera',
  foreignMatterPct: 'kamera',
  weightKg: 'timbangan',
};

const TIDAK_DIPANTAU = {
  konveyor: 'RiceGrader tidak mengirim data konveyor, jadi kondisinya hanya bisa dicek langsung di pabrik.',
  motor: 'RiceGrader tidak mengirim data motor, jadi kondisinya hanya bisa dicek langsung di pabrik.',
  spillway: 'Bagian mekanis tanpa sensor. Kondisinya dicek langsung di pabrik.',
  catu: 'Alat tidak mengirim data kelistrikan. Bila semua bagian diam bersamaan, periksa listriknya lebih dulu.',
  timbangan: 'RiceGrader belum mengirim data berat. Berat batch masih diisi operator.',
};

// Bagian alat yang paling mungkin menjadi sumber satu masalah. `tingkat` mengganti
// tingkat bawaan jenis masalah untuk bagian yang hanya "ikut diperiksa".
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
      if (/moisture/.test(teks)) ids.push('esp32');
      if (/classification|kategori/.test(teks)) ids.push('kamera');
      if (!ids.length || /schema_version|device_id|sample_id|timestamp|bukan objek/.test(teks)) ids.push('pi');
      return ids.map((id) => ({ id }));
    }
    case 'sensor_silent':
      // Data berhenti datang: pengirimnya Raspberry Pi, tetapi server IoT juga bisa penyebabnya.
      return [{ id: 'pi' }, { id: 'server', tingkat: 'perhatian' }];
    case 'weight_mismatch':
      return [{ id: 'timbangan' }];
    case 'tidak_ada_batch_aktif':
    case 'batch_tidak_ditemukan':
      return [{ id: 'hopper' }];
    case 'late_iot_result':
    case 'iot_unavailable':
    case 'batch_sudah_final':
      return [{ id: 'server' }];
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
export function kembaranAlat(alat, masalah = [], defs = [], { now = Date.now(), generatedAt = null, stale = false } = {}) {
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
  for (const item of KOMPONEN) {
    let hasilBagian;
    switch (item.id) {
      case 'hopper':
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
      case 'timbangan': {
        const berat = hasil.find((r) => r.accepted && typeof r.metrics?.weightKg === 'number');
        const nilai = nilaiMetrik(berat, item.metrik, defs);
        if (nilai.length) {
          const [kode, alasan] = dasarData(`Berat terakhir ${nilai[0].teks}.`);
          hasilBagian = bentuk(item, kode, alasan, { nilai, waktuNilai: berat.recordedAt });
        } else {
          hasilBagian = bentuk(item, 'tidak_dipantau', TIDAK_DIPANTAU.timbangan);
        }
        break;
      }
      case 'esp32': {
        const [kode, alasan] = dasarData(`Kadar air dari ESP32 ikut terkirim bersama sampel terakhir (${kapan}).`);
        hasilBagian = bentuk(item, kode, alasan);
        break;
      }
      case 'pi': {
        const [kode, alasan] = dasarData(`Mengirim hasil pemeriksaan terakhir ${kapan}.`);
        hasilBagian = bentuk(item, kode, alasan);
        break;
      }
      case 'server': {
        const [kode, alasan] = dasarData(`Meneruskan data ke JejakPangan; terakhir ${kapan}.`);
        hasilBagian = bentuk(
          item,
          kode,
          kode === 'diam' ? `Tidak ada data lewat sejak ${kapan}. Bisa karena pabrik tidak menggiling, atau server/jembatan mati.` : alasan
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
  // JejakPangan selalu "normal" selama halaman ini termuat, dan hopper hanya
  // menandai ada-tidaknya batch; keduanya bukan bukti alat sedang sehat.
  const alat = daftar.filter((b) => b.id !== 'jejakpangan' && b.id !== 'hopper');
  if (alat.some((b) => b.kode === 'normal')) return { nada: 'hijau', teks: 'Semua bagian yang dipantau bekerja normal.' };
  if (alat.some((b) => b.kode === 'menunggu')) return { nada: 'abu', teks: 'Menunggu alat mengirim hasil untuk batch yang sedang digiling.' };
  if (alat.some((b) => b.kode === 'diam')) return { nada: 'abu', teks: 'Alat sedang tidak mengirim data.' };
  return { nada: 'abu', teks: 'Alat belum pernah mengirim data ke JejakPangan.' };
}

// Bagian yang dipilih saat diagram pertama tampil: yang paling butuh perhatian,
// atau Raspberry Pi (otak alat) bila semuanya baik.
export function bagianAwal(bagian) {
  const urut = KOMPONEN.map((k) => bagian[k.id]).filter(Boolean);
  const terburuk = urut.reduce((a, b) => (URUT_KODE.indexOf(b.kode) < URUT_KODE.indexOf(a.kode) ? b : a), urut[0]);
  return terburuk && ['rusak', 'perhatian'].includes(terburuk.kode) ? terburuk.id : 'pi';
}
