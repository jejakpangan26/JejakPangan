// Bahasa admin untuk halaman Pemantauan Alat IoT (/admin/iot).
//
// Semua aturan "ini masalah apa, artinya apa, harus berbuat apa" dikumpulkan
// di sini supaya bisa diuji tanpa browser (iotMonitor.test.js). Data mentahnya
// dari GET /iot/monitor (Backend/src/services/iotMonitor.js) dan
// GET /metrics/definitions (nama, satuan, dan batas tiap parameter).

const SEHARI_MS = 24 * 60 * 60 * 1000;

// tingkat: bermasalah (merah) > perhatian (kuning) > info.
export const JENIS_MASALAH = {
  // ── Dari alat ─────────────────────────────────────────────────────────
  nilai_tidak_wajar: {
    judul: 'Angka dari alat tidak masuk akal',
    tingkat: 'bermasalah',
    arti: 'Alat mengirim angka di luar kemampuan ukur sensornya, misalnya kadar air 150%. Biasanya tanda sensor rusak atau salah kalibrasi. Datanya tidak dipakai.',
    tindakan: 'Lihat parameter yang angkanya tidak wajar di rincian, lalu minta tim IoT memeriksa atau mengkalibrasi sensor itu.',
  },
  hasil_tidak_valid: {
    judul: 'Data dari alat tidak bisa dibaca',
    tingkat: 'bermasalah',
    arti: 'Isi pesan dari alat tidak sesuai format yang disepakati (ada bagian yang hilang atau salah bentuk), jadi tidak bisa diproses.',
    tindakan: 'Teruskan rincian di bawah ke tim IoT. Biasanya terjadi setelah program di Raspberry Pi diubah.',
  },
  sensor_silent: {
    judul: 'Alat berhenti mengirim data',
    tingkat: 'bermasalah',
    arti: 'Ada batch yang sedang digiling, tetapi alat tidak mengirim data lebih lama dari batas waktu.',
    tindakan: 'Pastikan alat menyala dan tersambung ke Wi-Fi pabrik, dan jembatan RiceGrader berjalan.',
  },
  metric_anomaly: {
    judul: 'Mutu beras di luar batas normal',
    tingkat: 'perhatian',
    arti: 'Nilai yang diukur alat berada di luar batas normal mutu beras.',
    tindakan: 'Bila hanya terjadi pada satu batch, kemungkinan mutu berasnya memang kurang. Bila semua batch tiba-tiba sama, minta tim IoT memeriksa kalibrasi alat.',
  },
  weight_mismatch: {
    judul: 'Berat dari alat tidak cocok',
    tingkat: 'perhatian',
    arti: 'Berat yang ditimbang alat berbeda jauh dari berat yang diisi operator.',
    tindakan: 'Cocokkan dengan timbangan manual. Bila alat yang keliru, minta tim IoT mengkalibrasi timbangannya.',
  },
  iot_unavailable: {
    judul: 'Batch dinilai tanpa data alat',
    tingkat: 'perhatian',
    arti: 'Setelah operator menekan "Giling Selesai", hasil alat tidak datang sampai batas waktu, sehingga batch dinilai tanpa data alat.',
    tindakan: 'Periksa koneksi alat. Biasakan memeriksa sampel di RiceGrader sebelum menekan "Giling Selesai".',
  },
  late_iot_result: {
    judul: 'Hasil alat datang terlambat',
    tingkat: 'perhatian',
    arti: 'Hasil pemeriksaan baru datang setelah batch selesai dinilai, jadi tidak dipakai.',
    tindakan: 'Periksa koneksi internet di pabrik. Jalankan pemeriksaan sebelum menekan "Giling Selesai".',
  },
  tidak_ada_batch_aktif: {
    judul: 'Alat mengirim data saat tidak ada batch digiling',
    tingkat: 'perhatian',
    arti: 'Data sampai, tetapi saat itu tidak ada batch yang sedang digiling di alat ini, jadi data tidak dipakai.',
    tindakan: 'Daftarkan batch di aplikasi dulu, baru jalankan pemeriksaan di RiceGrader.',
  },
  batch_belum_dipilih: {
    judul: 'Data datang sebelum batch yang diukur dipilih',
    tingkat: 'perhatian',
    arti: 'Dua mesin sedang menggiling dan operator belum memilih batch yang diukur RiceGrader, jadi data tidak dipakai.',
    tindakan: 'Pilih batch di layar Antrean pabrik, lalu kirim sampel baru dari RiceGrader.',
  },
  batch_tidak_ditemukan: {
    judul: 'Data menyebut batch yang tidak ada',
    tingkat: 'perhatian',
    arti: 'Alat menyebut nomor batch yang tidak terdaftar di JejakPangan.',
    tindakan: 'Minta tim IoT memeriksa nomor batch yang dikirim alat.',
  },
  di_luar_jendela_giling: {
    judul: 'Waktu data di luar jam penggilingan',
    tingkat: 'perhatian',
    arti: 'Waktu pengukuran yang dikirim alat tidak berada di dalam jam batch itu digiling.',
    tindakan: 'Minta tim IoT memastikan jam di Raspberry Pi sinkron otomatis dari internet.',
  },
  // ── Data dan batch (bukan dari alat) ──────────────────────────────────
  hash_mismatch: {
    judul: 'Data batch berubah setelah dicatat',
    tingkat: 'bermasalah',
    arti: 'Data batch di database tidak lagi cocok dengan sidik data yang tercatat di blockchain. Bisa jadi ada yang mengubah data.',
    tindakan: 'Jangan ubah data batch. Laporkan ke tim backend untuk diselidiki.',
  },
  commit_failed: {
    judul: 'Gagal mencatat ke blockchain',
    tingkat: 'bermasalah',
    arti: 'Batch sudah dinilai, tetapi pencatatannya ke blockchain gagal.',
    tindakan: 'Coba lagi dari halaman batch. Bila terus gagal, laporkan ke tim backend.',
  },
  quality_incomplete: {
    judul: 'Data mutu belum lengkap',
    tingkat: 'perhatian',
    arti: 'Ada parameter mutu yang belum diisi, jadi batch belum bisa dinilai.',
    tindakan: 'Isi parameter yang kurang di halaman batch. Benda asing diisi manual bila tidak dikirim RiceGrader.',
  },
  // ── Scan QR tidak wajar (Backend/src/services/scanAnomali.js) ─────────
  scan_rejected_batch: {
    judul: 'QR batch yang ditolak masih dipindai',
    tingkat: 'bermasalah',
    arti: 'Konsumen memindai QR batch yang sudah ditolak. Kemasan yang seharusnya ditarik kemungkinan masih dijual.',
    tindakan: 'Hubungi distributor batch ini dan pastikan semua kemasannya sudah ditarik dari peredaran.',
  },
  scan_excess: {
    judul: 'QR dipindai jauh lebih sering dari jumlah kemasan',
    tingkat: 'bermasalah',
    arti: 'Jumlah pemindaian QR batch ini sudah jauh melebihi jumlah kemasannya. Label kemungkinan disalin dan ditempel di kemasan lain.',
    tindakan: 'Cek ke distributor dan pasar tempat batch ini dijual. Bila ditemukan kemasan palsu, laporkan dan pertimbangkan burn batch ini.',
  },
  scan_burst: {
    judul: 'Lonjakan pemindaian dalam waktu singkat',
    tingkat: 'perhatian',
    arti: 'QR batch ini dipindai berkali-kali dalam beberapa menit. Bisa karena acara promosi, tetapi bisa juga pemindaian massal oleh mesin atau uji salinan label.',
    tindakan: 'Bila tidak ada acara atau promosi untuk batch ini, pantau terus. Bila berulang, cek peredaran kemasannya.',
  },
  batch_rejected: {
    judul: 'Batch ditolak',
    tingkat: 'info',
    arti: 'Batch tidak lolos penilaian mutu atau dibatalkan.',
    tindakan: 'Lihat alasannya di halaman batch.',
  },
};
// Alasan yang sama dengan nama berbeda di jalur reading.
JENIS_MASALAH.metrik_tidak_valid = JENIS_MASALAH.nilai_tidak_wajar;
JENIS_MASALAH.payload_tidak_valid = JENIS_MASALAH.hasil_tidak_valid;
JENIS_MASALAH.batch_sudah_final = JENIS_MASALAH.late_iot_result;

const LAINNYA = {
  judul: 'Kejadian lain',
  tingkat: 'perhatian',
  arti: 'Sistem mencatat kejadian yang perlu dilihat.',
  tindakan: 'Lihat rinciannya, lalu teruskan ke tim terkait bila perlu.',
};

const PETUNJUK_METRIK = {
  moistureContentPct: 'Beras terlalu basah mudah berjamur dan apek; perlu dikeringkan lagi.',
  headRicePct: 'Banyak beras patah saat digiling; periksa setelan mesin giling.',
  brokenGrainPct: 'Butir patah tinggi; periksa setelan mesin giling atau kadar air gabah.',
  menirPct: 'Banyak beras hancur menjadi menir; periksa setelan mesin giling.',
  foreignMatterPct: 'Ada kotoran atau benda asing; periksa proses pembersihan.',
  temperatureC: 'Suhu gudang di luar batas aman penyimpanan.',
  humidityPct: 'Kelembapan gudang di luar batas aman penyimpanan.',
};

const URUT_TINGKAT = { bermasalah: 3, perhatian: 2, info: 1 };

export function jenisMasalah(masalah) {
  return JENIS_MASALAH[masalah?.type] ?? LAINNYA;
}

// iot_results.note -> jenis masalah ("ditolak: ..." = nilai di luar rentang sensor).
export function jenisDariCatatan(note) {
  if (!note) return null;
  return note.startsWith('ditolak:') ? 'nilai_tidak_wajar' : note;
}

// Alert dianggap selesai setelah ditandai admin. Data yang ditolak tidak bisa
// ditandai, jadi dihitung aktif selama 24 jam sejak terjadi.
export function masalahAktif(masalah, now = Date.now()) {
  if (masalah.source === 'alert') return !masalah.acknowledgedAt;
  return now - new Date(masalah.at).getTime() < SEHARI_MS;
}

export function relatif(iso, now = Date.now()) {
  if (!iso) return 'belum pernah';
  const detik = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (detik < 60) return 'baru saja';
  if (detik < 3600) return `${Math.floor(detik / 60)} menit lalu`;
  if (detik < 86400) return `${Math.floor(detik / 3600)} jam lalu`;
  return `${Math.floor(detik / 86400)} hari lalu`;
}

// Status satu alat dalam bahasa admin. nada: merah | kuning | hijau | abu.
// RiceGrader hanya mengirim data per sampel (tanpa sinyal "online"), jadi
// status tidak memakai online/offline, melainkan kapan data terakhir datang.
export function statusAlat(alat, masalah, now = Date.now()) {
  const aktif = masalah.filter((m) => m.deviceId === alat.deviceId && masalahAktif(m, now));
  const terberat = aktif.reduce((n, m) => Math.max(n, URUT_TINGKAT[jenisMasalah(m).tingkat] ?? 0), 0);
  const ringkas = aktif.length ? `${jenisMasalah(aktif[0]).judul}${aktif.length > 1 ? ` (+${aktif.length - 1} lainnya)` : ''}` : '';

  if (terberat === URUT_TINGKAT.bermasalah) return { kode: 'bermasalah', label: 'Bermasalah', nada: 'merah', alasan: ringkas };
  if (terberat === URUT_TINGKAT.perhatian) return { kode: 'perlu_dicek', label: 'Perlu dicek', nada: 'kuning', alasan: ringkas };

  const terakhir = alat.lastSeenAt ? new Date(alat.lastSeenAt).getTime() : null;
  const batch = alat.activeBatch;
  if (batch && (terakhir === null || terakhir < new Date(batch.millingStartedAt).getTime())) {
    return {
      kode: 'menunggu',
      label: 'Menunggu hasil',
      nada: 'abu',
      alasan: `Batch #${batch.tokenId} sedang digiling sejak ${relatif(batch.millingStartedAt, now)}; alat belum mengirim hasil untuknya.`,
    };
  }
  if (terakhir === null) {
    return {
      kode: 'belum',
      label: 'Belum pernah terhubung',
      nada: 'abu',
      alasan: alat.isMillDevice ? 'Alat penggilingan ini belum pernah mengirim data ke JejakPangan.' : 'Alat ini belum pernah mengirim data.',
    };
  }
  if (now - terakhir < SEHARI_MS) {
    return { kode: 'normal', label: 'Normal', nada: 'hijau', alasan: `Data terakhir ${relatif(alat.lastSeenAt, now)}, tanpa masalah.` };
  }
  return { kode: 'diam', label: 'Tidak ada kabar', nada: 'abu', alasan: `Terakhir mengirim data ${relatif(alat.lastSeenAt, now)}.` };
}

// Urutan daftar alat: yang paling perlu dilihat di atas. Urutan dari Backend
// (alat penggilingan dulu, lalu ID) dipertahankan untuk status yang sama.
const URUT_STATUS = ['bermasalah', 'perlu_dicek', 'menunggu', 'normal', 'belum', 'diam'];

export function urutkanAlat(daftarAlat = [], masalah = [], now = Date.now()) {
  return daftarAlat
    .map((alat) => ({ alat, status: statusAlat(alat, masalah, now) }))
    .sort((a, b) => URUT_STATUS.indexOf(a.status.kode) - URUT_STATUS.indexOf(b.status.kode));
}

// Isi "Daftar alat" di Monitoring IoT. Bila melebihi `maks`, yang dipertahankan
// adalah yang paling perlu dilihat dan alat yang sedang dibuka. Tampilnya selalu
// urut nama, supaya baris tidak berpindah saat status berubah.
export function alatTampil(urut = [], terpilih = null, maks = Infinity) {
  const isi = urut.slice(0, maks);
  const dibuka = urut.find((u) => u.alat.deviceId === terpilih);
  if (dibuka && !isi.includes(dibuka)) isi.splice(-1, 1, dibuka);
  const nama = (u) => u.alat.label || u.alat.deviceId;
  return isi.sort((a, b) => nama(a).localeCompare(nama(b), 'id', { numeric: true }));
}

// Nama alat dalam satu kelompok masalah: "a", "a dan b", "a, b, dan 2 alat lain".
export function sebutNamaAlat(item = []) {
  const nama = [...new Set(item.map((m) => m.deviceId).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  if (nama.length <= 2) return nama.join(' dan ');
  return `${nama[0]}, ${nama[1]}, dan ${nama.length - 2} alat lain`;
}

// Satu kalimat di bawah judul Monitoring IoT, dari hasil ringkasSemua().
export function kalimatRingkas(r) {
  if (!r.total) return 'Belum ada alat terdaftar.';
  const bagian = [
    `${r.total} alat`,
    r.bermasalah ? `${r.bermasalah} bermasalah` : null,
    r.perluDicek ? `${r.perluDicek} perlu dicek` : null,
    r.masalahAktif ? `${r.masalahAktif} masalah belum ditangani` : 'tidak ada masalah',
  ].filter(Boolean);
  return `${bagian.join(', ')}.`;
}

export function ringkasSemua(daftarAlat, masalah, now = Date.now()) {
  const kode = daftarAlat.map((a) => statusAlat(a, masalah, now).kode);
  return {
    total: daftarAlat.length,
    aktifHariIni: daftarAlat.filter((a) => a.lastSeenAt && now - new Date(a.lastSeenAt).getTime() < SEHARI_MS).length,
    bermasalah: kode.filter((k) => k === 'bermasalah').length,
    perluDicek: kode.filter((k) => k === 'perlu_dicek').length,
    masalahAktif: masalah.filter((m) => masalahAktif(m, now)).length,
  };
}

// ── Parameter mutu ──────────────────────────────────────────────────────
const satuan = (unit) => (!unit ? '' : unit.startsWith('%') ? unit : ` ${unit}`);

export function formatNilai(nilai, def) {
  if (typeof nilai !== 'number' || !Number.isFinite(nilai)) return '-';
  return `${nilai.toLocaleString('id-ID', { maximumFractionDigits: def?.decimals ?? 2 })}${satuan(def?.unit)}`;
}

export function batasNormal(def) {
  const { min, max } = def?.anomalyRange ?? {};
  const f = (v) => formatNilai(v, def);
  if (min != null && max != null) return `${f(min)} sampai ${f(max)}`;
  if (max != null) return `maksimal ${f(max)}`;
  if (min != null) return `minimal ${f(min)}`;
  return '-';
}

// Membaca satu nilai terhadap batas sah sensor (validRange) dan batas normal mutu (anomalyRange).
export function bacaMetrik(nilai, def) {
  if (typeof nilai !== 'number' || !Number.isFinite(nilai)) return { status: 'kosong', label: 'Tidak diukur alat', nada: 'abu' };
  const sah = def?.validRange ?? {};
  if ((sah.min != null && nilai < sah.min) || (sah.max != null && nilai > sah.max)) {
    return { status: 'tidak_wajar', label: 'Tidak wajar, kemungkinan sensor rusak', nada: 'merah' };
  }
  const normal = def?.anomalyRange ?? {};
  if (normal.max != null && nilai > normal.max) {
    return { status: 'tinggi', label: 'Di atas batas normal', nada: 'kuning', petunjuk: PETUNJUK_METRIK[def?.key] ?? null };
  }
  if (normal.min != null && nilai < normal.min) {
    return { status: 'rendah', label: 'Di bawah batas normal', nada: 'kuning', petunjuk: PETUNJUK_METRIK[def?.key] ?? null };
  }
  return { status: 'normal', label: 'Normal', nada: 'hijau' };
}

export function petunjukMetrik(key) {
  return PETUNJUK_METRIK[key] ?? null;
}

// Kalimat rincian di bawah judul masalah.
export function rincianMasalah(masalah, defs) {
  const def = defs.find((d) => d.key === masalah.metricKey);
  if (masalah.type === 'metric_anomaly' && def && typeof masalah.actualValue === 'number') {
    const petunjuk = petunjukMetrik(def.key);
    return [`${def.label} terukur ${formatNilai(masalah.actualValue, def)} (batas normal ${batasNormal(def)}).`, ...(petunjuk ? [petunjuk] : [])];
  }
  if (masalah.type === 'nilai_tidak_wajar' || masalah.type === 'metrik_tidak_valid') {
    const salah = nilaiTidakWajar(masalah.metrics, defs).map((x) => `${x.label} ${x.teks}, padahal sensor hanya bisa mengukur ${x.rentang}.`);
    if (salah.length) return salah;
  }
  if (masalah.source === 'orphan') return masalah.details?.length ? masalah.details.map((d) => `Untuk tim IoT: ${d}`) : [];
  if (masalah.source === 'alert' && masalah.message) return [masalah.message];
  return [];
}

// Parameter yang angkanya di luar kemampuan ukur sensor, untuk rincian masalah "nilai_tidak_wajar".
export function nilaiTidakWajar(metrics, defs) {
  return Object.entries(metrics ?? {})
    .map(([key, nilai]) => ({ def: defs.find((d) => d.key === key), nilai: Number(nilai), key }))
    .filter(({ def, nilai }) => def && bacaMetrik(nilai, def).status === 'tidak_wajar')
    .map(({ def, nilai, key }) => ({
      key,
      label: def.label,
      teks: formatNilai(nilai, def),
      rentang: `${formatNilai(def.validRange.min, def)} sampai ${formatNilai(def.validRange.max, def)}`,
    }));
}

// Label tingkat untuk ringkasan alert (Laporan QA, QA-02).
export const LABEL_TINGKAT = { bermasalah: 'Kritis', perhatian: 'Peringatan', info: 'Info' };

// Alert sejenis digabung menjadi satu kelompok dengan jumlah kejadian,
// diurutkan dari tingkat terberat lalu kejadian terbaru (Laporan QA, QA-02).
export function kelompokkanMasalah(daftar = []) {
  const grup = new Map();
  for (const m of daftar) {
    const jenis = jenisMasalah(m);
    const kunci = `${jenis.tingkat}:${jenis.judul}`;
    const g = grup.get(kunci) ?? { kunci, jenis, tingkat: jenis.tingkat, item: [], terbaru: null };
    g.item.push(m);
    if (!g.terbaru || new Date(m.at) > new Date(g.terbaru)) g.terbaru = m.at;
    grup.set(kunci, g);
  }
  for (const g of grup.values()) g.item.sort((a, b) => new Date(b.at) - new Date(a.at));
  return [...grup.values()].sort(
    (a, b) => (URUT_TINGKAT[b.tingkat] ?? 0) - (URUT_TINGKAT[a.tingkat] ?? 0) || new Date(b.terbaru) - new Date(a.terbaru)
  );
}

// Jumlah kejadian per tingkat, untuk ringkasan di atas daftar alert.
export function hitungPerTingkat(daftar = []) {
  const hasil = { bermasalah: 0, perhatian: 0, info: 0 };
  for (const m of daftar) {
    const t = jenisMasalah(m).tingkat;
    if (t in hasil) hasil[t] += 1;
  }
  return hasil;
}

// Jenis alert yang berasal dari alat; sama dengan ALERT_ALAT di
// Backend/src/services/iotMonitor.js.
const ALERT_ALAT = ['metric_anomaly', 'sensor_silent', 'weight_mismatch', 'late_iot_result', 'iot_unavailable'];

// Satu item GET /alerts -> bentuk `problems` GET /iot/monitor, supaya layar
// alert Admin Pabrik bisa memakai pengelompokan yang sama. GET /alerts dipakai
// karena hanya endpoint ini yang menyaring alert per Admin Pabrik.
export function alertKeMasalah(a) {
  return {
    id: `alert-${a.id}`,
    source: 'alert',
    type: a.alertType,
    fromDevice: ALERT_ALAT.includes(a.alertType),
    deviceId: null,
    batchId: a.batchId ?? null,
    tokenId: a.tokenId ?? null,
    nomorOperator: a.nomorOperator ?? null,
    metricKey: a.metricKey ?? null,
    actualValue: a.actualValue ?? null,
    thresholdValue: a.thresholdValue ?? null,
    message: a.message ?? null,
    at: a.createdAt,
    acknowledgedAt: a.acknowledgedAt ?? null,
    alertId: a.id,
  };
}
