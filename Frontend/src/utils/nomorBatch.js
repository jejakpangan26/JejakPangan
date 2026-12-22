// Nomor batch yang tampil ke Admin Pabrik: nomor urut per operator (mulai 1).
// tokenId tetap nomor global di QR, blockchain, dan hash. Batch lama tanpa
// nomorOperator memakai tokenId.
export function nomorBatch(batch) {
  return `#${batch?.nomorOperator ?? batch?.tokenId ?? '-'}`;
}

// Pemilik batch untuk Admin JejakPangan, mis. "Hans Bima · Batch #1".
// null bila data operator tidak ada (batch lama).
export function keteranganOperator(batch) {
  const op = batch?.operator;
  if (!op?.name) return null;
  const nomor = batch.nomorOperator ? ` · Batch #${batch.nomorOperator}` : '';
  return `${op.name}${nomor}`;
}

// Penggilingan tempat batch digiling: isian "Nama penggilingan" saat batch
// didaftarkan, atau nama penggilingan di akun operatornya. null bila keduanya kosong.
export function penggilinganBatch(batch) {
  return batch?.millName?.trim() || batch?.operator?.millName?.trim() || null;
}
