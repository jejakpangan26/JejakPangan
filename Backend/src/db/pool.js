import pg from 'pg';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

// Kolom DATE dikembalikan apa adanya sebagai 'YYYY-MM-DD', bukan diubah jadi
// objek Date.
//
// Tanpa ini, driver mengubah DATE menjadi Date JS di tengah malam waktu LOKAL,
// lalu JSON.stringify menyerialisasinya sebagai UTC. Di WIB (UTC+7) tanggal
// panen 2026-09-10 keluar sebagai "2026-09-09T17:00:00.000Z" -- mundur sehari
// di layar petani, dan ikut salah saat masuk hash blockchain.
//
// Tanggal panen tidak punya jam dan tidak punya zona waktu; memperlakukannya
// sebagai titik waktu memang keliru sejak awal.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.databaseSsl,
  // Supabase free tier membatasi jumlah koneksi. Lewat pooler, 10 koneksi
  // sudah cukup longgar untuk beban pilot (10-50 batch) dan menyisakan ruang
  // untuk koneksi lain seperti Dashboard dan migrasi.
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  logger.error({ err }, 'Koneksi pool Postgres bermasalah');
});

export const query = (text, params) => pool.query(text, params);

// Menjalankan beberapa perintah dalam satu transaksi. Dipakai di tempat yang
// tidak boleh setengah jadi -- misalnya commit batch: simpan hash, catat event,
// dan ubah status harus berhasil semua atau tidak sama sekali.
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
