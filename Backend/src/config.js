import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { resolveSsl } from './db/ssl.js';
import { simulasiDiblokir } from './lib/pengamanSimulasi.js';
import { tanpaGarisMiringAkhir } from './lib/url.js';

// .env selalu dibaca dari folder Backend/, bukan dari cwd. Tanpa ini,
// `node Backend/src/index.js` yang dijalankan dari root repo gagal dengan
// pesan "DATABASE_URL undefined" padahal file .env-nya ada.
const backendRoot = dirname(dirname(fileURLToPath(import.meta.url)));
dotenv.config({ path: join(backendRoot, '.env'), quiet: true });

const bool = (fallback) =>
  z
    .enum(['true', 'false', '1', '0'])
    .default(fallback ? 'true' : 'false')
    .transform((v) => v === 'true' || v === '1');

// Semua env divalidasi sekali saat boot. Kalau ada yang salah, proses berhenti
// dengan pesan jelas -- bukan meledak di tengah request tiga jam kemudian.
const schema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGINS: z.string().default('http://localhost:5177'),
  // Di hosting dengan reverse proxy (Hostinger) isi 1. Lihat lib/trustProxy.js.
  TRUST_PROXY: z.string().default(''),
  // Hosting satu-aplikasi: path build Frontend (relatif ke root repo), mis.
  // Frontend/dist. Kosong = backend hanya API. Lihat lib/frontendStatic.js.
  FRONTEND_DIST: z.string().default(''),
  // Laporan QA, QA-01: true di staging.jejakpangan.com. Seluruh situs noindex
  // dan wajib HTTP Basic Auth STAGING_BASIC_AUTH ("user:password").
  STAGING: bool(false),
  STAGING_BASIC_AUTH: z.string().default(''),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL wajib diisi'),
  // 'auto' menyalakan SSL untuk host non-lokal (Supabase mewajibkannya) dan
  // mematikannya untuk Postgres lokal yang biasanya tanpa TLS.
  DATABASE_SSL: z.enum(['auto', 'true', 'false']).default('auto'),

  // Dipakai kalau nanti Supabase Storage atau Auth ikut dipakai. Kosong pun
  // tidak apa-apa -- Backend berbicara ke Postgres secara langsung.
  SUPABASE_URL: z.string().default(''),
  SUPABASE_SERVICE_KEY: z.string().default(''),

  // ── Auth ──────────────────────────────────────────────────────────────
  // Metode login yang aktif, dipisah koma. Admin Pabrik memakai wallet
  // (diagram v1.2), distributor dan Admin Sistem memakai HP + PIN.
  AUTH_PROVIDERS: z.string().default('phone_pin,wallet'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET minimal 32 karakter'),
  // Sesi maksimal 1 jam (keputusan Hans, 2026-11-28); Frontend juga membatasi.
  JWT_EXPIRES_IN: z.string().default('1h'),
  // Isi pesan Sign-In with Ethereum (EIP-4361). Domain dan URI harus sama
  // dengan origin Frontend -- wallet menampilkannya ke pengguna, dan wallet
  // modern memperingatkan kalau keduanya tidak cocok dengan situs yang membuka.
  SIWE_DOMAIN: z.string().default('localhost:5177'),
  SIWE_URI: z.string().default('http://localhost:5177'),
  SIWE_TTL_SEC: z.coerce.number().int().min(60).max(3600).default(300),

  // ── IoT ───────────────────────────────────────────────────────────────
  // Dipakai gateway yang mengirim lewat HTTP (jembatan MQTT) di header X-IoT-Key.
  IOT_API_KEY: z.string().min(8, 'IOT_API_KEY minimal 8 karakter'),
  // Kosong = MQTT mati; ingestion tetap jalan lewat HTTP.
  MQTT_URL: z.string().default(''),
  MQTT_USERNAME: z.string().default(''),
  MQTT_PASSWORD: z.string().default(''),
  MQTT_TOPIC_PREFIX: z.string().default('jejakpangan'),
  // Harus tetap dan unik per instance backend: dipakai broker untuk menyimpan
  // sesi persisten (pesan yang masuk saat backend restart tidak hilang).
  MQTT_CLIENT_ID: z.string().default('jejakpangan-backend'),
  // Pilot memakai satu mesin giling + satu gateway IoT.
  MILL_DEVICE_ID: z.string().default('gateway-01'),
  // PRD F-07 / AC-13: kalau hasil IoT tidak datang 5 menit setelah operator
  // menekan "Giling Selesai", batch diproses tanpa data IoT.
  IOT_RESULT_TIMEOUT_SEC: z.coerce.number().int().positive().default(300),
  // PRD F-08: tidak ada reading > 5 menit saat batch aktif = sensor mati.
  IOT_SILENCE_ALERT_SEC: z.coerce.number().int().positive().default(300),
  // PRD F-08: berat IoT beda > 10% dari berat input.
  WEIGHT_MISMATCH_PCT: z.coerce.number().positive().default(10),
  // Deteksi scan tidak wajar (services/scanAnomali.js). Batas awal, sesuaikan
  // setelah ada data scan nyata dari pilot.
  //   - total scan satu batch > jumlah kemasan x angka ini = label diduga disalin
  SCAN_MAKS_PER_KEMASAN: z.coerce.number().positive().default(5),
  //   - scan satu batch sebanyak ini dalam SCAN_LONJAKAN_MENIT = lonjakan
  SCAN_LONJAKAN_JUMLAH: z.coerce.number().int().min(2).default(20),
  SCAN_LONJAKAN_MENIT: z.coerce.number().int().positive().default(10),

  // ── Blockchain ────────────────────────────────────────────────────────
  CHAIN_MODE: z.enum(['simulated', 'polygon']).default('simulated'),
  CHAIN_ID: z.coerce.number().int().positive().default(80002),
  CHAIN_RPC_URL: z.string().default(''),
  CHAIN_CONTRACT_ADDRESS: z.string().default(''),
  CHAIN_RECORDER_PRIVATE_KEY: z.string().default(''),
  CHAIN_EXPLORER_URL: z.string().default('https://amoy.polygonscan.com'),
  // Polygon menolak transaksi dengan priority fee di bawah 25 gwei. Kosong =
  // otomatis 30 untuk Polygon (137 / 80002), 0 untuk jaringan lain.
  CHAIN_MIN_PRIORITY_GWEI: z.string().default(''),
  CHAIN_TX_TIMEOUT_SEC: z.coerce.number().int().positive().default(90),
  // Setelah uji mutu selesai, batch langsung dicatat ke blockchain (sequence
  // diagram v1.2). Matikan untuk mencatat manual lewat POST /batches/:id/commit.
  COMMIT_AUTO: bool(true),
  COMMIT_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),

  // ── IPFS (Pinata) ─────────────────────────────────────────────────────
  PINATA_JWT: z.string().default(''),
  PINATA_GATEWAY: z.string().default('https://gateway.pinata.cloud'),
  // Gateway khusus Pinata menolak request tanpa key. Hanya dipakai server
  // (GET /files/:cid), tidak pernah dikirim ke browser.
  PINATA_GATEWAY_KEY: z.string().default(''),

  // ── Verifikasi publik & QR ────────────────────────────────────────────
  // Isi QR: <PUBLIC_VERIFY_BASE_URL>/v/<kode acak> (PRD F-04).
  PUBLIC_VERIFY_BASE_URL: z.string().default('https://jejakpangan.id'),
  // Kosong = cache pembacaan blockchain di memori proses.
  REDIS_URL: z.string().default(''),
  VERIFY_CACHE_TTL_SEC: z.coerce.number().int().positive().default(300),

  // ── Nama wilayah dari koordinat (GET /geo/wilayah) ────────────────────
  // Server Nominatim untuk kecamatan & kel/desa. Kosong = dimatikan; kab/kota
  // tetap dicari dari Backend/data/indonesia-kabkota.json.
  GEOCODER_URL: z.string().default('https://nominatim.openstreetmap.org'),
  // Kebijakan Nominatim mewajibkan User-Agent yang mengenali aplikasi. Untuk
  // server pilot, tambahkan kontak tim, mis. "JejakPangan/0.1 (email-tim)".
  GEOCODER_USER_AGENT: z.string().default('JejakPangan/0.1'),

  // Pekerja latar (antrean, timeout IoT, retry commit). Dimatikan saat test.
  WORKERS_ENABLED: bool(true),
  WORKER_INTERVAL_SEC: z.coerce.number().int().positive().default(15),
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

if (env.STAGING && !/^[^:]+:.{8,}$/.test(env.STAGING_BASIC_AUTH)) {
  console.error('\nSTAGING=true wajib disertai STAGING_BASIC_AUTH berformat user:password (password minimal 8 karakter).\n');
  process.exit(1);
}

const PROVIDER_NAMES = ['phone_pin', 'wallet'];
const authProviders = env.AUTH_PROVIDERS.split(',').map((s) => s.trim()).filter(Boolean);
const tidakDikenal = authProviders.filter((p) => !PROVIDER_NAMES.includes(p));
if (authProviders.length === 0 || tidakDikenal.length > 0) {
  console.error(
    `\nAUTH_PROVIDERS berisi nilai yang tidak dikenal: ${tidakDikenal.join(', ') || '(kosong)'}. ` +
      `Pilihan: ${PROVIDER_NAMES.join(', ')}\n`
  );
  process.exit(1);
}

const isPolygonNetwork = [137, 80002].includes(env.CHAIN_ID);

export const config = {
  ...env,
  authProviders,
  corsOrigins: env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  isProd: env.NODE_ENV === 'production',
  databaseSsl: resolveSsl(env.DATABASE_URL, env.DATABASE_SSL),
  chainMinPriorityGwei:
    env.CHAIN_MIN_PRIORITY_GWEI === '' ? (isPolygonNetwork ? 30 : 0) : Number(env.CHAIN_MIN_PRIORITY_GWEI),
  publicVerifyBaseUrl: tanpaGarisMiringAkhir(env.PUBLIC_VERIFY_BASE_URL),
};

// Pencatatan simulasi ke database bersama ditolak (lib/pengamanSimulasi.js);
// diberi tahu sejak awal supaya tidak membingungkan saat uji coba.
if (simulasiDiblokir(config)) {
  console.warn(
    '[PERINGATAN] CHAIN_MODE=simulated dengan database bersama: pencatatan ke blockchain, serah terima, dan burn ' +
      'ditolak dari Backend ini. Pakai database lokal untuk uji coba penuh.'
  );
}
