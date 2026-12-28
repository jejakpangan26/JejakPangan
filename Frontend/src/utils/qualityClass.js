import { formatNumber } from './format';

// Lima tingkat mutu (28 Des 2026). "Standar SNI" dirinci per kelas SNI 6128:2020;
// BelowStandard hanya ada di batch lama yang ditolak.
// Label persis sama dengan `QUALITY_CLASS_LABEL` di backend.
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

// gradedBySni=false: beras tanpa pemutihan memang tidak diberi kelas SNI
// (utils/mesin.js), jadi bukan "tidak lengkap".
export function getQualityClassLabel(qualityClass, gradedBySni = true) {
  if (!qualityClass && gradedBySni === false) return 'Tanpa kelas SNI';
  if (!qualityClass) return 'Tidak lengkap';
  return QUALITY_CLASS_LABEL[qualityClass] ?? qualityClass;
}

// 5 parameter kelas mutu + butir beras yang diuji (`services/quality.js`,
// GET /reference `qualityParams`). Dipakai sebagai cadangan (R2 user-flow.md:
// enum dari GET /reference, hardcode hanya cadangan) saat /reference belum
// termuat, dan sebagai urutan tetap untuk form isi mutu manual di L09.
// graded=false: bukan syarat kelas mutu, jadi tidak punya `standard`.
// Derajat sosoh dan butir gabah tidak dipakai (batasan masalah, 28 Des 2026).
export const QUALITY_PARAM_FALLBACK = [
  { key: 'moistureContentPct', label: 'Kadar air', unit: '%', decimals: 2, graded: true, standard: { type: 'max', value: 14, levels: [16, 20, 26] } },
  { key: 'headRicePct', label: 'Butir kepala', unit: '%', decimals: 2, graded: true, standard: { type: 'min', value: 75, levels: [60, 40, 20] } },
  { key: 'brokenGrainPct', label: 'Butir patah', unit: '%', decimals: 2, graded: true, standard: { type: 'max', value: 22, levels: [25, 40, 60] } },
  { key: 'menirPct', label: 'Butir menir', unit: '%', decimals: 2, graded: true, standard: { type: 'max', value: 5, levels: [10, 25, 50] } },
  { key: 'foreignMatterPct', label: 'Benda asing', unit: '%', decimals: 3, graded: true, standard: { type: 'max', value: 0.2, levels: [0.5, 1, 2] } },
  { key: 'testedGrainCount', label: 'Butir beras yang diuji', unit: 'butir', decimals: 0, graded: false },
];

// Tingkat per parameter, dari terbaik. Warna: hijau = memenuhi SNI, kuning =
// sedikit di bawahnya, merah = jauh di bawahnya.
export const TINGKAT_MUTU = [
  { label: 'Standar SNI', tingkat: 'aman' },
  { label: 'Cukup baik', tingkat: 'waspada' },
  { label: 'Sedang', tingkat: 'waspada' },
  { label: 'Rendah', tingkat: 'gagal' },
  { label: 'Sangat rendah', tingkat: 'gagal' },
];

const standarUntuk = (def) => {
  const cadangan = QUALITY_PARAM_FALLBACK.find((p) => p.key === def.key)?.standard;
  return def.standard?.levels ? def.standard : cadangan;
};

/**
 * Hasil ukur dibandingkan dengan batas SNI dan batas tingkat di bawahnya
 * (`standard` dari GET /reference). tingkat null = nilainya belum ada; hasil
 * null = parameter tanpa batas.
 */
export function bandingkanStandar(def, nilai) {
  const standar = standarUntuk(def);
  if (!standar) return null;
  const minimal = standar.type === 'min';
  const batas = `${minimal ? 'min.' : 'maks.'} ${formatNumber(standar.value, def.decimals ?? 2)} ${def.unit}`;
  if (nilai === undefined || nilai === null) return { batas, tingkat: null, label: null };

  const i = [standar.value, ...standar.levels].findIndex((b) => (minimal ? Number(nilai) >= b : Number(nilai) <= b));
  return { batas, ...TINGKAT_MUTU[i === -1 ? TINGKAT_MUTU.length - 1 : i] };
}

/**
 * Parameter yang belum memenuhi SNI, mis. "Kadar air 27,99% (maks. 14%)".
 * Dihitung dari hasil ukur, bukan dari `rejection.reason`, karena teks batch
 * lama masih menyebut derajat sosoh.
 */
export function parameterKurang(paramDefs, params) {
  return paramDefs.flatMap((def) => {
    const hasil = bandingkanStandar(def, params[def.key]);
    if (!hasil?.tingkat || hasil.tingkat === 'aman') return [];
    return [`${def.label} ${formatNumber(params[def.key], def.decimals ?? 2)} ${def.unit} (${hasil.batas})`];
  });
}

/** Batas satu parameter untuk kelima tingkat, untuk tabel penjelasan. */
export function batasTingkat(def) {
  const standar = standarUntuk(def);
  if (!standar) return null;
  const angka = (v) => formatNumber(v, def.decimals ?? 2);
  const [dalam, luar] = standar.type === 'min' ? ['≥', '<'] : ['≤', '>'];
  return [...[standar.value, ...standar.levels].map((b) => `${dalam} ${angka(b)}`), `${luar} ${angka(standar.levels.at(-1))}`];
}

const TINGKAT_KELAS = {
  Premium: 'aman',
  MediumI: 'aman',
  MediumII: 'aman',
  CukupBaik: 'waspada',
  Sedang: 'waspada',
  Rendah: 'gagal',
  SangatRendah: 'gagal',
  BelowStandard: 'gagal',
};

/** Tingkat warna untuk tingkat mutu batch, sejalan dengan tingkat parameternya. */
export function tingkatKelas(qualityClass) {
  return TINGKAT_KELAS[qualityClass] ?? null;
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
