import * as v1 from './v1.js';

// Registry versi hash. Batch lama tetap diverifikasi dengan versi yang dipakai
// saat dicatat -- itulah gunanya kolom `hash_version` di tabel batches.
// Menambah v2 nanti cukup mendaftarkannya di sini; v1 tidak disentuh.
const VERSIONS = { '1': v1 };

export const CURRENT_HASH_VERSION = v1.HASH_VERSION;

export function getHasher(version = CURRENT_HASH_VERSION) {
  const impl = VERSIONS[String(version)];
  if (!impl) {
    throw new Error(`Versi hash '${version}' tidak dikenal. Versi tersedia: ${Object.keys(VERSIONS).join(', ')}`);
  }
  return impl;
}

export function computeHash(batch, metrics, options) {
  return getHasher(options?.hashVersion).computeHash(batch, metrics, options);
}

// Dipakai endpoint verifikasi: hitung ulang hash dari data DB saat ini, lalu
// bandingkan dengan yang tersimpan on-chain. Tidak pernah di-cache -- lihat
// butir no.18 dokumen review.
export function verifyHash({ batch, metrics, expectedHash, options }) {
  const { hash } = getHasher(batch.hash_version ?? options?.hashVersion).computeHash(batch, metrics, options);
  return { matches: hash === expectedHash, computed: hash, expected: expectedHash };
}
