// Kelas mutu SNI 6128:2020, dari kontrak-api.md bagian 3 (`services/quality.js:27-38`).
// Label persis sama dengan `QUALITY_CLASS_LABEL` di backend.
export const QUALITY_CLASS_LABEL = {
  Premium: 'Premium',
  MediumI: 'Medium I',
  MediumII: 'Medium II',
  BelowStandard: 'Di bawah standar',
};

export function getQualityClassLabel(qualityClass) {
  if (!qualityClass) return 'Tidak lengkap';
  return QUALITY_CLASS_LABEL[qualityClass] ?? qualityClass;
}

// 7 parameter mutu (kontrak-api.md bagian 3, `services/quality.js:15-23`).
// Dipakai sebagai cadangan (R2 user-flow.md: enum dari GET /reference,
// hardcode hanya cadangan) saat /reference belum termuat, dan sebagai
// urutan tetap untuk form isi mutu manual di L09.
export const QUALITY_PARAM_FALLBACK = [
  { key: 'moistureContentPct', label: 'Kadar air', unit: '%', decimals: 2 },
  { key: 'millingDegreePct', label: 'Derajat sosoh', unit: '%', decimals: 2 },
  { key: 'headRicePct', label: 'Butir kepala', unit: '%', decimals: 2 },
  { key: 'brokenGrainPct', label: 'Butir patah', unit: '%', decimals: 2 },
  { key: 'menirPct', label: 'Butir menir', unit: '%', decimals: 2 },
  { key: 'paddyGrainPer100g', label: 'Butir gabah', unit: 'butir/100g', decimals: 2 },
  { key: 'foreignMatterPct', label: 'Benda asing', unit: '%', decimals: 3 },
];

// user-flow.md R13 tidak mendefinisikan warna khusus per kelas mutu --
// hanya warna pill status batch yang dirinci per kelompok. Kelas mutu
// dipakai gaya "pill netral" yang memang didefinisikan di tabel "Pemakaian
// per elemen": latar Hijau muda, teks Hijau tua. Kalau nanti dibutuhkan
// pembedaan warna per kelas (mis. BelowStandard ditonjolkan), tambahkan di
// sini dan catat perubahannya di keputusan.md bagian 9 -- jangan menebak di
// file ini.
export function getQualityClassStyle() {
  return {
    bg: 'bg-jp-hijau-muda',
    text: 'text-jp-hijau-tua',
    border: 'border-jp-hijau-garis',
  };
}
