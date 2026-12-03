// Runner migrasi sederhana: jalankan semua file .sql di db/migrations secara
// berurutan, catat yang sudah dijalankan, lewati yang sudah pernah.
//
// Sengaja tidak memakai library migrasi. Untuk pilot dengan satu database dan
// tim kecil, satu file 60 baris yang semua orang bisa baca lebih berguna
// daripada dependency dengan konvensi tersendiri.
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';
import { resolveSsl } from '../src/db/ssl.js';
import { bandingkanKodeUnit } from '../src/lib/urut.js';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, 'migrations');

// .env dibaca dari folder Backend/, bukan dari cwd -- supaya `npm run migrate`
// tetap benar dari mana pun dijalankan.
dotenv.config({ path: join(dirname(here), '.env'), quiet: true });

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL belum diisi. Salin Backend/.env.example ke Backend/.env lebih dulu.');
  process.exit(1);
}

const client = new pg.Client({
  connectionString: url,
  ssl: resolveSsl(url, process.env.DATABASE_SSL),
  connectionTimeoutMillis: 15_000,
});

try {
  await client.connect();
} catch (err) {
  console.error(`Tidak bisa terhubung ke Postgres: ${err.message}`);
  console.error('Pastikan Postgres jalan dan DATABASE_URL benar.');
  process.exit(1);
}

await client.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    filename   VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);

const { rows } = await client.query('SELECT filename FROM schema_migrations');
const applied = new Set(rows.map((r) => r.filename));

const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort(bandingkanKodeUnit);

let count = 0;
for (const file of files) {
  if (applied.has(file)) {
    console.log(`[lewat] ${file}`);
    continue;
  }

  const sql = await readFile(join(dir, file), 'utf8');

  // Tiap migrasi dalam satu transaksi: berhasil seluruhnya, atau tidak sama
  // sekali. Tidak ada database yang tertinggal setengah jadi.
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file]);
    await client.query('COMMIT');
    console.log(`[ok]    ${file}`);
    count += 1;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`[GAGAL] ${file}\n${err.message}`);
    await client.end();
    process.exit(1);
  }
}

console.log(count === 0 ? '\nDatabase sudah paling baru.' : `\n${count} migrasi dijalankan.`);
await client.end();
