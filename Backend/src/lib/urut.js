// Pembanding string per code unit UTF-16: hasilnya sama persis dengan
// Array.prototype.sort() tanpa argumen, tapi ditulis eksplisit.
//
// Sengaja BUKAN localeCompare: urutan kunci di hash kanonik
// (services/hash/canonical.js) dan nama berkas migrasi harus sama di setiap
// mesin, tidak bergantung pada locale. Mengganti pembanding ini mengubah hash
// batch yang sudah tercatat di blockchain.
export function bandingkanKodeUnit(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}
