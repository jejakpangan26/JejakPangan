import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { todayJakarta } from '../src/lib/dates.js';
import { auth, bersihkan, bersihkanSisaMesinUji, buatPetani, dbSiap, PIN, siapkanAkun } from './helpers/fixtures.js';

// ═══════════════════════════════════════════════════════════════════════
// Pemisahan data per Admin Pabrik (keputusan Hans, 22 Desember 2026):
// - setiap operator hanya melihat batch dan petani miliknya;
// - nomor batch yang tampil (nomorOperator) dimulai dari 1 per operator;
// - tokenId tetap global (QR, blockchain, hash), jadi tidak pernah bertabrakan;
// - Admin JejakPangan melihat semua, lengkap dengan nama operatornya.
// ═══════════════════════════════════════════════════════════════════════

const siap = await dbSiap();
const app = createApp();
const hpAcak = () => `0895${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

describe.skipIf(!siap)('pemisahan data per Admin Pabrik', () => {
  let akun;
  let operatorB;
  let tokenB;
  let petaniA;
  let petaniB;
  const batch = {};

  const daftar = (token, farmerId) =>
    request(app)
      .post('/api/v1/batches')
      .set(auth(token))
      .send({ farmerId, riceVariety: 'IR64', harvestDate: todayJakarta(), weightKg: 50, packageSizeKg: 5 });

  beforeAll(async () => {
    await bersihkanSisaMesinUji();
    akun = await siapkanAkun(app);

    // Operator B: Admin Pabrik dengan nomor HP + PIN, dibuat Admin JejakPangan.
    const phone = hpAcak();
    const buat = await request(app)
      .post('/api/v1/users')
      .set(auth(akun.tokens.admin))
      .send({ name: 'TEST Operator B', role: 'mill_operator', phone, pin: PIN });
    operatorB = buat.body.data.id;
    const login = await request(app).post('/api/v1/auth/login').send({ phone, pin: PIN });
    tokenB = login.body.data.token;

    petaniA = await buatPetani(app, akun.tokens.operator);
    petaniB = await buatPetani(app, tokenB, { contact: '081200000002' });
  });

  afterAll(async () => {
    if (operatorB) {
      const { rows } = await query(`SELECT batch_id FROM batches WHERE registered_by = $1`, [operatorB]);
      const ids = rows.map((r) => r.batch_id);
      await query(`DELETE FROM chain_records WHERE batch_id = ANY($1::uuid[])`, [ids]);
      await query(`DELETE FROM batches WHERE batch_id = ANY($1::uuid[])`, [ids]);
      await query(`DELETE FROM farmers WHERE created_by = $1`, [operatorB]);
      await query(`DELETE FROM users WHERE id = $1`, [operatorB]);
    }
    if (akun) await bersihkan(akun);
    await pool.end();
  });

  describe('nomor batch', () => {
    it('batch pertama setiap operator bernomor 1, tokenId global tetap berbeda', async () => {
      const a = await daftar(akun.tokens.operator, petaniA);
      const b = await daftar(tokenB, petaniB);
      expect(a.status).toBe(201);
      expect(b.status).toBe(201);
      batch.a1 = a.body.data;
      batch.b1 = b.body.data;
      expect(batch.a1.nomorOperator).toBe(1);
      expect(batch.b1.nomorOperator).toBe(1);
      expect(batch.a1.tokenId).not.toBe(batch.b1.tokenId);
    });

    it('batch berikutnya melanjutkan nomor operator itu sendiri', async () => {
      const a2 = await daftar(akun.tokens.operator, petaniA);
      batch.a2 = a2.body.data;
      expect(batch.a2.nomorOperator).toBe(2);
      expect(a2.body.message).toMatch(/Batch #2 /);
    });
  });

  describe('batch', () => {
    it('GET /batches hanya menampilkan batch milik operator itu', async () => {
      const res = await request(app).get('/api/v1/batches?limit=100').set(auth(tokenB));
      const ids = res.body.data.items.map((x) => x.batchId);
      expect(ids).toContain(batch.b1.batchId);
      expect(ids).not.toContain(batch.a1.batchId);
      expect(ids).not.toContain(batch.a2.batchId);
    });

    it('pencarian operator memakai nomor yang ia lihat', async () => {
      const res = await request(app).get('/api/v1/batches?q=2').set(auth(akun.tokens.operator));
      expect(res.body.data.items.map((x) => x.batchId)).toEqual([batch.a2.batchId]);
    });

    it('batch operator lain dijawab tidak ditemukan', async () => {
      const lihat = await request(app).get(`/api/v1/batches/${batch.a1.batchId}`).set(auth(tokenB));
      expect(lihat.status).toBe(404);
      const lewatToken = await request(app).get(`/api/v1/batches/${batch.a1.tokenId}`).set(auth(tokenB));
      expect(lewatToken.status).toBe(404);
    });

    it('operator lain tidak bisa membatalkan batch yang bukan miliknya', async () => {
      const res = await request(app).post(`/api/v1/batches/${batch.a2.batchId}/cancel`).set(auth(tokenB)).send({ reason: 'coba batalkan' });
      expect(res.status).toBe(404);
      const { rows } = await query(`SELECT status FROM batches WHERE batch_id = $1`, [batch.a2.batchId]);
      expect(rows[0].status).toBe('queued');
    });

    it('operator lain tidak bisa mengunggah foto ke batch yang bukan miliknya', async () => {
      const res = await request(app)
        .post(`/api/v1/batches/${batch.a2.batchId}/photos`)
        .set(auth(tokenB))
        .attach('photos', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'), {
          filename: 'x.png',
          contentType: 'image/png',
        });
      expect(res.status).toBe(404);
    });

    it('riwayat sensor batch operator lain tidak bisa dibuka', async () => {
      const res = await request(app).get(`/api/v1/iot/readings/${batch.a1.batchId}`).set(auth(tokenB));
      expect(res.status).toBe(404);
    });

    it('Admin JejakPangan melihat batch semua operator beserta nama operatornya', async () => {
      const res = await request(app).get('/api/v1/batches?limit=100').set(auth(akun.tokens.admin));
      const b1 = res.body.data.items.find((x) => x.batchId === batch.b1.batchId);
      const a1 = res.body.data.items.find((x) => x.batchId === batch.a1.batchId);
      expect(b1.operator).toMatchObject({ id: operatorB, name: 'TEST Operator B' });
      expect(a1.operator).toMatchObject({ id: akun.ids.operator });
    });

    it('operator tidak menerima data operator lain di batch miliknya sendiri', async () => {
      const res = await request(app).get(`/api/v1/batches/${batch.b1.batchId}`).set(auth(tokenB));
      expect(res.status).toBe(200);
      expect(res.body.data.operator).toBeUndefined();
    });
  });

  describe('antrean mesin bersama', () => {
    it('batch operator lain yang sedang digiling hanya tampil sebagai "mesin dipakai"', async () => {
      // Batch A pertama langsung digiling (mesin kosong), batch B mengantre.
      const res = await request(app).get('/api/v1/milling/queue').set(auth(tokenB));
      expect(res.body.data.active).toEqual(expect.objectContaining({ milikOperatorLain: true, status: 'milling' }));
      expect(res.body.data.active.tokenId).toBeUndefined();
      const antre = res.body.data.queued.map((x) => x.batchId);
      expect(antre).toEqual([batch.b1.batchId]);
      expect(res.body.data.queued[0].queuePosition).toBe(1);
    });

    it('pemilik batch yang digiling melihat batchnya beserta instruksi bernomor operator', async () => {
      const res = await request(app).get('/api/v1/milling/queue').set(auth(akun.tokens.operator));
      expect(res.body.data.active.batchId).toBe(batch.a1.batchId);
      expect(res.body.data.active.instruction).toMatch(/batch #1\b/);
      expect(res.body.data.queued.map((x) => x.batchId)).toEqual([batch.a2.batchId]);
      expect(res.body.data.queued[0].queuePosition).toBe(2);
    });
  });

  describe('petani', () => {
    it('GET /farmers hanya menampilkan petani yang didata operator itu', async () => {
      const res = await request(app).get('/api/v1/farmers?limit=100').set(auth(tokenB));
      const ids = res.body.data.items.map((f) => f.farmerId);
      expect(ids).toContain(petaniB);
      expect(ids).not.toContain(petaniA);
    });

    it('petani operator lain dijawab tidak ditemukan dan tidak bisa diubah', async () => {
      const lihat = await request(app).get(`/api/v1/farmers/${petaniA}`).set(auth(tokenB));
      expect(lihat.status).toBe(404);
      const ubah = await request(app).patch(`/api/v1/farmers/${petaniA}`).set(auth(tokenB)).send({ villageName: 'X' });
      expect(ubah.status).toBe(404);
    });

    it('batch tidak bisa didaftarkan dengan petani operator lain', async () => {
      const res = await daftar(tokenB, petaniA);
      expect(res.status).toBe(404);
    });

    it('Admin JejakPangan melihat petani semua operator beserta pencatatnya', async () => {
      const res = await request(app).get('/api/v1/farmers?limit=100').set(auth(akun.tokens.admin));
      const b = res.body.data.items.find((f) => f.farmerId === petaniB);
      expect(b.recordedBy).toMatchObject({ name: 'TEST Operator B' });
      expect(res.body.data.items.map((f) => f.farmerId)).toContain(petaniA);
    });
  });
});
