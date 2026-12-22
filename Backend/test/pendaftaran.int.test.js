import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Wallet } from 'ethers';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { auth, bersihkan, dbSiap, PIN, siapkanAkun } from './helpers/fixtures.js';

// ═══════════════════════════════════════════════════════════════════════
// Pendaftaran mandiri Admin Pabrik dan dua pintu masuk (keputusan Hans,
// 22 Desember 2026):
// - Admin Pabrik mendaftar sendiri (HP + PIN atau wallet), status 'pending'
//   sampai disetujui Admin JejakPangan.
// - /auth/login untuk Admin Pabrik dan distributor; /auth/admin/login hanya
//   untuk Admin JejakPangan.
// Dilewati bila database tidak tersedia; semua data dihapus di afterAll.
// ═══════════════════════════════════════════════════════════════════════

const siap = await dbSiap();
const app = createApp();
const hpAcak = () => `0897${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
const DATA = { name: 'TEST Pendaftar', millName: 'TEST UD Padi Makmur', regency: 'Kabupaten Gresik' };

describe.skipIf(!siap)('pendaftaran Admin Pabrik dan pintu masuk', () => {
  let akun;
  const pendaftar = [];
  const alamatWallet = [];

  const daftarHp = (phone, extra = {}) =>
    request(app).post('/api/v1/auth/register/phone').send({ ...DATA, phone, pin: PIN, ...extra });
  const masuk = (phone) => request(app).post('/api/v1/auth/login').send({ phone, pin: PIN });
  const tinjau = (id, body, token = akun.tokens.admin) =>
    request(app).patch(`/api/v1/users/${id}/review`).set(auth(token)).send(body);

  beforeAll(async () => {
    akun = await siapkanAkun(app);
  });

  afterAll(async () => {
    if (pendaftar.length) await query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [pendaftar]);
    if (alamatWallet.length) await query(`DELETE FROM auth_challenges WHERE address = ANY($1)`, [alamatWallet]);
    if (akun) await bersihkan(akun);
    await pool.end();
  });

  describe('dua pintu masuk', () => {
    // Pintu salah dijawab persis seperti kredensial salah: tidak membocorkan
    // bahwa akun itu admin, atau di mana pintu admin berada.
    it('Admin JejakPangan di /auth/login dijawab sama dengan PIN salah', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({ phone: akun.phones.admin, pin: PIN });
      const salah = await request(app).post('/api/v1/auth/login').send({ phone: akun.phones.admin, pin: '000000' });
      expect(res.status).toBe(401);
      expect(res.body).toEqual(salah.body);
      expect(JSON.stringify(res.body)).not.toMatch(/admin/i);
    });

    it('POST /auth/admin/login menerima Admin JejakPangan', async () => {
      const res = await request(app).post('/api/v1/auth/admin/login').send({ phone: akun.phones.admin, pin: PIN });
      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe('admin');
    });

    it('POST /auth/admin/login menolak distributor seperti PIN salah', async () => {
      const salah = await request(app).post('/api/v1/auth/admin/login').send({ phone: '081299990000', pin: '000000' });
      const res = await request(app).post('/api/v1/auth/admin/login').send({ phone: akun.phones.distributor, pin: PIN });
      expect(res.status).toBe(401);
      expect(res.body).toEqual(salah.body);
    });

    it('POST /auth/admin/login tetap menjawab PIN salah sebagai 401, tanpa membocorkan peran', async () => {
      const res = await request(app).post('/api/v1/auth/admin/login').send({ phone: akun.phones.distributor, pin: '000000' });
      expect(res.status).toBe(401);
    });

    it('penolakan pintu salah tercatat di audit login', async () => {
      const { rows } = await query(
        `SELECT success FROM login_events WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [akun.ids.distributor]
      );
      expect(rows[0].success).toBe(false);
    });
  });

  describe('daftar dengan nomor HP', () => {
    let id;
    let phone;

    it('POST /auth/register/phone membuat akun Admin Pabrik berstatus menunggu', async () => {
      phone = hpAcak();
      const res = await daftarHp(phone);
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ ...DATA, status: 'pending', loginMethod: 'phone_pin' });
      expect(res.body.data.token).toBeUndefined();
      id = res.body.data.id;
      pendaftar.push(id);

      const { rows } = await query(`SELECT role, status FROM users WHERE id = $1`, [id]);
      expect(rows[0]).toEqual({ role: 'mill_operator', status: 'pending' });
    });

    it('pendaftar belum bisa masuk sebelum disetujui', async () => {
      const res = await masuk(phone);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ACCOUNT_PENDING');
    });

    it('pendaftar di pintu admin dijawab seperti PIN salah, bukan status pendaftaran', async () => {
      const res = await request(app).post('/api/v1/auth/admin/login').send({ phone, pin: PIN });
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Nomor HP atau PIN salah');
    });

    it('nomor yang sama tidak bisa mendaftar dua kali', async () => {
      const res = await daftarHp(phone);
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/menunggu persetujuan/);
    });

    it('nomor milik akun yang sudah ada ditolak', async () => {
      const res = await daftarHp(akun.phones.distributor);
      expect(res.status).toBe(409);
      expect(res.body.message).toMatch(/sudah terdaftar/);
    });

    it('data penggilingan wajib diisi', async () => {
      const res = await daftarHp(hpAcak(), { millName: '' });
      expect(res.status).toBe(400);
    });

    it('GET /users?status=pending menampilkan pendaftar dan jumlah yang menunggu', async () => {
      const res = await request(app).get('/api/v1/users?status=pending&limit=100').set(auth(akun.tokens.admin));
      expect(res.status).toBe(200);
      expect(res.body.data.items.find((u) => u.id === id)).toMatchObject({
        status: 'pending',
        millName: DATA.millName,
        regency: DATA.regency,
      });
      expect(res.body.data.pendingCount).toBeGreaterThanOrEqual(1);
    });

    it('PATCH /users/:id/review hanya untuk Admin JejakPangan', async () => {
      const res = await tinjau(id, { decision: 'approve' }, akun.tokens.operator);
      expect(res.status).toBe(403);
    });

    it('PATCH /users/:id/review menyetujui, lalu pendaftar bisa masuk ke /pabrik', async () => {
      const res = await tinjau(id, { decision: 'approve' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'approved', reviewedAt: expect.any(String) });

      const login = await masuk(phone);
      expect(login.status).toBe(200);
      expect(login.body.data.user.role).toBe('mill_operator');
    });

    it('pendaftaran yang sudah ditinjau tidak bisa ditinjau ulang', async () => {
      const res = await tinjau(id, { decision: 'reject', note: 'coba ubah' });
      expect(res.status).toBe(409);
    });

    it('PATCH /users/:id/review untuk id tak dikenal memberi 404', async () => {
      const res = await tinjau('00000000-0000-0000-0000-000000000000', { decision: 'approve' });
      expect(res.status).toBe(404);
    });
  });

  describe('penolakan dan daftar ulang', () => {
    let id;
    let phone;

    it('menolak wajib menyertakan alasan', async () => {
      phone = hpAcak();
      const res = await daftarHp(phone);
      id = res.body.data.id;
      pendaftar.push(id);
      const tolak = await tinjau(id, { decision: 'reject' });
      expect(tolak.status).toBe(400);
    });

    it('pendaftar yang ditolak mendapat pesan ditolak saat masuk', async () => {
      const tolak = await tinjau(id, { decision: 'reject', note: 'Data penggilingan tidak dapat diverifikasi' });
      expect(tolak.body.data).toMatchObject({ status: 'rejected', reviewNote: 'Data penggilingan tidak dapat diverifikasi' });
      const res = await masuk(phone);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ACCOUNT_REJECTED');
    });

    it('pendaftar yang ditolak boleh mendaftar ulang dengan nomor yang sama', async () => {
      const res = await daftarHp(phone, { millName: 'TEST UD Padi Makmur Jaya' });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ id, status: 'pending', millName: 'TEST UD Padi Makmur Jaya' });
    });
  });

  describe('daftar dengan wallet', () => {
    const w = Wallet.createRandom();

    const tandaTangan = async () => {
      alamatWallet.push(w.address.toLowerCase());
      const ch = await request(app).post('/api/v1/auth/wallet/challenge').send({ address: w.address });
      const signature = await w.signMessage(ch.body.data.message);
      return { nonce: ch.body.data.nonce, signature };
    };

    it('POST /auth/register/wallet membuat akun menunggu dari wallet yang terbukti', async () => {
      const res = await request(app).post('/api/v1/auth/register/wallet').send({ ...DATA, ...(await tandaTangan()) });
      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({ status: 'pending', loginMethod: 'wallet' });
      pendaftar.push(res.body.data.id);
    });

    it('tanda tangan dari wallet lain ditolak', async () => {
      const lain = Wallet.createRandom();
      const ch = await request(app).post('/api/v1/auth/wallet/challenge').send({ address: w.address });
      const palsu = await lain.signMessage(ch.body.data.message);
      const res = await request(app)
        .post('/api/v1/auth/register/wallet')
        .send({ ...DATA, nonce: ch.body.data.nonce, signature: palsu });
      expect(res.status).toBe(401);
    });

    it('wallet yang menunggu persetujuan belum bisa masuk', async () => {
      const res = await request(app).post('/api/v1/auth/wallet/verify').send(await tandaTangan());
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ACCOUNT_PENDING');
    });
  });
});
