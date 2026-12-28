import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { todayJakarta } from '../src/lib/dates.js';
import { auth, bersihkan, bersihkanSisaMesinUji, buatPetani, dbSiap, IOT, mesinDi, siapkanAkun, tungguStatus } from './helpers/fixtures.js';

// ═══════════════════════════════════════════════════════════════════════
// Dua mesin giling (23 Des 2026): Admin Pabrik memilih mesin pemutihan atau
// tanpa pemutihan saat mendaftarkan batch; kedua mesin bisa menggiling
// bersamaan; hasil satu-satunya RiceGrader mengikuti batch yang berjalan;
// beras tanpa pemutihan tidak diberi kelas SNI 6128.
// ═══════════════════════════════════════════════════════════════════════

const siap = await dbSiap();
const app = createApp();
const DEVICE = 'gateway-test';

// RiceGrader tidak mengukur derajat sosoh dan tidak menyebut batch: hasilnya
// masuk ke batch yang berjalan, atau yang dipilih operator bila ada dua.
const HASIL_ALAT = { moistureContentPct: 13.1, headRicePct: 72.5, brokenGrainPct: 20.1, menirPct: 4.2, foreignMatterPct: 0.1 };

describe.skipIf(!siap)('dua mesin giling (pemutihan / tanpa pemutihan)', () => {
  let akun;
  let farmerId;
  const t = {};

  const daftar = (extra = {}) =>
    request(app)
      .post('/api/v1/batches')
      .set(auth(akun.tokens.operator))
      .send({ farmerId, riceVariety: 'IR64', harvestDate: todayJakarta(), weightKg: 100, packageSizeKg: 5, ...extra });

  const kirimHasilAlat = (metrics, deviceId = DEVICE) =>
    request(app)
      .post('/api/v1/iot/results')
      .set(IOT)
      .send({ deviceId, ingestId: `dua-mesin-${Date.now()}-${Math.random()}`, recordedAt: new Date().toISOString(), metrics });

  const antrean = () => request(app).get('/api/v1/milling/queue').set(auth(akun.tokens.operator));
  const pilih = (machineId, token = akun.tokens.operator) =>
    request(app).put('/api/v1/milling/sensor-position').set(auth(token)).send({ machineId });

  beforeAll(async () => {
    await bersihkanSisaMesinUji();
    akun = await siapkanAkun(app);
    farmerId = await buatPetani(app, akun.tokens.operator);
  });

  afterAll(async () => {
    if (akun) await bersihkan(akun);
    await pool.end();
  });

  it('batch tanpa pilihan mesin ditolak, tidak ada mesin bawaan', async () => {
    const res = await daftar();
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'millingType' })]);

    const salah = await daftar({ millingType: 'setengah_sosoh' });
    expect(salah.status).toBe(400);
  });

  it('referensi form menyebut kedua mesin', async () => {
    const res = await request(app).get('/api/v1/reference');
    expect(res.body.data.machines).toEqual([
      expect.objectContaining({ id: 'mesin-pemutihan', millingType: 'sosoh_putih', gradedBySni: true }),
      expect.objectContaining({ id: 'mesin-tanpa-pemutihan', millingType: 'tanpa_sosoh', gradedBySni: false }),
    ]);
  });

  it('kedua mesin menggiling bersamaan, masing-masing dengan antreannya', async () => {
    const putih = await daftar({ millingType: 'sosoh_putih' });
    expect(putih.status).toBe(201);
    expect(putih.body.data).toMatchObject({
      started: true,
      status: 'milling',
      deviceId: 'mesin-pemutihan',
      millingTypeLabel: 'Beras putih (disosoh, komersial)',
    });
    t.putih = putih.body.data.tokenId;

    // Satu batch berjalan: alat otomatis mengikutinya, tidak ada yang perlu dipilih.
    const satu = await antrean();
    expect(satu.body.data.sensorPosition).toMatchObject({ machineId: 'mesin-pemutihan', needsChoice: false });
    expect(mesinDi(satu).hasSensor).toBe(true);
    // Memilih mesin yang tidak sedang menggiling ditolak.
    expect((await pilih('mesin-tanpa-pemutihan')).status).toBe(409);

    // Mesin pemutihan sibuk, tapi mesin tanpa pemutihan kosong: langsung jalan.
    const tanpa = await daftar({ millingType: 'tanpa_sosoh' });
    expect(tanpa.body.data).toMatchObject({
      started: true,
      status: 'milling',
      deviceId: 'mesin-tanpa-pemutihan',
      millingType: 'tanpa_sosoh',
      machine: { id: 'mesin-tanpa-pemutihan', label: 'Mesin tanpa pemutihan' },
    });
    expect(tanpa.body.data.quality.gradedBySni).toBe(false);
    t.tanpa = tanpa.body.data.tokenId;

    // Batch kedua untuk mesin tanpa pemutihan mengantre di mesin itu saja.
    const antre = await daftar({ millingType: 'tanpa_sosoh' });
    expect(antre.body.data).toMatchObject({ started: false, status: 'queued', queuePosition: 1 });
    t.antre = antre.body.data.tokenId;

    // Begitu juga batch pemutihan kedua: mengantre di mesin pemutihan.
    const antrePutih = await daftar({ millingType: 'sosoh_putih' });
    expect(antrePutih.body.data).toMatchObject({ started: false, status: 'queued', deviceId: 'mesin-pemutihan', queuePosition: 1 });
    t.antrePutih = antrePutih.body.data.tokenId;

    const q = await antrean();
    expect(mesinDi(q).active.tokenId).toBe(t.putih);
    expect(mesinDi(q).queued.map((x) => x.tokenId)).toEqual([t.antrePutih]);
    expect(mesinDi(q, 'mesin-tanpa-pemutihan').active.tokenId).toBe(t.tanpa);
    expect(mesinDi(q, 'mesin-tanpa-pemutihan').queued.map((x) => x.tokenId)).toEqual([t.antre]);
  });

  it('dua batch berjalan dan belum dipilih: hasil tidak dimasukkan ke batch mana pun', async () => {
    const q = await antrean();
    expect(q.body.data.sensorPosition).toMatchObject({ deviceId: DEVICE, machineId: null, needsChoice: true });
    expect(mesinDi(q).hasSensor).toBe(false);
    expect(mesinDi(q, 'mesin-tanpa-pemutihan').hasSensor).toBe(false);

    const r = await kirimHasilAlat(HASIL_ALAT);
    expect(r.status).toBe(202);
    expect(r.body.data).toMatchObject({ stored: false, reason: 'batch_belum_dipilih' });
  });

  it('hasil yang dikirim dengan id mesin langsung masuk ke batch di mesin itu', async () => {
    const satuNilai = { moistureContentPct: 13.1 };
    const putih = await kirimHasilAlat(satuNilai, 'mesin-pemutihan');
    expect(putih.body.data).toMatchObject({ stored: true, tokenId: t.putih });
    const tanpa = await kirimHasilAlat(satuNilai, 'mesin-tanpa-pemutihan');
    expect(tanpa.body.data).toMatchObject({ stored: true, tokenId: t.tanpa });
  });

  it('operator memilih batch pemutihan: hasil masuk ke sana', async () => {
    expect((await pilih('mesin-lain')).status).toBe(400);
    expect((await pilih('mesin-pemutihan', akun.tokens.distributor)).status).toBe(403);
    const res = await pilih('mesin-pemutihan');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ machineId: 'mesin-pemutihan', needsChoice: false, changedBy: 'TEST Admin Pabrik' });

    // Benda asing sengaja tidak dikirim supaya batch belum difinalisasi.
    // Derajat sosoh dan butir gabah boleh dikirim alat, tapi diabaikan.
    const { foreignMatterPct: _tidakDikirim, ...tanpaBendaAsing } = HASIL_ALAT;
    const r = await kirimHasilAlat({ ...tanpaBendaAsing, millingDegreePct: 95, paddyGrainPer100g: 9999 });
    expect(r.status).toBe(201);
    expect(r.body.data.tokenId).toBe(t.putih);
    expect(r.body.data.finalization).toMatchObject({ finalized: false, missingParams: ['foreignMatterPct'] });
    expect(r.body.data.anomalies.map((a) => a.metricKey)).not.toContain('millingDegreePct');

    const b = (await request(app).get(`/api/v1/batches/${t.putih}`).set(auth(akun.tokens.operator))).body.data;
    for (const k of ['millingDegreePct', 'paddyGrainPer100g']) {
      expect(b.quality.params).not.toHaveProperty(k);
      expect(b.quality.sources).not.toHaveProperty(k);
    }
    const { rows } = await pool.query(
      `SELECT b.milling_degree_pct, r.metrics FROM batches b JOIN iot_results r ON r.batch_id = b.batch_id
        WHERE b.token_id = $1 ORDER BY r.id DESC LIMIT 1`,
      [t.putih]
    );
    expect(rows[0].milling_degree_pct).toBeNull();
    expect(rows[0].metrics).not.toHaveProperty('millingDegreePct');
  });

  it('operator mengganti pilihan ke batch tanpa pemutihan', async () => {
    const res = await pilih('mesin-tanpa-pemutihan');
    expect(res.body.data).toMatchObject({ machineId: 'mesin-tanpa-pemutihan', needsChoice: false });
    expect(mesinDi(await antrean(), 'mesin-tanpa-pemutihan').hasSensor).toBe(true);

    const state = await request(app).get(`/api/v1/iot/devices/${DEVICE}/state`).set(IOT);
    expect(state.body.data.activeBatch.tokenId).toBe(t.tanpa);
  });

  it('beras tanpa pemutihan selesai tanpa derajat sosoh dan tanpa kelas SNI, walau angkanya di bawah SNI', async () => {
    const r = await kirimHasilAlat(HASIL_ALAT);
    expect(r.body.data.tokenId).toBe(t.tanpa);
    expect(r.body.data.finalization).toMatchObject({ finalized: true, outcome: 'passed' });

    const b = await tungguStatus(app, akun.tokens.operator, t.tanpa, 'on_chain_minted');
    expect(b.quality).toMatchObject({ qualityClass: null, gradedBySni: false, rulesetVersion: 'tanpa-kelas-sni-v1' });

    // Batch berikutnya di mesin yang sama otomatis jalan; mesin pemutihan tidak terganggu.
    const q = await antrean();
    expect(mesinDi(q, 'mesin-tanpa-pemutihan').active.tokenId).toBe(t.antre);
    expect(mesinDi(q).active.tokenId).toBe(t.putih);

    // Pilihan milik batch yang sudah selesai tidak terbawa ke batch berikutnya.
    expect(q.body.data.sensorPosition).toMatchObject({ machineId: null, needsChoice: true });
  });

  it('tinggal satu batch berjalan: hasil kembali otomatis tanpa memilih', async () => {
    for (const id of [t.antrePutih, t.putih]) {
      const b = await request(app).post(`/api/v1/batches/${id}/cancel`).set(auth(akun.tokens.operator)).send({ reason: 'Uji' });
      expect(b.status).toBe(200);
    }
    const q = await antrean();
    expect(q.body.data.sensorPosition).toMatchObject({ machineId: 'mesin-tanpa-pemutihan', needsChoice: false });
    const r = await kirimHasilAlat(HASIL_ALAT);
    expect(r.body.data).toMatchObject({ stored: true, tokenId: t.antre });

    const kosong = await kirimHasilAlat(HASIL_ALAT);
    expect(kosong.body.data).toMatchObject({ stored: false, reason: 'tidak_ada_batch_aktif' });
  });

  it('jenis beras tercatat di metadata IPFS dan halaman verifikasi', async () => {
    const b = (await request(app).get(`/api/v1/batches/${t.tanpa}`).set(auth(akun.tokens.operator))).body.data;
    const metadata = JSON.parse((await request(app).get(`/api/v1/files/${b.chain.metadataCid}`)).text);
    expect(metadata.attributes).toContainEqual({ trait_type: 'Jenis beras', value: 'Beras giling (tanpa pemutihan)' });
    expect(metadata.attributes).toContainEqual({ trait_type: 'Kelas mutu', value: 'Tanpa kelas SNI' });
    expect(metadata.properties.millingType).toBe('tanpa_sosoh');

    const v = await request(app).get(`/api/v1/verify/kode/${b.qr.code}`);
    expect(v.body.data.badge.status).toBe('VERIFIED');
    expect(v.body.data.product).toMatchObject({ millingType: 'tanpa_sosoh', qualityClass: null });
    expect(v.body.data.quality.gradedBySni).toBe(false);
  });

  it('daftar batch bisa difilter per jenis beras', async () => {
    const res = await request(app).get('/api/v1/batches?millingType=tanpa_sosoh').set(auth(akun.tokens.operator));
    const token = res.body.data.items.map((x) => x.tokenId);
    expect(token).toEqual(expect.arrayContaining([t.tanpa, t.antre]));
    expect(token).not.toContain(t.putih);
  });
});
