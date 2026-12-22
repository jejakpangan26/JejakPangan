// Seed akun dan data petani untuk pengembangan dan demo.
//
// HANYA untuk development. Skrip ini menolak jalan saat NODE_ENV=production,
// karena PIN-nya sama semua dan kunci wallet demo diketahui publik -- akun
// seperti ini tidak boleh sampai ada di server yang dipakai mitra.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { resolveSsl } from '../src/db/ssl.js';

const backendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
dotenv.config({ path: join(backendRoot, '.env'), quiet: true });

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

// Wallet Admin Pabrik demo = akun #1 bawaan Hardhat. Kunci privatnya
// DIKETAHUI PUBLIK (tercetak di dokumentasi Hardhat), jadi aman dipakai untuk
// login uji coba di MetaMask, dan TIDAK BOLEH menerima dana sungguhan. Kuncinya
// dicetak `npx hardhat node` (akun #1); sengaja tidak ditulis di repo.
const WALLET_DEMO = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

const USERS = [
  { phone: '081234567004', wallet: null, name: 'Admin ITS', role: 'admin' },
  { phone: '081234567003', wallet: null, name: 'CV Beras Jaya', role: 'distributor' },
  { phone: null, wallet: WALLET_DEMO, name: 'Operator Penggilingan Demo', role: 'mill_operator' },
];

const FARMERS = [
  { contact: '081234567101', name: 'Pak Slamet (demo)', consent: true, lat: -7.1567, lng: 112.6561, region: '35.25.07', village: 'Desa Sukomulyo' },
  { contact: '081234567102', name: 'Bu Sri (demo)', consent: false, lat: -7.4478, lng: 112.7183, region: '35.15.01', village: 'Desa Kedungsolo' },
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
  const kunci = u.phone ? 'phone' : 'wallet_address';
  await client.query(
    `INSERT INTO users (phone, wallet_address, name, role, pin_hash, display_consent)
     VALUES ($1, $2, $3, $4, $5, FALSE)
     ON CONFLICT (${kunci}) DO UPDATE
       SET name = EXCLUDED.name, role = EXCLUDED.role, pin_hash = EXCLUDED.pin_hash, is_active = TRUE`,
    [u.phone, u.wallet, u.name, u.role, u.phone ? pinHash : null]
  );
  console.log(`[ok] ${u.role.padEnd(13)} ${u.phone ?? u.wallet}  ${u.name}`);
}

// Petani demo milik Admin Pabrik demo: setiap operator hanya melihat petani
// yang ia data sendiri.
const { rows: pemilik } = await client.query('SELECT id FROM users WHERE wallet_address = $1', [WALLET_DEMO]);
const operatorDemo = pemilik[0]?.id ?? null;

console.log('');
for (const f of FARMERS) {
  const ada = await client.query('SELECT farmer_id FROM farmers WHERE contact = $1', [f.contact]);
  if (ada.rows.length > 0) {
    await client.query('UPDATE farmers SET created_by = coalesce(created_by, $2) WHERE farmer_id = $1', [
      ada.rows[0].farmer_id,
      operatorDemo,
    ]);
    console.log(`[ada] petani   ${ada.rows[0].farmer_id}  ${f.name}`);
    continue;
  }
  const id = `PTN-${randomBytes(4).toString('hex').toUpperCase()}`;
  await client.query(
    `INSERT INTO farmers (farmer_id, farmer_name, contact, consent_recorded, consent_timestamp,
                          field_lat, field_lng, region_code, village_name, created_by)
     VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN now() END, $5, $6, $7, $8, $9)`,
    [id, f.name, f.contact, f.consent, f.lat, f.lng, f.region, f.village, operatorDemo]
  );
  console.log(`[ok] petani    ${id}  ${f.name}`);
}

const { rows } = await client.query(
  `SELECT metric_key, unit, is_active FROM metric_definitions WHERE is_active ORDER BY metric_key`
);
console.log(`\nMetrik IoT aktif (${rows.length}): ${rows.map((m) => m.metric_key).join(', ')}`);

console.log(`\nAkun HP memakai PIN ${PIN}. Admin Pabrik login dengan wallet demo ${WALLET_DEMO}.`);
console.log('Ganti semuanya sebelum dipakai mitra.');
await client.end();
