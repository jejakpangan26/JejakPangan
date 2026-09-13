// Seed akun untuk pengembangan dan demo.
//
// HANYA untuk development. Skrip ini menolak jalan saat NODE_ENV=production,
// karena PIN-nya sama semua dan diketahui satu tim -- akun seperti ini tidak
// boleh sampai ada di server yang dipakai mitra.
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { resolveSsl } from '../src/db/ssl.js';

const backendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
dotenv.config({ path: join(backendRoot, '.env') });

if (process.env.NODE_ENV === 'production') {
  console.error('Seed tidak boleh dijalankan di production. Batal.');
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL belum diisi di Backend/.env');
  process.exit(1);
}

const PIN = '123456';

const USERS = [
  { phone: '081234567001', name: 'Budi Santoso',  role: 'farmer',      consent: true  },
  { phone: '081234567002', name: 'Siti Aminah',   role: 'farmer',      consent: false },
  { phone: '081234567003', name: 'CV Beras Jaya', role: 'distributor', consent: true  },
  { phone: '081234567004', name: 'Admin ITS',     role: 'admin',       consent: true  },
];

const client = new pg.Client({
  connectionString: url,
  ssl: resolveSsl(url, process.env.DATABASE_SSL),
  connectionTimeoutMillis: 15_000,
});

try {
  await client.connect();
} catch (err) {
  console.error(`Tidak bisa terhubung ke database: ${err.message}`);
  process.exit(1);
}

const pinHash = await bcrypt.hash(PIN, 10);

for (const u of USERS) {
  await client.query(
    `INSERT INTO users (phone, name, role, pin_hash, display_consent)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (phone) DO UPDATE
       SET name = EXCLUDED.name,
           role = EXCLUDED.role,
           pin_hash = EXCLUDED.pin_hash,
           display_consent = EXCLUDED.display_consent`,
    [u.phone, u.name, u.role, pinHash, u.consent]
  );
  console.log(`[ok] ${u.role.padEnd(11)} ${u.phone}  ${u.name}`);
}

const { rows } = await client.query(
  `SELECT metric_key, unit, is_active FROM metric_definitions ORDER BY metric_key`
);

console.log(`\nMetrik IoT terdaftar (${rows.length}):`);
for (const m of rows) {
  console.log(`  ${m.is_active ? '✓' : '·'} ${m.metric_key} (${m.unit})`);
}

console.log(`\nSemua akun memakai PIN ${PIN} — ganti sebelum dipakai mitra.`);
await client.end();
