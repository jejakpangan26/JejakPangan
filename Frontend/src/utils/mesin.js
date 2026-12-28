// Dua mesin giling (keputusan tim, 23 Desember 2026), sama dengan
// Backend/src/services/mesin.js. Admin Pabrik memilih sendiri mesinnya saat
// mendaftarkan batch -- tidak ada pilihan bawaan. Daftar ini cadangan bila
// GET /reference (`machines`) belum termuat.
export const MESIN_FALLBACK = [
  {
    id: 'mesin-pemutihan',
    label: 'Mesin pemutihan',
    millingType: 'sosoh_putih',
    millingTypeLabel: 'Beras putih (disosoh, komersial)',
    gradedBySni: true,
  },
  {
    id: 'mesin-tanpa-pemutihan',
    label: 'Mesin tanpa pemutihan',
    millingType: 'tanpa_sosoh',
    millingTypeLabel: 'Beras giling (tanpa pemutihan)',
    gradedBySni: false,
  },
];

// Penjelasan singkat di bawah tiap pilihan mesin pada form daftar batch.
export const KETERANGAN_MESIN = {
  sosoh_putih: 'Digiling lalu diputihkan. Mutunya dinilai dalam lima tingkat, acuannya SNI 6128.',
  tanpa_sosoh: 'Digiling tanpa diputihkan. Tidak diberi kelas SNI; hasil ukur tetap dicatat.',
};

export const LABEL_PENDEK = {
  sosoh_putih: 'Beras putih',
  tanpa_sosoh: 'Tanpa pemutihan',
};

/** Jenis beras sebuah batch dari respons API; batch lama = beras putih. */
export function jenisBatch(batch) {
  return batch?.millingType ?? batch?.product?.millingType ?? 'sosoh_putih';
}

export function labelJenis(batch) {
  return batch?.millingTypeLabel ?? batch?.product?.millingTypeLabel ?? MESIN_FALLBACK.find((m) => m.millingType === jenisBatch(batch))?.millingTypeLabel;
}

/** false bila batch memang tidak diberi kelas SNI (beras tanpa pemutihan). */
export function dinilaiSni(batch) {
  if (batch?.quality?.gradedBySni === false) return false;
  return jenisBatch(batch) !== 'tanpa_sosoh';
}

// Status setelah penggilingan selesai: beras tanpa pemutihan baru pantas
// disebut "Tanpa kelas SNI" setelah difinalisasi.
const SUDAH_DINILAI = ['iot_complete', 'on_chain_minted', 'distributed', 'burned'];

/** Teks kelas mutu untuk daftar batch, atau null bila belum ada yang ditampilkan. */
export function kelasDaftar(batch, labelKelas) {
  const kelas = batch?.quality?.qualityClass;
  if (kelas) return labelKelas(kelas);
  if (!dinilaiSni(batch) && SUDAH_DINILAI.includes(batch?.status)) return 'Tanpa kelas SNI';
  return null;
}
