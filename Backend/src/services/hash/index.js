import * as v1 from './v1.js';
import * as v2 from './v2.js';

// Registry versi hash. Batch lama tetap diverifikasi dengan versi yang dipakai
// saat dicatat -- itulah gunanya kolom `hash_version` di tabel batches.
// Menambah v3 nanti cukup mendaftarkannya di sini; v1 dan v2 tidak disentuh.
const VERSIONS = { '1': v1, '2': v2 };

export const CURRENT_HASH_VERSION = v2.HASH_VERSION;

export { v1, v2 };

export function getHasher(version = CURRENT_HASH_VERSION) {
  const impl = VERSIONS[String(version)];
  if (!impl) {
    throw new Error(`Versi hash '${version}' tidak dikenal. Versi tersedia: ${Object.keys(VERSIONS).join(', ')}`);
  }
  return impl;
}

/**
 * Hitung ulang hash sebuah batch dari baris DB, dengan versi yang tercatat
 * di baris itu. Dipakai verifikasi publik -- tidak pernah di-cache.
 *
 * `legacy` hanya untuk v1: rata-rata metrik dan jumlah desimalnya.
 */
export function hashFromRow(row, legacy = {}) {
  const version = String(row.hash_version);
  const hasher = getHasher(version);
  if (version === '1') {
    return hasher.computeHash(row, legacy.metrics ?? {}, { metricDecimals: legacy.decimals ?? {} });
  }
  return hasher.computeHash(hasher.inputFromRow(row));
}

export function verifyHash({ batch, metrics, expectedHash, options }) {
  const version = String(batch.hash_version ?? options?.hashVersion ?? CURRENT_HASH_VERSION);
  const { hash } = hashFromRow(
    { ...batch, hash_version: version },
    { metrics, decimals: options?.metricDecimals }
  );
  return { matches: hash === expectedHash, computed: hash, expected: expectedHash };
}
