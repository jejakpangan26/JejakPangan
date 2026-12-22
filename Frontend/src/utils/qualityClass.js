// Kelas mutu SNI 6128:2020, dari kontrak-api.md bagian 3 (`services/quality.js:27-38`).
// Label persis sama dengan `QUALITY_CLASS_LABEL` di backend.
export const QUALITY_CLASS_LABEL = {
  Premium: 'Premium',
  MediumI: 'Medium I',
  MediumII: 'Medium II',
  BelowStandard: 'Di bawah standar',
};

// gradedBySni=false: beras tanpa pemutihan memang tidak diberi kelas SNI
// (utils/mesin.js), jadi bukan "tidak lengkap".
export function getQualityClassLabel(qualityClass, gradedBySni = true) {
  if (!qualityClass && gradedBySni === false) return 'Tanpa kelas SNI';
  if (!qualityClass) return 'Tidak lengkap';
  return QUALITY_CLASS_LABEL[qualityClass] ?? qualityClass;
}

// 6 parameter kelas mutu + butir beras yang diuji (`services/quality.js`,
// GET /reference `qualityParams`). Dipakai sebagai cadangan (R2 user-flow.md:
// enum dari GET /reference, hardcode hanya cadangan) saat /reference belum
// termuat, dan sebagai urutan tetap untuk form isi mutu manual di L09.
// graded=false: bukan syarat kelas mutu, hanya keterangan ukuran sampel.
export const QUALITY_PARAM_FALLBACK = [
  { key: 'moistureContentPct', label: 'Kadar air', unit: '%', decimals: 2, graded: true },
  { key: 'millingDegreePct', label: 'Derajat sosoh', unit: '%', decimals: 2, graded: true },
  { key: 'headRicePct', label: 'Butir kepala', unit: '%', decimals: 2, graded: true },
  { key: 'brokenGrainPct', label: 'Butir patah', unit: '%', decimals: 2, graded: true },
  { key: 'menirPct', label: 'Butir menir', unit: '%', decimals: 2, graded: true },
  { key: 'foreignMatterPct', label: 'Benda asing', unit: '%', decimals: 3, graded: true },
  { key: 'testedGrainCount', label: 'Butir beras yang diuji', unit: 'butir', decimals: 0, graded: false },
];

// Butir gabah dulu syarat kelas mutu (ruleset sni-6128-2020) dan sejak 14 Des
// 2026 tidak diisi lagi. Batch lama yang mengisinya tetap menampilkannya.
const PARAM_LAMA = [{ key: 'paddyGrainPer100g', label: 'Butir gabah', unit: 'butir/100g', decimals: 2, graded: false }];

/** Definisi parameter yang ditampilkan untuk satu batch. */
export function paramDefsUntuk(defs, params = {}) {
  const lama = PARAM_LAMA.filter((p) => params[p.key] !== undefined && params[p.key] !== null);
  return [...defs, ...lama];
}

// user-flow.md R13 tidak mendefinisikan warna khusus per kelas mutu --
// hanya warna pill status batch yang dirinci per kelompok. Kelas mutu
// dipakai gaya "pill netral" yang memang didefinisikan di tabel "Pemakaian
// per elemen": latar Hijau muda, teks Hijau tua. Kalau nanti dibutuhkan
// pembedaan warna per kelas (mis. BelowStandard ditonjolkan), tambahkan di
// sini dengan token palet (Frontend/README.md) -- jangan menebak di
// file ini.
export function getQualityClassStyle() {
  return {
    bg: 'bg-jp-hijau-muda',
    text: 'text-jp-hijau-tua',
    border: 'border-jp-hijau-garis',
  };
}
