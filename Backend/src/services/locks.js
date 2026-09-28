import { pool } from '../db/pool.js';
import { conflict } from '../lib/errors.js';

/**
 * Menjalankan fn sambil memegang kunci eksklusif untuk satu batch.
 *
 * Dipakai untuk pekerjaan yang melibatkan blockchain (commit, serah terima):
 * pekerjaan itu terlalu lama untuk dibungkus satu transaksi database, tapi
 * tetap tidak boleh berjalan dua kali bersamaan -- misalnya tombol "Catat ke
 * blockchain" ditekan tepat saat worker latar sedang mencoba ulang.
 *
 * Memakai advisory lock Postgres, jadi berlaku lintas proses juga. Aman di
 * Supabase Session pooler (port 5432); JANGAN pakai Transaction pooler (6543),
 * yang tidak menjamin satu sesi untuk satu klien.
 */
export async function withBatchLock(batchUuid, fn, { busyMessage } = {}) {
  const key = `jejakpangan:batch:${batchUuid}`;
  const client = await pool.connect();
  let dapat = false;
  let rusak = false;

  try {
    const { rows } = await client.query('SELECT pg_try_advisory_lock(hashtext($1)) AS ok', [key]);
    dapat = rows[0].ok;
    if (!dapat) {
      throw conflict(busyMessage ?? 'Batch ini sedang diproses. Coba lagi beberapa detik lagi.');
    }
    return await fn();
  } finally {
    if (dapat) {
      try {
        await client.query('SELECT pg_advisory_unlock(hashtext($1))', [key]);
      } catch {
        // Koneksi yang gagal melepas kunci tidak boleh kembali ke pool --
        // kuncinya akan ikut terbawa ke request lain. Buang koneksinya.
        rusak = true;
      }
    }
    client.release(rusak);
  }
}
