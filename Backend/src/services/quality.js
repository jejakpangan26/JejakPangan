// Penentuan tingkat mutu beras dengan acuan SNI 6128:2020 (PRD v1.2 F-07).
//
// Backend adalah SATU-SATUNYA yang memberi kelas mutu. Gateway IoT hanya
// mengirim angka terukur; kelasnya dihitung di sini supaya aturan bisa
// diperbarui dengan satu deploy, bukan dengan mem-flash ulang perangkat di pabrik.
//
// Versi ruleset ikut disimpan per batch, sehingga kelas lama tetap bisa
// dijelaskan setelah aturannya diperbarui.

// v2 (14 Des 2026): butir gabah tidak lagi menjadi syarat kelas mutu --
// diganti jumlah butir beras yang diuji (keputusan tim). Batch lama tetap
// menyimpan 'sni-6128-2020' dan nilai butir gabahnya.
//
// v3 (28 Des 2026): derajat sosoh tidak dipakai lagi. Bersama butir gabah,
// parameter ini menjadi batasan masalah penelitian (alat ukurnya mahal, dana
// terbatas), walau SNI 6128:2020 mensyaratkannya.
//
// Lima tingkat (28 Des 2026, keputusan tim): batch di bawah SNI tidak lagi
// ditolak. Hasil ujinya tetap dicatat ke blockchain dengan tingkat mutunya.
export const RULESET_VERSION = 'jejakpangan-5-tingkat-v1';

// Alat boleh tetap mengirim nilainya, tapi Backend mengabaikannya: tidak
// divalidasi, disimpan, dinilai, maupun ditampilkan. Kolomnya tidak dihapus
// karena batch lama yang sudah tercatat di blockchain memakainya di hash v2
// (batch baru = 'N/A').
export const PARAM_TIDAK_DIPAKAI = ['millingDegreePct', 'paddyGrainPer100g'];

/** Salinan objek metrik tanpa parameter yang tidak dipakai. */
export function tanpaParamLama(metrics) {
  return Object.fromEntries(Object.entries(metrics ?? {}).filter(([k]) => !PARAM_TIDAK_DIPAKAI.includes(k)));
}

// Beras dari mesin tanpa pemutihan (23 Des 2026): SNI 6128:2020 mewajibkan
// derajat sosoh 100% di semua kelas, jadi beras ini tidak diberi kelas SNI
// (keputusan tim). Parameter terukur tetap dicatat.
export const RULESET_TANPA_SOSOH = 'tanpa-kelas-sni-v1';

// Urutan, kolom, dan jumlah desimal parameter mutu. Jumlah desimal di sini
// sama dengan skala NUMERIC kolomnya dan dengan format di hash v2 -- nilai
// yang dinilai, disimpan, dan di-hash selalu angka yang sama persis.
export const QUALITY_PARAMS = [
  { key: 'moistureContentPct', column: 'moisture_content_pct', decimals: 2, label: 'Kadar air', unit: '%' },
  { key: 'headRicePct', column: 'head_rice_pct', decimals: 2, label: 'Butir kepala', unit: '%' },
  { key: 'brokenGrainPct', column: 'broken_grain_pct', decimals: 2, label: 'Butir patah', unit: '%' },
  { key: 'menirPct', column: 'menir_pct', decimals: 2, label: 'Butir menir', unit: '%' },
  { key: 'foreignMatterPct', column: 'foreign_matter_pct', decimals: 3, label: 'Benda asing', unit: '%' },
];

export const QUALITY_KEYS = QUALITY_PARAMS.map((p) => p.key);

// Parameter ruleset lama. Hanya ditulis ke metadata IPFS bila batch sudah
// mengisinya, supaya metadata tetap cocok dengan hashInput-nya.
const LEGACY_PARAMS = [
  { key: 'millingDegreePct', column: 'milling_degree_pct', decimals: 2, label: 'Derajat sosoh', unit: '%' },
  { key: 'paddyGrainPer100g', column: 'paddy_grain_per_100g', decimals: 2, label: 'Butir gabah', unit: 'butir/100g' },
];

// Jumlah butir beras dalam sampel yang diuji (RiceGrader: total_grains).
// Keterangan ukuran sampel, BUKAN syarat kelas mutu: tidak ikut gradeBatch()
// dan tidak menahan finalisasi. Diisi dari IoT, atau manual bila IoT tidak
// mengirimnya.
export const SAMPLE_PARAM = {
  key: 'testedGrainCount',
  column: 'tested_grain_count',
  decimals: 0,
  label: 'Butir beras yang diuji',
  unit: 'butir',
};

// Tingkat tertinggi, "Standar SNI", disimpan sebagai kelas SNI-nya supaya
// Premium dan Medium tetap terbedakan. BelowStandard hanya ada di batch lama
// yang ditolak sebelum lima tingkat berlaku.
export const QUALITY_CLASS_LABEL = {
  Premium: 'Standar SNI (Premium)',
  MediumI: 'Standar SNI (Medium I)',
  MediumII: 'Standar SNI (Medium II)',
  CukupBaik: 'Cukup baik',
  Sedang: 'Sedang',
  Rendah: 'Rendah',
  SangatRendah: 'Sangat rendah',
  BelowStandard: 'Di bawah standar',
};

export const KELAS_SNI = ['Premium', 'MediumI', 'MediumII'];

const CLASSES = [
  { name: 'Premium', headRiceMin: 85, brokenMax: 14.5, menirMax: 0.5, foreignMax: 0.02 },
  { name: 'MediumI', headRiceMin: 80, brokenMax: 18, menirMax: 2, foreignMax: 0.05 },
  { name: 'MediumII', headRiceMin: 75, brokenMax: 22, menirMax: 5, foreignMax: 0.2 },
];

// Batas tiap parameter, dikirim lewat GET /reference supaya layar menampilkan
// batas yang sama dengan penilaian.
//   value  = batas SNI 6128:2020 paling longgar (syarat umum + kelas Medium II)
//   levels = batas tingkat Cukup baik, Sedang, Rendah; lewat dari itu Sangat rendah
//
// `levels` BUKAN bagian dari SNI, melainkan skala JejakPangan:
//   - butir patah 25 dan 40 mengikuti kelas medium dan submedium di Peraturan
//     Badan Pangan Nasional 2/2023 (di atas 40% = kelas "pecah");
//   - sisanya disesuaikan dengan sebaran sampel RiceGrader Desember 2026.
//     Tinjau lagi setelah sensor kadar air dan benda asing dikalibrasi.
const LONGGAR = CLASSES[CLASSES.length - 1];
export const BATAS_STANDAR = {
  moistureContentPct: { type: 'max', value: 14, levels: [16, 20, 26] },
  headRicePct: { type: 'min', value: LONGGAR.headRiceMin, levels: [60, 40, 20] },
  brokenGrainPct: { type: 'max', value: LONGGAR.brokenMax, levels: [25, 40, 60] },
  menirPct: { type: 'max', value: LONGGAR.menirMax, levels: [10, 25, 50] },
  foreignMatterPct: { type: 'max', value: LONGGAR.foreignMax, levels: [0.5, 1, 2] },
};

const TINGKAT_BAWAH_SNI = ['CukupBaik', 'Sedang', 'Rendah', 'SangatRendah'];

/** 0 = memenuhi batas SNI, 1 = Cukup baik, ... 4 = Sangat rendah. */
function tingkatParameter(key, nilai) {
  const { type, value, levels } = BATAS_STANDAR[key];
  const i = [value, ...levels].findIndex((batas) => (type === 'min' ? nilai >= batas : nilai <= batas));
  return i === -1 ? levels.length + 1 : i;
}

/**
 * Tingkat mutu batch, tanpa butir gabah dan derajat sosoh. Seperti di SNI,
 * semua syarat harus terpenuhi, jadi tingkatnya mengikuti parameter yang paling
 * rendah. Mengharapkan semua parameter terisi -- pemanggil wajib memastikan
 * kelengkapannya lewat gradeBatch().
 */
export function computeQualityClass(p) {
  const terendah = Math.max(...QUALITY_KEYS.map((k) => tingkatParameter(k, p[k])));
  if (terendah > 0) return TINGKAT_BAWAH_SNI[terendah - 1];

  return CLASSES.find(
    (c) =>
      p.headRicePct >= c.headRiceMin &&
      p.brokenGrainPct <= c.brokenMax &&
      p.menirPct <= c.menirMax &&
      p.foreignMatterPct <= c.foreignMax
  ).name;
}

const angka = (v) => (v === null || v === undefined ? null : Number(v));

/** Parameter mutu dari baris `batches` sebagai angka (NUMERIC datang sebagai string). */
export function readQualityParams(row) {
  const out = {};
  for (const p of QUALITY_PARAMS) out[p.key] = angka(row[p.column]);
  return out;
}

/** Jumlah butir beras yang diuji, atau null. */
export function readTestedGrainCount(row) {
  return angka(row[SAMPLE_PARAM.column]);
}

/** Parameter terisi yang ditulis ke metadata IPFS, termasuk parameter lama. */
export function metadataParams(row) {
  return [...QUALITY_PARAMS, ...LEGACY_PARAMS].filter((p) => angka(row[p.column]) !== null);
}

export function missingParams(params) {
  return QUALITY_KEYS.filter((k) => params[k] === null || params[k] === undefined);
}

// Parameter yang belum memenuhi batas SNI, dicatat di riwayat batch supaya
// petani dan operator tahu APA yang menurunkan tingkat mutunya.
function belumMemenuhiSni(p) {
  return QUALITY_KEYS.filter((key) => tingkatParameter(key, p[key]) > 0).map((key) => {
    const { type, value } = BATAS_STANDAR[key];
    return {
      param: key,
      label: QUALITY_PARAMS.find((q) => q.key === key).label,
      actual: p[key],
      requirement: `${type === 'min' ? 'minimal' : 'maksimal'} ${value}%`,
    };
  });
}

/**
 * @returns {{ qualityClass: string|null, rulesetVersion: string, complete: boolean,
 *             missing: string[], reasons: Array }}
 *   qualityClass null = parameter tidak lengkap, kelas tidak bisa ditentukan,
 *   atau beras tanpa pemutihan (tidak diberi kelas SNI).
 */
export function gradeBatch(params, millingType = 'sosoh_putih') {
  const missing = missingParams(params);
  if (millingType === 'tanpa_sosoh') {
    // Tidak ada kelas SNI: qualityClass selalu null. complete menandai semua
    // parameter wajib sudah terisi, sehingga batch boleh difinalisasi.
    return { qualityClass: null, rulesetVersion: RULESET_TANPA_SOSOH, complete: missing.length === 0, missing, reasons: [] };
  }
  if (missing.length > 0) {
    // Parameter yang tidak terukur tidak boleh dianggap lolos. Kamera mati
    // tidak boleh diam-diam menghasilkan Premium.
    return { qualityClass: null, rulesetVersion: RULESET_VERSION, complete: false, missing, reasons: [] };
  }

  return {
    qualityClass: computeQualityClass(params),
    rulesetVersion: RULESET_VERSION,
    complete: true,
    missing: [],
    reasons: belumMemenuhiSni(params),
  };
}
