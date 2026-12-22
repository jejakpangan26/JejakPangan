// Penentuan kelas mutu beras menurut SNI 6128:2020 (PRD v1.2 F-07).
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
export const RULESET_VERSION = 'sni-6128-2020-v2';

// Beras dari mesin tanpa pemutihan (23 Des 2026): SNI 6128:2020 mewajibkan
// derajat sosoh 100% di semua kelas, jadi beras ini tidak diberi kelas SNI
// (keputusan tim). Parameter terukur tetap dicatat; derajat sosoh tidak wajib.
export const RULESET_TANPA_SOSOH = 'tanpa-kelas-sni-v1';
const PARAM_TIDAK_WAJIB_TANPA_SOSOH = ['millingDegreePct'];

// Urutan, kolom, dan jumlah desimal parameter mutu. Jumlah desimal di sini
// sama dengan skala NUMERIC kolomnya dan dengan format di hash v2 -- nilai
// yang dinilai, disimpan, dan di-hash selalu angka yang sama persis.
export const QUALITY_PARAMS = [
  { key: 'moistureContentPct', column: 'moisture_content_pct', decimals: 2, label: 'Kadar air', unit: '%' },
  { key: 'millingDegreePct', column: 'milling_degree_pct', decimals: 2, label: 'Derajat sosoh', unit: '%' },
  { key: 'headRicePct', column: 'head_rice_pct', decimals: 2, label: 'Butir kepala', unit: '%' },
  { key: 'brokenGrainPct', column: 'broken_grain_pct', decimals: 2, label: 'Butir patah', unit: '%' },
  { key: 'menirPct', column: 'menir_pct', decimals: 2, label: 'Butir menir', unit: '%' },
  { key: 'foreignMatterPct', column: 'foreign_matter_pct', decimals: 3, label: 'Benda asing', unit: '%' },
];

export const QUALITY_KEYS = QUALITY_PARAMS.map((p) => p.key);

// Parameter ruleset lama. Hanya dibaca untuk batch yang sudah mengisinya,
// tidak lagi diisi, dinilai, atau ditampilkan sebagai kolom kosong.
export const LEGACY_PARAMS = [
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

export const QUALITY_CLASS_LABEL = {
  Premium: 'Premium',
  MediumI: 'Medium I',
  MediumII: 'Medium II',
  BelowStandard: 'Di bawah standar',
};

const CLASSES = [
  { name: 'Premium', headRiceMin: 85, brokenMax: 14.5, menirMax: 0.5, foreignMax: 0.02 },
  { name: 'MediumI', headRiceMin: 80, brokenMax: 18, menirMax: 2, foreignMax: 0.05 },
  { name: 'MediumII', headRiceMin: 75, brokenMax: 22, menirMax: 5, foreignMax: 0.2 },
];

/**
 * Fungsi dari PRD v1.2 tanpa syarat butir gabah (ruleset v2). Mengharapkan
 * keenam parameter terisi --
 * pemanggil wajib memastikan kelengkapannya lewat gradeBatch().
 */
export function computeQualityClass(p) {
  // Syarat umum yang berlaku di ketiga kelas (SNI 6128:2020)
  if (p.millingDegreePct < 100 || p.moistureContentPct > 14) return 'BelowStandard';

  for (const c of CLASSES) {
    if (
      p.headRicePct >= c.headRiceMin &&
      p.brokenGrainPct <= c.brokenMax &&
      p.menirPct <= c.menirMax &&
      p.foreignMatterPct <= c.foreignMax
    )
      return c.name;
  }
  return 'BelowStandard';
}

const angka = (v) => (v === null || v === undefined ? null : Number(v));

/**
 * Parameter mutu dari baris `batches` sebagai angka (NUMERIC datang sebagai
 * string). Parameter lama hanya disertakan kalau batch itu mengisinya.
 */
export function readQualityParams(row) {
  const out = {};
  for (const p of QUALITY_PARAMS) out[p.key] = angka(row[p.column]);
  for (const p of LEGACY_PARAMS) {
    const v = angka(row[p.column]);
    if (v !== null) out[p.key] = v;
  }
  return out;
}

/** Jumlah butir beras yang diuji, atau null. */
export function readTestedGrainCount(row) {
  return angka(row[SAMPLE_PARAM.column]);
}

/** Definisi parameter yang ditampilkan untuk satu batch (lama ikut kalau terisi). */
export function displayParams(row) {
  return [...QUALITY_PARAMS, ...LEGACY_PARAMS.filter((p) => angka(row[p.column]) !== null)];
}

/**
 * Hanya parameter ruleset berjalan; parameter lama tidak pernah dianggap kurang.
 * Untuk beras tanpa pemutihan, derajat sosoh tidak wajib.
 */
export function missingParams(params, millingType = 'sosoh_putih') {
  const wajib = millingType === 'tanpa_sosoh' ? QUALITY_KEYS.filter((k) => !PARAM_TIDAK_WAJIB_TANPA_SOSOH.includes(k)) : QUALITY_KEYS;
  return wajib.filter((k) => params[k] === null || params[k] === undefined);
}

// Alasan yang dibaca manusia untuk batch BelowStandard: dibandingkan dengan
// syarat umum dan kelas paling longgar (Medium II). Petani dan operator perlu
// tahu APA yang membuat batch tidak lolos, bukan sekadar kata "ditolak".
function alasanTidakLolos(p) {
  const loose = CLASSES[CLASSES.length - 1];
  const cek = [
    ['millingDegreePct', p.millingDegreePct >= 100, 'minimal 100%'],
    ['moistureContentPct', p.moistureContentPct <= 14, 'maksimal 14%'],
    ['headRicePct', p.headRicePct >= loose.headRiceMin, `minimal ${loose.headRiceMin}%`],
    ['brokenGrainPct', p.brokenGrainPct <= loose.brokenMax, `maksimal ${loose.brokenMax}%`],
    ['menirPct', p.menirPct <= loose.menirMax, `maksimal ${loose.menirMax}%`],
    ['foreignMatterPct', p.foreignMatterPct <= loose.foreignMax, `maksimal ${loose.foreignMax}%`],
  ];
  return cek
    .filter(([, lolos]) => !lolos)
    .map(([key, , syarat]) => {
      const def = QUALITY_PARAMS.find((q) => q.key === key);
      return { param: key, label: def.label, actual: p[key], requirement: syarat };
    });
}

/**
 * @returns {{ qualityClass: string|null, rulesetVersion: string, complete: boolean,
 *             missing: string[], reasons: Array }}
 *   qualityClass null = parameter tidak lengkap, kelas tidak bisa ditentukan,
 *   atau beras tanpa pemutihan (tidak diberi kelas SNI).
 */
export function gradeBatch(params, millingType = 'sosoh_putih') {
  const missing = missingParams(params, millingType);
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

  const qualityClass = computeQualityClass(params);
  return {
    qualityClass,
    rulesetVersion: RULESET_VERSION,
    complete: true,
    missing: [],
    reasons: qualityClass === 'BelowStandard' ? alasanTidakLolos(params) : [],
  };
}
