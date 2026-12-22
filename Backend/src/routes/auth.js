import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { getProvider, issueToken, enabledProviders } from '../auth/index.js';
import { requireAuth } from '../middleware/auth.js';
import { ok, fail } from '../lib/response.js';
import { unauthorized } from '../lib/errors.js';
import { daftarDenganHp, daftarDenganWallet } from '../services/pendaftaran.js';
import { query } from '../db/pool.js';
import { logger } from '../lib/logger.js';

export const authRouter = Router();

// PIN 6 digit hanya punya sejuta kemungkinan. Tanpa pembatas, PIN seorang
// distributor bisa ditebak habis dalam hitungan jam.
const pembatasLogin = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) =>
    fail(res, 429, 'TOO_MANY_ATTEMPTS', 'Terlalu banyak percobaan masuk. Coba lagi 15 menit lagi.'),
});

// F-09: log aktivitas login per pengguna. Kegagalan juga dicatat -- justru
// itu yang dicari saat ada dugaan akun sedang ditebak.
async function catatLogin(req, { userId = null, method, success, identifier = null }) {
  await query(
    `INSERT INTO login_events (user_id, method, success, identifier, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      userId,
      method,
      success,
      identifier ? String(identifier).slice(0, 64) : null,
      req.ip ? String(req.ip).slice(0, 64) : null,
      req.get('user-agent') ? String(req.get('user-agent')).slice(0, 255) : null,
    ]
  ).catch((err) => logger.warn({ err }, 'Gagal mencatat login_events'));
}

// Dua pintu masuk terpisah (keputusan Hans, 22 Desember 2026):
// - 'umum'  (/login): Admin Pabrik dan distributor.
// - 'admin' (/admin/masuk): hanya Admin JejakPangan.
// Akun yang masuk lewat pintu yang salah dijawab PERSIS seperti kredensial
// salah (401, pesan sama), supaya /login tidak membocorkan bahwa sebuah akun
// adalah admin atau di mana pintu admin berada, dan /admin/masuk tidak
// membocorkan akun pabrik/distributor. Percobaannya tetap tercatat di audit
// login sebagai gagal.
const salahPintu = (portal, role) => (portal === 'admin') !== (role === 'admin');
const STATUS_PENDAFTARAN = ['ACCOUNT_PENDING', 'ACCOUNT_REJECTED'];

async function masuk(req, res, method, credentials, portal = 'umum') {
  const provider = getProvider(method);
  const identifier = credentials.phone ?? credentials.nonce;
  let user;
  try {
    user = await provider.authenticate(credentials);
  } catch (err) {
    await catatLogin(req, { method, success: false, identifier });
    // Status pendaftaran hanya dimiliki akun Admin Pabrik, jadi di pintu admin
    // dijawab sebagai kredensial salah juga.
    if (portal === 'admin' && STATUS_PENDAFTARAN.includes(err.code)) throw unauthorized(provider.PESAN_GAGAL);
    throw err;
  }

  if (salahPintu(portal, user.role)) {
    await catatLogin(req, { userId: user.userId, method, success: false, identifier: user.identifier });
    throw unauthorized(provider.PESAN_GAGAL);
  }

  await catatLogin(req, { userId: user.userId, method, success: true, identifier: user.identifier });
  const token = issueToken({ ...user, method });

  return ok(
    res,
    { token, user: { id: user.userId, name: user.name, role: user.role, loginMethod: method } },
    'Berhasil masuk'
  );
}

// Daftar metode login yang aktif, supaya halaman login tahu tombol mana yang
// perlu ditampilkan.
authRouter.get('/auth/methods', (_req, res) => ok(res, { methods: enabledProviders }));

// ─── HP + PIN (distributor, Admin Sistem) ──────────────────────────────
authRouter.post('/auth/login', pembatasLogin, async (req, res) => {
  const credentials = getProvider('phone_pin').parseCredentials(req.body);
  return masuk(req, res, 'phone_pin', credentials);
});

// ─── Wallet / Sign-In with Ethereum (Admin Pabrik) ─────────────────────
// Pintu khusus Admin JejakPangan (/admin/masuk). Hanya nomor HP + PIN.
authRouter.post('/auth/admin/login', pembatasLogin, async (req, res) => {
  const credentials = getProvider('phone_pin').parseCredentials(req.body);
  return masuk(req, res, 'phone_pin', credentials, 'admin');
});

// ─── Pendaftaran mandiri Admin Pabrik ──────────────────────────────────
// Akun berstatus 'pending' sampai disetujui Admin JejakPangan; tidak ada
// token yang diterbitkan di sini.
const pembatasDaftar = rateLimit({
  windowMs: 60 * 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) =>
    fail(res, 429, 'TOO_MANY_ATTEMPTS', 'Terlalu banyak pendaftaran dari jaringan ini. Coba lagi 1 jam lagi.'),
});

const PESAN_TERDAFTAR = 'Pendaftaran terkirim. Anda bisa masuk setelah disetujui Admin JejakPangan.';

// getProvider() menolak (403) bila metode ini dimatikan di AUTH_PROVIDERS.
authRouter.post('/auth/register/phone', pembatasDaftar, async (req, res) => {
  getProvider('phone_pin');
  return ok(res, await daftarDenganHp(req.body), PESAN_TERDAFTAR, 201);
});

authRouter.post('/auth/register/wallet', pembatasDaftar, async (req, res) => {
  getProvider('wallet');
  return ok(res, await daftarDenganWallet(req.body), PESAN_TERDAFTAR, 201);
});

authRouter.post('/auth/wallet/challenge', pembatasLogin, async (req, res) => {
  const challenge = await getProvider('wallet').createChallenge(req.body, { origin: req.get('origin') });
  return ok(
    res,
    challenge,
    'Tandatangani pesan ini dengan wallet Anda (personal_sign), lalu kirim ke /auth/wallet/verify.'
  );
});

authRouter.post('/auth/wallet/verify', pembatasLogin, async (req, res) => {
  const credentials = getProvider('wallet').parseCredentials(req.body);
  return masuk(req, res, 'wallet', credentials);
});

// ─── Perpanjang sesi ───────────────────────────────────────────────────
// Status akun dibaca ulang dari database: akun yang sudah dinonaktifkan
// admin tidak boleh bisa memperpanjang sesinya sendiri.
authRouter.post('/auth/refresh', requireAuth, async (req, res) => {
  const { rows } = await query(`SELECT id, name, role, is_active FROM users WHERE id = $1`, [req.user.id]);
  const user = rows[0];
  if (!user || !user.is_active) throw unauthorized('Akun tidak aktif. Silakan hubungi admin JejakPangan.');

  const token = issueToken({ userId: user.id, role: user.role, name: user.name, method: req.user.method });
  return ok(res, { token, user: { id: user.id, name: user.name, role: user.role, loginMethod: req.user.method } }, 'Sesi diperpanjang');
});

authRouter.get('/auth/me', requireAuth, (req, res) => {
  return ok(res, { user: req.user });
});
