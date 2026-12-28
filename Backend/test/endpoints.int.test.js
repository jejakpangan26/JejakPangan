import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Wallet } from 'ethers';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { todayJakarta } from '../src/lib/dates.js';
import { auth, bersihkan, bersihkanSisaMesinUji, buatPetani, dbSiap, IOT, PIN, siapkanAkun } from './helpers/fixtures.js';

// ═══════════════════════════════════════════════════════════════════════
// Endpoint yang tidak dilalui alur utama (flow.int.test.js): manajemen akun,
// data petani, foto batch, status perangkat IoT, alert, dan laporan
// penolakan. Setiap endpoint diuji jalur suksesnya DAN penolakan aksesnya.
// test/cakupanEndpoint.test.js memastikan tidak ada endpoint tanpa test.
// Dilewati bila database tidak tersedia; semua data dihapus di afterAll.
// ═══════════════════════════════════════════════════════════════════════

const siap = await dbSiap();
const app = createApp();
const DEVICE = 'gateway-test';

const png = () =>
  Buffer.concat([
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'),
    Buffer.from(`uji-${Date.now()}-${Math.random()}`),
  ]);

const hpAcak = () => `0898${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

describe.skipIf(!siap)('endpoint di luar alur utama', () => {
  let akun;
  let farmerId;
  let tokenId;
  const userBaru = [];
  const alamatTantangan = [];

  beforeAll(async () => {
    await bersihkanSisaMesinUji();
    akun = await siapkanAkun(app);
    farmerId = await buatPetani(app, akun.tokens.operator);
    const b = await request(app)
      .post('/api/v1/batches')
      .set(auth(akun.tokens.operator))
      .send({ millingType: 'sosoh_putih', farmerId, riceVariety: 'IR64', harvestDate: todayJakarta(), weightKg: 250, packageSizeKg: 5 });
    if (b.status !== 201) throw new Error(`Gagal membuat batch: ${JSON.stringify(b.body)}`);
    tokenId = b.body.data.tokenId;
  });

  afterAll(async () => {
    if (userBaru.length) await query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userBaru]);
    if (alamatTantangan.length) await query(`DELETE FROM auth_challenges WHERE address = ANY($1)`, [alamatTantangan]);
    if (akun) await bersihkan(akun);
    await pool.end();
  });

  describe('auth', () => {
    it('GET /auth/methods menyebut metode login yang aktif, tanpa login', async () => {
      const res = await request(app).get('/api/v1/auth/methods');
      expect(res.status).toBe(200);
      expect(res.body.data.methods).toEqual(expect.arrayContaining(['phone_pin', 'wallet']));
    });

    it('POST /auth/wallet/challenge memberi pesan EIP-4361 dengan alamat checksum', async () => {
      const w = Wallet.createRandom();
      alamatTantangan.push(w.address.toLowerCase());
      const res = await request(app).post('/api/v1/auth/wallet/challenge').send({ address: w.address.toLowerCase() });
      expect(res.status).toBe(200);
      expect(res.body.data.message).toContain(w.address);
      expect(res.body.data.nonce).toEqual(expect.any(String));
    });

    it('POST /auth/wallet/challenge menolak alamat tidak valid', async () => {
      const res = await request(app).post('/api/v1/auth/wallet/challenge').send({ address: '0x123' });
      expect(res.status).toBe(400);
    });

    it('POST /auth/refresh memberi token baru yang berlaku', async () => {
      const res = await request(app).post('/api/v1/auth/refresh').set(auth(akun.tokens.distributor));
      expect(res.status).toBe(200);
      const me = await request(app).get('/api/v1/auth/me').set(auth(res.body.data.token));
      expect(me.body.data.user).toMatchObject({ id: akun.ids.distributor, role: 'distributor' });
    });

    it('POST /auth/refresh tanpa token ditolak', async () => {
      const res = await request(app).post('/api/v1/auth/refresh');
      expect(res.status).toBe(401);
    });
  });

  describe('manajemen akun (Admin Sistem)', () => {
    let idBaru;
    let phone;

    it('POST /users membuat akun distributor', async () => {
      phone = hpAcak();
      const res = await request(app)
        .post('/api/v1/users')
        .set(auth(akun.tokens.admin))
        .send({ name: 'TEST Distributor Baru', role: 'distributor', phone, pin: PIN });
      expect(res.status).toBe(201);
      idBaru = res.body.data.id;
      userBaru.push(idBaru);
      expect(res.body.data).toMatchObject({ name: 'TEST Distributor Baru', role: 'distributor' });
      expect(JSON.stringify(res.body.data)).not.toContain('pin_hash');
    });

    it('POST /users menolak nomor HP yang sudah dipakai', async () => {
      const res = await request(app)
        .post('/api/v1/users')
        .set(auth(akun.tokens.admin))
        .send({ name: 'TEST Kembar', role: 'distributor', phone, pin: PIN });
      expect(res.status).toBe(409);
    });

    it('POST /users membuat Admin Pabrik dengan nomor HP + PIN, langsung disetujui', async () => {
      const res = await request(app)
        .post('/api/v1/users')
        .set(auth(akun.tokens.admin))
        .send({ name: 'TEST Operator', role: 'mill_operator', phone: hpAcak(), pin: PIN });
      expect(res.status).toBe(201);
      userBaru.push(res.body.data.id);
      expect(res.body.data).toMatchObject({ role: 'mill_operator', status: 'approved' });
    });

    it('POST /users menolak akun tanpa nomor HP maupun wallet', async () => {
      const res = await request(app)
        .post('/api/v1/users')
        .set(auth(akun.tokens.admin))
        .send({ name: 'TEST Operator', role: 'mill_operator' });
      expect(res.status).toBe(400);
    });

    it('POST /users hanya untuk Admin Sistem', async () => {
      const res = await request(app)
        .post('/api/v1/users')
        .set(auth(akun.tokens.distributor))
        .send({ name: 'TEST Penyusup', role: 'admin', phone: hpAcak(), pin: PIN });
      expect(res.status).toBe(403);
    });

    it('PATCH /users/:id mengganti nama', async () => {
      const res = await request(app).patch(`/api/v1/users/${idBaru}`).set(auth(akun.tokens.admin)).send({ name: 'TEST Distributor Ganti' });
      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('TEST Distributor Ganti');
    });

    it('PATCH /users/:id menonaktifkan akun, dan sesinya tidak bisa diperpanjang', async () => {
      const login = await request(app).post('/api/v1/auth/login').send({ phone, pin: PIN });
      expect(login.status).toBe(200);

      const res = await request(app).patch(`/api/v1/users/${idBaru}`).set(auth(akun.tokens.admin)).send({ isActive: false });
      expect(res.body.data.isActive).toBe(false);

      const refresh = await request(app).post('/api/v1/auth/refresh').set(auth(login.body.data.token));
      expect(refresh.status).toBe(401);
    });

    it('PATCH /users/:id tidak bisa menonaktifkan akun sendiri', async () => {
      const res = await request(app).patch(`/api/v1/users/${akun.ids.admin}`).set(auth(akun.tokens.admin)).send({ isActive: false });
      expect(res.status).toBe(400);
    });

    it('PATCH /users/:id untuk id tak dikenal memberi 404', async () => {
      const res = await request(app).patch('/api/v1/users/bukan-uuid').set(auth(akun.tokens.admin)).send({ name: 'x' });
      expect(res.status).toBe(404);
    });

    it('PATCH /users/:id hanya untuk Admin Sistem', async () => {
      const res = await request(app).patch(`/api/v1/users/${idBaru}`).set(auth(akun.tokens.operator)).send({ name: 'x' });
      expect(res.status).toBe(403);
    });
  });

  describe('data petani', () => {
    it('POST /farmers menolak nomor HP yang salah format', async () => {
      const res = await request(app)
        .post('/api/v1/farmers')
        .set(auth(akun.tokens.operator))
        .send({ farmerName: 'TEST Salah', contact: '12345' });
      expect(res.status).toBe(400);
    });

    it('POST /farmers tidak boleh untuk distributor', async () => {
      const res = await request(app).post('/api/v1/farmers').set(auth(akun.tokens.distributor)).send({ farmerName: 'TEST' });
      expect(res.status).toBe(403);
    });

    it('GET /farmers/:farmerId mengembalikan data petani', async () => {
      const res = await request(app).get(`/api/v1/farmers/${farmerId}`).set(auth(akun.tokens.operator));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ farmerId, farmerName: 'TEST Pak Darmo', consentRecorded: true });
    });

    it('GET /farmers/:farmerId tidak boleh untuk distributor (data pribadi)', async () => {
      const res = await request(app).get(`/api/v1/farmers/${farmerId}`).set(auth(akun.tokens.distributor));
      expect(res.status).toBe(403);
    });

    it('GET /farmers/:farmerId untuk id tak dikenal memberi 404', async () => {
      const res = await request(app).get('/api/v1/farmers/PTN-TIDAKADA').set(auth(akun.tokens.operator));
      expect(res.status).toBe(404);
    });

    it('PATCH /farmers/:farmerId memperbarui nama desa', async () => {
      const res = await request(app)
        .patch(`/api/v1/farmers/${farmerId}`)
        .set(auth(akun.tokens.operator))
        .send({ villageName: 'Desa Uji Ganti' });
      expect(res.status).toBe(200);
      expect(res.body.data.villageName).toBe('Desa Uji Ganti');
    });
  });

  describe('foto dan status on-chain batch', () => {
    it('POST /batches/:id/photos mengunggah foto kemasan sebelum dicatat', async () => {
      const res = await request(app)
        .post(`/api/v1/batches/${tokenId}/photos`)
        .set(auth(akun.tokens.operator))
        .attach('photos', png(), { filename: 'kemasan.png', contentType: 'image/png' });
      expect(res.status).toBe(201);
      expect(res.body.data.photos).toHaveLength(1);
      expect(res.body.data.photos[0]).toMatchObject({ mimeType: 'image/png', position: 0 });
    });

    it('POST /batches/:id/photos menolak file yang bukan gambar', async () => {
      const res = await request(app)
        .post(`/api/v1/batches/${tokenId}/photos`)
        .set(auth(akun.tokens.operator))
        .attach('photos', Buffer.from('bukan gambar'), { filename: 'x.txt', contentType: 'text/plain' });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    });

    it('POST /batches/:id/photos tidak boleh untuk distributor', async () => {
      const res = await request(app)
        .post(`/api/v1/batches/${tokenId}/photos`)
        .set(auth(akun.tokens.distributor))
        .attach('photos', png(), { filename: 'k.png', contentType: 'image/png' });
      expect(res.status).toBe(403);
    });

    it('GET /batches/:id/photos mendaftar foto yang sudah diunggah', async () => {
      const res = await request(app).get(`/api/v1/batches/${tokenId}/photos`).set(auth(akun.tokens.operator));
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].url).toContain('/api/v1/files/');
    });

    it('POST /batches/:id/commit menolak batch yang masih digiling', async () => {
      const res = await request(app).post(`/api/v1/batches/${tokenId}/commit`).set(auth(akun.tokens.operator));
      expect(res.status).toBe(409);
    });

    it('POST /batches/:id/commit tidak boleh untuk distributor', async () => {
      const res = await request(app).post(`/api/v1/batches/${tokenId}/commit`).set(auth(akun.tokens.distributor));
      expect(res.status).toBe(403);
    });

    it('GET /batches/:id/tx: batch belum tercatat on-chain', async () => {
      const res = await request(app).get(`/api/v1/batches/${tokenId}/tx`).set(auth(akun.tokens.operator));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ tokenId, status: 'milling', txHash: null, onChain: false, simulated: true });
    });
  });

  describe('perangkat IoT', () => {
    it('POST /iot/status mencatat perangkat online', async () => {
      const res = await request(app).post('/api/v1/iot/status').set(IOT).send({ deviceId: DEVICE, online: true, firmware: 'uji-1.0' });
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ deviceId: DEVICE, online: true });
    });

    it('POST /iot/status menolak tanpa X-IoT-Key yang benar', async () => {
      const res = await request(app).post('/api/v1/iot/status').set({ 'X-IoT-Key': 'salah' }).send({ deviceId: DEVICE, online: true });
      expect(res.status).toBe(401);
    });

    it('POST /iot/status menolak payload tanpa field online', async () => {
      const res = await request(app).post('/api/v1/iot/status').set(IOT).send({ deviceId: DEVICE });
      expect(res.status).toBe(400);
    });

    it('GET /iot/devices/:deviceId/state menyebut batch yang sedang digiling', async () => {
      const res = await request(app).get(`/api/v1/iot/devices/${DEVICE}/state`).set(IOT);
      expect(res.status).toBe(200);
      expect(res.body.data.activeBatch.tokenId).toBe(tokenId);
    });

    it('GET /iot/devices/:deviceId/state menolak tanpa X-IoT-Key', async () => {
      const res = await request(app).get(`/api/v1/iot/devices/${DEVICE}/state`);
      expect(res.status).toBe(401);
    });

    it('GET /iot/status menampilkan perangkat dan batch aktif', async () => {
      const res = await request(app).get('/api/v1/iot/status').set(auth(akun.tokens.operator));
      expect(res.status).toBe(200);
      expect(res.body.data.devices.find((d) => d.deviceId === DEVICE)).toMatchObject({ online: true });
      expect(res.body.data.activeBatches.map((b) => b.tokenId)).toContain(tokenId);
    });

    it('GET /iot/status tidak boleh untuk distributor', async () => {
      const res = await request(app).get('/api/v1/iot/status').set(auth(akun.tokens.distributor));
      expect(res.status).toBe(403);
    });

    it('GET /iot/monitor bisa dibuka Admin Sistem', async () => {
      const res = await request(app).get('/api/v1/iot/monitor').set(auth(akun.tokens.admin));
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(expect.any(Object));
    });

    it('GET /iot/monitor tidak boleh tanpa login', async () => {
      const res = await request(app).get('/api/v1/iot/monitor');
      expect(res.status).toBe(401);
    });

    it('GET /iot/results/:batchId mengembalikan daftar hasil (kosong sebelum hasil masuk)', async () => {
      const res = await request(app).get(`/api/v1/iot/results/${tokenId}`).set(auth(akun.tokens.operator));
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    it('GET /iot/results/:batchId tidak boleh untuk distributor', async () => {
      const res = await request(app).get(`/api/v1/iot/results/${tokenId}`).set(auth(akun.tokens.distributor));
      expect(res.status).toBe(403);
    });

    it('GET /metrics/definitions publik dan berisi metrik kadar air', async () => {
      const res = await request(app).get('/api/v1/metrics/definitions');
      expect(res.body.data.map((d) => d.key)).not.toContain('millingDegreePct');
      expect(res.status).toBe(200);
      expect(res.body.data.map((d) => d.key)).toContain('moistureContentPct');
    });
  });

  describe('alert', () => {
    let alertId;

    it('reading anomali membuat alert yang belum ditandai', async () => {
      const r = await request(app)
        .post('/api/v1/iot/readings')
        .set(IOT)
        .send({
          deviceId: DEVICE,
          ingestId: `test-endpoint-${Date.now()}`,
          recordedAt: new Date().toISOString(),
          metrics: { moistureContentPct: 13.3, weightKg: 120, temperatureC: 38, humidityPct: 60 },
        });
      expect(r.body.data.isAnomaly).toBe(true);

      const daftar = await request(app).get('/api/v1/alerts?unacknowledged=true').set(auth(akun.tokens.operator));
      alertId = daftar.body.data.items.find((a) => a.tokenId === tokenId)?.id;
      expect(alertId).toEqual(expect.any(Number));
    });

    it('POST /alerts/:id/acknowledge menandai alert sudah dilihat', async () => {
      const res = await request(app).post(`/api/v1/alerts/${alertId}/acknowledge`).set(auth(akun.tokens.operator));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: alertId, acknowledgedAt: expect.any(String) });
    });

    it('POST /alerts/:id/acknowledge kedua kalinya tidak mengubah apa pun', async () => {
      const res = await request(app).post(`/api/v1/alerts/${alertId}/acknowledge`).set(auth(akun.tokens.operator));
      expect(res.body.data).toBeNull();
    });

    it('POST /alerts/:id/acknowledge aman untuk id bukan angka', async () => {
      const res = await request(app).post('/api/v1/alerts/1%20OR%201=1/acknowledge').set(auth(akun.tokens.operator));
      expect(res.status).toBe(200);
      expect(res.body.data).toBeNull();
    });

    it('POST /alerts/:id/acknowledge tidak boleh untuk distributor', async () => {
      const res = await request(app).post(`/api/v1/alerts/${alertId}/acknowledge`).set(auth(akun.tokens.distributor));
      expect(res.status).toBe(403);
    });
  });

  describe('laporan penolakan', () => {
    it('GET /reports/rejections memberi ringkasan bulan berjalan untuk Admin Sistem', async () => {
      const res = await request(app).get('/api/v1/reports/rejections').set(auth(akun.tokens.admin));
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ month: expect.stringMatching(/^\d{4}-\d{2}$/), items: expect.any(Array) });
    });

    it('GET /reports/rejections?format=csv mengirim berkas CSV', async () => {
      const res = await request(app).get('/api/v1/reports/rejections?format=csv&month=2026-11').set(auth(akun.tokens.admin));
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.text.split('\n')[0]).toContain('token_id');
    });

    it('GET /reports/rejections menolak format bulan yang salah', async () => {
      const res = await request(app).get('/api/v1/reports/rejections?month=2026-13').set(auth(akun.tokens.admin));
      expect(res.status).toBe(400);
    });

    it('GET /reports/rejections tidak boleh untuk Admin Pabrik', async () => {
      const res = await request(app).get('/api/v1/reports/rejections').set(auth(akun.tokens.operator));
      expect(res.status).toBe(403);
    });
  });
});
