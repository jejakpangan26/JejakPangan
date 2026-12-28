import { AppError } from './errors.js';

// Pengaman mode simulasi (29 Desember 2026).
//
// Backend di laptop biasanya memakai CHAIN_MODE=simulated, tetapi
// DATABASE_URL-nya bisa menunjuk database bersama yang juga dipakai situs asli.
// Tanpa pengaman ini, batch yang dicatat dari laptop (termasuk oleh worker
// latar, tanpa ada yang menekan tombol) akan berstatus "Tercatat di blockchain"
// di situs asli padahal tidak pernah ada di Polygon.
//
// Aturannya: pencatatan simulasi hanya boleh ke database di komputer sendiri.
// Test (NODE_ENV=test) dikecualikan karena membuat dan menghapus datanya sendiri.
// Modul ini tidak bergantung pada config.js supaya bisa diuji langsung.

const HOST_LOKAL = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function databaseLokal(url) {
  try {
    return HOST_LOKAL.has(new URL(url).hostname);
  } catch {
    // Alamat yang tidak terbaca dianggap bukan lokal: lebih aman menolak.
    return false;
  }
}

export function simulasiDiblokir({ CHAIN_MODE, NODE_ENV, DATABASE_URL }) {
  return CHAIN_MODE === 'simulated' && NODE_ENV !== 'test' && !databaseLokal(DATABASE_URL);
}

/** Dipanggil sebelum menulis apa pun untuk commit, serah terima, dan burn. */
export function tolakSimulasi(cfg) {
  if (!simulasiDiblokir(cfg)) return;
  throw new AppError(
    409,
    'CHAIN_SIMULATED_BLOCKED',
    'Backend ini memakai mode simulasi tetapi tersambung ke database bersama, jadi pencatatan ke blockchain ditolak. ' +
      'Lakukan dari situs asli, atau pakai database lokal untuk uji coba.'
  );
}
