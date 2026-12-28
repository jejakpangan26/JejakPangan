// Garis waktu perjalanan batch di halaman detail. Tahap diturunkan dari
// `status` dan `history[].eventType` (EVENT_LABEL di components/pabrik/detail/BagianLain.jsx); tidak
// ada data baru dari Backend.
export const LANGKAH = [
  { label: 'Didaftarkan', event: ['created'] },
  { label: 'Antre', event: ['queued'] },
  { label: 'Digiling', event: ['milling_started'] },
  { label: 'Uji mutu', event: ['iot_result', 'quality_input', 'graded', 'milling_finished'] },
  { label: 'Tercatat', event: ['committed'] },
  { label: 'Distributor', event: ['handoff'] },
];

// Batch uji berhenti di uji mutu: tidak dicatat dan tidak dikirim.
export const langkahUntuk = (batch) => (batch.isTest ? LANGKAH.slice(0, 4) : LANGKAH);

// selesaiSampai: indeks tahap terakhir yang sudah selesai.
// sedang: indeks tahap yang sedang berjalan (-1 bila tidak ada).
const MENURUT_STATUS = {
  draft: { selesaiSampai: 0, sedang: -1 },
  queued: { selesaiSampai: 0, sedang: 1 },
  milling: { selesaiSampai: 1, sedang: 2 },
  iot_complete: { selesaiSampai: 3, sedang: 4 },
  on_chain_minted: { selesaiSampai: 4, sedang: -1 },
  distributed: { selesaiSampai: 5, sedang: -1 },
};

export function hitungLangkah(batch) {
  const dariRiwayat = (batch.history ?? []).reduce((maks, h) => {
    const i = LANGKAH.findIndex((l) => l.event.includes(h.eventType));
    return Math.max(maks, i);
  }, 0);

  // Batch uji selesai di uji mutu: tidak ada pencatatan yang sedang berjalan.
  if (batch.isTest && batch.status === 'iot_complete') return { selesaiSampai: 3, sedang: -1, gagal: -1 };

  const dasar = MENURUT_STATUS[batch.status];
  if (dasar) {
    return { selesaiSampai: Math.max(dasar.selesaiSampai, dasar.sedang === -1 ? dariRiwayat : -1), sedang: dasar.sedang, gagal: -1 };
  }

  // rejected / burned: tahap tempat batch berhenti ditandai gagal.
  let gagal;
  const sumber = batch.rejection?.source;
  if (sumber === 'quality') gagal = 3;
  else if (sumber === 'distributor') gagal = 5;
  else gagal = Math.min(dariRiwayat + 1, LANGKAH.length - 1);
  return { selesaiSampai: Math.min(dariRiwayat, gagal - 1), sedang: -1, gagal };
}

// Panel "Yang perlu dilakukan" (components/pabrik/detail/PanelAksi.jsx)
// tampil bila ada salah satu aksi ini, atau batch sedang menunggu hasil IoT.
export function adaAksi(batch, actions) {
  return (
    ['finishMilling', 'cancel', 'inputQuality', 'commit', 'printQr', 'uploadPhotos'].some((a) => actions.includes(a)) ||
    (batch.status === 'milling' && Boolean(batch.timestamps?.finishRequestedAt))
  );
}
