import { conflict } from './errors.js';
import { databaseLokal } from './pengamanSimulasi.js';

// Batch uji (batches.is_test, migrasi 015): hanya untuk pengujian. Tidak pernah
// dicatat ke blockchain, tidak dihitung di ringkasan dan laporan, dan boleh
// dihapus Admin JejakPangan.

/**
 * Backend di laptop (development) yang tersambung ke database bersama: semua
 * batch yang didaftarkan darinya pasti batch uji. Tanpa tanda ini, worker di
 * situs asli akan mencatatnya ke Polygon. Database lokal tidak terpengaruh.
 */
export function selaluBatchUji({ NODE_ENV, DATABASE_URL }) {
  return NODE_ENV === 'development' && !databaseLokal(DATABASE_URL);
}

/** Dipanggil sebelum apa pun ditulis atau dikirim untuk pencatatan. */
export function tolakBatchUji(batch) {
  if (batch.is_test) throw conflict('Batch uji tidak dicatat ke blockchain.');
}
