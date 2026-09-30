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
