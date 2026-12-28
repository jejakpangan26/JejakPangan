import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { retryPendingCommits } from '../src/services/commit.js';
import { todayJakarta } from '../src/lib/dates.js';
import { auth, bersihkan, bersihkanSisaMesinUji, buatPetani, dbSiap, HASIL, IOT, mesinDi, siapkanAkun } from './helpers/fixtures.js';

// Batch uji ujung ke ujung: didaftarkan, diuji alat, tidak pernah dicatat,
// tidak dihitung, lalu dihapus. Dilewati bila database tidak tersedia.

const siap = await dbSiap();
const app = createApp();

describe.skipIf(!siap)('batch uji (HTTP)', () => {
  let akun;
  let farmerId;
  let uji;
  let biasa;

  const daftar = async (extra = {}) => {
    const res = await request(app)
      .post('/api/v1/batches')
      .set(auth(akun.tokens.operator))
      .send({ millingType: 'sosoh_putih', farmerId, riceVariety: 'IR64', harvestDate: todayJakarta(), weightKg: 250, packageSizeKg: 5, ...extra });
    if (res.status !== 201) throw new Error(`Gagal membuat batch: ${JSON.stringify(res.body)}`);
    return res.body.data;
  };
  const lihat = (id) => request(app).get(`/api/v1/batches/${id}`).set(auth(akun.tokens.admin));
  const hapus = (id, token = akun.tokens.admin) => request(app).delete(`/api/v1/batches/${id}`).set(auth(token));
  const ringkasan = async () =>
    (await request(app).get('/api/v1/reports/summary').set(auth(akun.tokens.admin))).body.data.batch;

  beforeAll(async () => {
    await bersihkanSisaMesinUji();
    akun = await siapkanAkun(app);
    farmerId = await buatPetani(app, akun.tokens.operator);
  });

  afterAll(async () => {
    if (akun) await bersihkan(akun);
    await pool.end();
  });

  it('isTest berupa teks ditolak', async () => {
    const res = await request(app)
      .post('/api/v1/batches')
      .set(auth(akun.tokens.operator))
      .send({ millingType: 'sosoh_putih', farmerId, riceVariety: 'IR64', harvestDate: todayJakarta(), weightKg: 250, packageSizeKg: 5, isTest: 'false' });
    expect(res.status).toBe(400);
  });

  it('batch uji tidak menambah hitungan ringkasan', async () => {
    const sebelum = await ringkasan();
    uji = await daftar({ isTest: true });
    expect(uji).toMatchObject({ isTest: true, status: 'milling' });
    expect(await ringkasan()).toEqual(sebelum);
    biasa = await daftar();
    expect(biasa).toMatchObject({ isTest: false, status: 'queued' });
    expect((await ringkasan()).total).toBe(sebelum.total + 1);
  });

  it('hasil alat diterima, tetapi batch tidak dicatat ke blockchain', async () => {
    const res = await request(app)
      .post('/api/v1/iot/results')
      .set(IOT)
      .send({
        deviceId: 'gateway-test',
        ingestId: `uji-${Date.now()}-${Math.random()}`,
        recordedAt: new Date().toISOString(),
        batchId: uji.tokenId,
        metrics: HASIL.premium,
      });
    expect(res.status).toBeLessThan(300);
    await retryPendingCommits();

    const b = (await lihat(uji.batchId)).body.data;
    expect(b).toMatchObject({ status: 'iot_complete', statusLabel: 'Selesai diuji', qr: null });
    expect(b.chain).toMatchObject({ txHash: null, commitAttempts: 0 });

    const commit = await request(app).post(`/api/v1/batches/${uji.batchId}/commit`).set(auth(akun.tokens.operator));
    expect(commit.status).toBe(409);
  });

  it('saringan isTest dan laporan bulanan memisahkan batch uji', async () => {
    const nomor = async (nilai) =>
      (await request(app).get(`/api/v1/batches?isTest=${nilai}&farmerId=${farmerId}`).set(auth(akun.tokens.admin))).body.data.items.map((b) => b.tokenId);
    expect(await nomor('true')).toEqual([uji.tokenId]);
    expect(await nomor('false')).toEqual([biasa.tokenId]);

    const laporan = await request(app).get('/api/v1/reports/monthly').set(auth(akun.tokens.admin));
    const isi = laporan.body.data.items.map((b) => b.tokenId);
    expect(isi).toContain(biasa.tokenId);
    expect(isi).not.toContain(uji.tokenId);
  });

  it('DELETE hanya untuk Admin JejakPangan dan hanya batch uji', async () => {
    expect((await hapus(uji.batchId, akun.tokens.operator)).status).toBe(403);
    expect((await hapus(biasa.batchId)).status).toBe(409);
    expect((await hapus(uji.batchId)).status).toBe(200);
    expect((await lihat(uji.batchId)).status).toBe(404);
    const { rows } = await query('SELECT count(*)::int AS n FROM iot_results WHERE batch_id = $1', [uji.batchId]);
    expect(rows[0].n).toBe(0);
  });

  it('menghapus batch uji yang sedang digiling membebaskan mesinnya', async () => {
    // Setelah batch uji pertama selesai, batch biasa digiling; batalkan dulu.
    await request(app).post(`/api/v1/batches/${biasa.batchId}/cancel`).set(auth(akun.tokens.operator)).send({ reason: 'selesai diuji' });
    const jalan = await daftar({ isTest: true });
    const antre = await daftar({ isTest: true });
    expect(antre.status).toBe('queued');
    expect((await hapus(jalan.batchId)).status).toBe(200);
    const antrean = await request(app).get('/api/v1/milling/queue').set(auth(akun.tokens.operator));
    expect(mesinDi(antrean).active).toMatchObject({ batchId: antre.batchId, isTest: true });
  });
});
