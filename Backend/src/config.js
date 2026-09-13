import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { resolveSsl } from './db/ssl.js';

// .env selalu dibaca dari folder Backend/, bukan dari cwd. Tanpa ini,
// `node Backend/src/index.js` yang dijalankan dari root repo gagal dengan
// pesan "DATABASE_URL undefined" padahal file .env-nya ada.
const backendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
dotenv.config({ path: join(backendRoot, '.env') });

// Semua env divalidasi sekali saat boot. Kalau ada yang salah, proses berhenti
// dengan pesan jelas -- bukan meledak di tengah request tiga jam kemudian.
const schema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
  // 'auto' menyalakan SSL untuk host non-lokal (Supabase mewajibkannya) dan
  // mematikannya untuk Postgres lokal yang biasanya tanpa TLS.
  DATABASE_SSL: z.enum(['auto', 'true', 'false']).default('auto'),

  // Dipakai kalau nanti Supabase Storage atau Auth ikut dipakai. Kosong pun
  // tidak apa-apa -- Backend berbicara ke Postgres secara langsung, bukan
  // lewat PostgREST, karena kita butuh SQL mentah, transaksi, dan agregasi
  // JSONB yang tidak nyaman lewat REST.
  SUPABASE_URL: z.string().default(''),
  SUPABASE_SERVICE_KEY: z.string().default(''),

  AUTH_PROVIDER: z.enum(['phone_pin', 'wallet']).default('phone_pin'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET minimal 32 karakter'),
  JWT_EXPIRES_IN: z.string().default('24h'),

  IOT_API_KEY: z.string().min(8, 'IOT_API_KEY minimal 8 karakter'),

  CHAIN_MODE: z.enum(['simulated', 'polygon']).default('simulated'),
  CHAIN_RPC_URL: z.string().default(''),
  CHAIN_CONTRACT_ADDRESS: z.string().default(''),
  CHAIN_RECORDER_PRIVATE_KEY: z.string().default(''),

  PINATA_JWT: z.string().default(''),
  PINATA_GATEWAY: z.string().default('https://gateway.pinata.cloud'),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const detail = parsed.error.issues
    .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    .join('\n');
  console.error(`\nKonfigurasi .env belum benar:\n${detail}\n\nSalin Backend/.env.example ke Backend/.env lalu isi nilainya.\n`);
  process.exit(1);
}

const env = parsed.data;

export const config = {
  ...env,
  corsOrigins: env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  isProd: env.NODE_ENV === 'production',
  databaseSsl: resolveSsl(env.DATABASE_URL, env.DATABASE_SSL),
};

// Penjaga supaya mode simulasi tidak ikut terbawa ke produksi tanpa disadari.
if (config.isProd && config.CHAIN_MODE === 'simulated') {
  console.warn('[PERINGATAN] NODE_ENV=production tapi CHAIN_MODE=simulated - batch tidak ditulis ke blockchain sungguhan.');
}
