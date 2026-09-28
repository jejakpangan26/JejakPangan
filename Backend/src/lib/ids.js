import { randomBytes } from 'node:crypto';

// Alfabet Crockford base32: tanpa I, L, O, U supaya ID yang dibacakan lewat
// telepon atau ditulis tangan di buku pabrik tidak tertukar antara 0/O dan 1/I/L.
const ALFABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

function acak(panjang) {
  const bytes = randomBytes(panjang);
  let out = '';
  for (let i = 0; i < panjang; i += 1) out += ALFABET[bytes[i] & 31];
  return out;
}

/**
 * farmerId anonim (PRD v1.2), mis. 'PTN-7K2M9QXA'.
 *
 * Sengaja acak, bukan turunan nama atau nomor HP: farmerId ikut di-hash dan
 * dipublikasikan di metadata IPFS, jadi tidak boleh bisa ditebak balik ke orangnya.
 * 8 karakter base32 = 40 bit, cukup jauh dari tabrakan untuk skala pilot;
 * tabrakan yang tetap terjadi ditolak PRIMARY KEY dan dicoba ulang pemanggil.
 */
export function newFarmerId() {
  return `PTN-${acak(8)}`;
}

export function newNonce() {
  // EIP-4361 mensyaratkan nonce alfanumerik minimal 8 karakter.
  return acak(24);
}
