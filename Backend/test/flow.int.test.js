import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool, query } from '../src/db/pool.js';
import { finalizeTimedOut } from '../src/services/milling.js';
import { todayJakarta } from '../src/lib/dates.js';
import {
  auth,
  bersihkan,
  bersihkanSisaMesinUji,
  buatPetani,
  dbSiap,
  hashDariMetadata,
  HASIL,
  IOT,
  kodeQr, mesinDi,
  siapkanAkun,
  tungguStatus,
} from './helpers/fixtures.js';

// ═══════════════════════════════════════════════════════════════════════
// Alur PRD v1.2 ujung ke ujung lewat HTTP, terhadap database sungguhan.
//
// Dilewati otomatis kalau database tidak bisa dihubungi atau migrasi v1.2
// belum jalan. Menjalankannya terhadap Supabase dev:
//   TEST_DATABASE_URL=<connection string> npm run test:int --workspace Backend
// Semua data yang dibuat dihapus lagi di afterAll.
// ═══════════════════════════════════════════════════════════════════════

const siap = await dbSiap();
const app = createApp();
const DEVICE = 'gateway-test';

describe.skipIf(!siap)('alur PRD v1.2 end-to-end (HTTP)', () => {
  let akun;
  let farmerId;
  const t = {}; // tokenId per batch uji

  const daftar = (extra = {}) =>
    request(app)
      .post('/api/v1/batches')
      .set(auth(akun.tokens.operator))
      .send({ millingType: 'sosoh_putih', farmerId, riceVariety: 'IR64', harvestDate: todayJakarta(), weightKg: 250, packageSizeKg: 5, ...extra });

  const kirimHasil = (tokenId, metrics) =>
    request(app)
      .post('/api/v1/iot/results')
      .set(IOT)
      .send({ deviceId: DEVICE, ingestId: `test-${tokenId}-${Date.now()}-${Math.random()}`, recordedAt: new Date().toISOString(), batchId: tokenId, metrics });

  const lihat = (ref, token = akun.tokens.operator) => request(app).get(`/api/v1/batches/${ref}`).set(auth(token));

  beforeAll(async () => {
    await bersihkanSisaMesinUji();
    akun = await siapkanAkun(app);
  });

  afterAll(async () => {
    if (akun) await bersihkan(akun);
    await pool.end();
  });

  describe('login', () => {
    it('Admin Pabrik masuk dengan wallet (EIP-4361) dan mendapat role mill_operator', async () => {
      const res = await request(app).get('/api/v1/auth/me').set(auth(akun.tokens.operator));
      expect(res.body.data.user).toMatchObject({ role: 'mill_operator', method: 'wallet' });
    });

    it('tanda tangan yang sama tidak bisa dipakai dua kali', async () => {
      const res = await request(app).post('/api/v1/auth/wallet/verify').send(akun.walletLogin);
      expect(res.status).toBe(401);
    });

    it('login tercatat di audit trail (F-09)', async () => {
      const res = await request(app).get(`/api/v1/users/${akun.ids.operator}/logins`).set(auth(akun.tokens.admin));
      expect(res.body.data.items[0]).toMatchObject({ method: 'wallet', success: true });
    });
  });

  describe('pendataan dan antrean', () => {
    it('Admin Pabrik mendata petani dan mendapat farmerId anonim', async () => {
      farmerId = await buatPetani(app, akun.tokens.operator);
      expect(farmerId).toMatch(/^PTN-[0-9A-Z]{8}$/);
    });

    it('batch pertama langsung digiling, batch kedua masuk antrean', async () => {
      const a = await daftar();
      expect(a.status).toBe(201);
      expect(a.body.data).toMatchObject({ started: true, status: 'milling', deviceId: 'mesin-pemutihan', millingType: 'sosoh_putih' });
      t.A = a.body.data.tokenId;

      const b = await daftar({ riceVariety: 'Ciherang' });
      expect(b.body.data).toMatchObject({ started: false, status: 'queued', queuePosition: 1 });
      t.B = b.body.data.tokenId;

      const q = mesinDi(await request(app).get('/api/v1/milling/queue').set(auth(akun.tokens.operator)));
      expect(q.active.tokenId).toBe(t.A);
      expect(q.queued.map((x) => x.tokenId)).toEqual([t.B]);
    });

    it('validasi F-01: tanggal panen di masa depan dan lebih dari 30 hari ditolak', async () => {
      const depan = await daftar({ harvestDate: '2099-01-01' });
      expect(depan.status).toBe(400);
      const lama = await daftar({ harvestDate: '2020-01-01' });
      expect(lama.body.error.details[0].message).toMatch(/30 hari/);
    });

    it('letak sawah diambil dari data petani; petani tanpa alamat dan titik peta ditolak', async () => {
      const tanpaLetak = await buatPetani(app, akun.tokens.operator, { fieldLocation: null, villageName: null });
      const res = await daftar({ farmerId: tanpaLetak });
      expect(res.status).toBe(400);
      expect(res.body.error.details).toEqual([expect.objectContaining({ field: 'farmerId' })]);
    });
  });

  describe('IoT dan uji mutu', () => {
    it('reading masuk; suhu 38°C memicu alert anomali; replay tidak menggandakan', async () => {
      const payload = {
        deviceId: DEVICE,
        ingestId: `test-reading-${Date.now()}`,
        recordedAt: new Date().toISOString(),
        metrics: { moistureContentPct: 13.3, weightKg: 120, temperatureC: 38, humidityPct: 60 },
      };
      const r1 = await request(app).post('/api/v1/iot/readings').set(IOT).send(payload);
      expect(r1.status).toBe(201);
      expect(r1.body.data).toMatchObject({ stored: true, tokenId: t.A, isAnomaly: true });

      const r2 = await request(app).post('/api/v1/iot/readings').set(IOT).send(payload);
      expect(r2.body.data.duplicate).toBe(true);

      const al = await request(app).get('/api/v1/alerts?unacknowledged=true').set(auth(akun.tokens.operator));
      expect(al.body.data.items.some((x) => x.tokenId === t.A && x.metricKey === 'temperatureC')).toBe(true);
    });

    it('hasil IoT lengkap -> Premium -> tercatat on-chain; batch antrean berikutnya otomatis jalan', async () => {
      const r = await kirimHasil(t.A, HASIL.premium);
      expect(r.status).toBe(201);
      expect(r.body.data.finalization).toMatchObject({ finalized: true, outcome: 'passed' });

      const a = await tungguStatus(app, akun.tokens.operator, t.A, 'on_chain_minted');
      expect(a.quality.qualityClass).toBe('Premium');
      expect(a.unitCount).toBe(48); // floor(240,5 kg / 5 kg)
      expect(a.finalWeightKg).toBe(240.5);
      expect(a.chain.dataHash).toMatch(/^[0-9a-f]{64}$/);
      expect(a.chain.metadataCid).toBeTruthy();
      expect(a.qr.code).toMatch(/^[0-9a-f]{16}$/);
      expect(a.qr.verifyUrl).toBe(`https://jejakpangan.id/v/${a.qr.code}`);

      const b = await lihat(t.B);
      expect(b.body.data.status).toBe('milling');
    });

    it('hash bisa dihitung ulang siapa pun dari metadata IPFS', async () => {
      const a = (await lihat(t.A)).body.data;
      const meta = await request(app).get(`/api/v1/files/${a.chain.metadataCid}`);
      const metadata = JSON.parse(meta.text);
      expect(metadata.name).toBe(`JejakPangan Batch #${t.A}`);
      expect(hashDariMetadata(metadata, a.chain.metadataCid)).toBe(a.chain.dataHash);
      // Metadata IPFS publik: kode QR tidak boleh bocor ke sana.
      expect(metadata.external_url).toBe(`https://jejakpangan.id/verify/${t.A}`);
      expect(meta.text).not.toContain(a.qr.code);

      // Ringkasan sensor di metadata (terkunci lewat CID) = yang tampil di halaman publik.
      const v = await request(app).get(`/api/v1/verify/kode/${await kodeQr(t.A)}`);
      expect(metadata.properties.sensor).toEqual(v.body.data.sensor);
      expect(metadata.properties.sensor).toMatchObject({ deviceId: DEVICE, sampleCount: 1 });
      expect(metadata.properties.qualitySources.headRicePct).toBe('iot');
    });
  });

  describe('verifikasi konsumen (F-05) dan QR (F-04)', () => {
    it('VERIFIED, tanpa koordinat sawah di payload publik', async () => {
      const res = await request(app).get(`/api/v1/verify/kode/${await kodeQr(t.A)}`);
      expect(res.body.data.badge.status).toBe('VERIFIED');
      expect(res.body.data.product).toMatchObject({ riceVariety: 'IR64', qualityClass: 'Premium', unitCount: 48 });
      expect(res.body.data.origin).toMatchObject({ producerName: 'TEST Pak Darmo', villageName: 'Desa Uji Coba' });
      expect(res.body.data.sensor.values.map((x) => x.key)).toContain('headRicePct');
      expect(res.body.data.quality.params.find((p) => p.key === 'headRicePct').source).toBe('iot');
      expect(JSON.stringify(res.body.data)).not.toMatch(/112\.656|7\.1567/);
    });

    it('nomor batch hanya membuka status: tanpa produk, asal, mutu, maupun kode QR', async () => {
      const res = await request(app).get(`/api/v1/verify/${t.A}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ batchId: t.A, limited: true, badge: { status: 'VERIFIED' }, blockchain: { recorded: true } });
      for (const k of ['product', 'origin', 'quality', 'sensor', 'photos', 'iot']) expect(res.body.data).not.toHaveProperty(k);
      expect(JSON.stringify(res.body)).not.toMatch(/Pak Darmo|Uji Coba|IR64|metadataCid/);
      expect(JSON.stringify(res.body)).not.toContain(await kodeQr(t.A));

      // Gambar QR tidak bisa diambil lewat nomor, dan kode asal-asalan ditolak.
      expect((await request(app).get(`/api/v1/qr/${t.A}`)).status).toBe(404);
      expect((await request(app).get('/api/v1/verify/kode/0000000000000000')).status).toBe(404);
      expect((await request(app).get(`/api/v1/verify/kode/${t.A}`)).status).toBe(404);
    });

    it('QR PNG versi <= 4', async () => {
      const res = await request(app).get(`/api/v1/qr/${await kodeQr(t.A)}?format=png`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('image/png');
      expect(Number(res.headers['x-qr-version'])).toBeLessThanOrEqual(4);
    });

    it('AC-07: data diubah di database -> DATA WARNING + alert, walau pembacaan rantai di-cache', async () => {
      await query(`UPDATE batches SET final_weight_kg = final_weight_kg + 1 WHERE token_id = $1`, [t.A]);
      const rusak = await request(app).get(`/api/v1/verify/kode/${await kodeQr(t.A)}`);
      expect(rusak.body.data.badge.status).toBe('DATA_WARNING');
      expect(rusak.body.data.verified).toBe(false);

      const al = await request(app).get('/api/v1/alerts?unacknowledged=true').set(auth(akun.tokens.admin));
      expect(al.body.data.items.some((x) => x.tokenId === t.A && x.alertType === 'hash_mismatch')).toBe(true);

      await query(`UPDATE batches SET final_weight_kg = final_weight_kg - 1 WHERE token_id = $1`, [t.A]);
      const pulih = await request(app).get(`/api/v1/verify/kode/${await kodeQr(t.A)}`);
      expect(pulih.body.data.badge.status).toBe('VERIFIED');
    });
  });

  describe('file IPFS (foto dan metadata)', () => {
    // PNG 1x1 + byte acak di belakang IEND, supaya CID-nya baru di setiap run.
    const png = () =>
      Buffer.concat([
        Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'),
        Buffer.from(`uji-${Date.now()}-${Math.random()}`),
      ]);

    it('foto yang diunggah tercatat di ipfs_files dan bisa dibuka lewat URL dari API', async () => {
      const up = await request(app)
        .post('/api/v1/upload/photo')
        .set(auth(akun.tokens.distributor))
        .attach('photo', png(), { filename: 'bukti.png', contentType: 'image/png' });
      expect(up.status).toBe(201);
      const { cid, url } = up.body.data;
      expect(new URL(url).pathname).toBe(`/api/v1/files/${cid}`);

      const { rows } = await query('SELECT kind, mime_type, uploaded_by FROM ipfs_files WHERE cid = $1', [cid]);
      expect(rows[0]).toMatchObject({ kind: 'photo', mime_type: 'image/png', uploaded_by: akun.ids.distributor });

      const file = await request(app).get(new URL(url).pathname);
      expect(file.status).toBe(200);
      expect(file.headers['content-type']).toBe('image/png');
      expect(file.headers['content-security-policy']).toMatch(/sandbox/);
    });

    it('metadata batch yang di-mint ikut tercatat', async () => {
      const a = (await lihat(t.A)).body.data;
      const { rows } = await query('SELECT kind, mime_type FROM ipfs_files WHERE cid = $1', [a.chain.metadataCid]);
      expect(rows[0]).toEqual({ kind: 'metadata', mime_type: 'application/json' });
    });

    it('CID yang tidak diunggah backend tidak dilayani', async () => {
      const res = await request(app).get('/api/v1/files/bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy');
      expect(res.status).toBe(404);
    });
  });

  describe('distributor (F-06 / F-10)', () => {
    it('menerima batch lewat tokenId dari QR -> distributed, riwayat serah terima muncul di halaman publik', async () => {
      const res = await request(app)
        .post(`/api/v1/batches/${t.A}/accept`)
        .set(auth(akun.tokens.distributor))
        .send({ condition: 'Baik', notes: 'Karung utuh' });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('distributed');
      expect(res.body.data.chainResult).toMatchObject({ condition: 'OK' });

      const v = await request(app).get(`/api/v1/verify/kode/${await kodeQr(t.A)}`);
      expect(v.body.data.custody).toHaveLength(1);
      expect(v.body.data.custody[0]).toMatchObject({ type: 'received', condition: 'Baik', distributorName: 'TEST CV Distributor' });

      const lagi = await request(app).post(`/api/v1/batches/${t.A}/accept`).set(auth(akun.tokens.distributor)).send({ condition: 'Baik' });
      expect(lagi.status).toBe(409);
    });

    it('hasil IoT yang terlambat untuk batch final tidak dipakai dan memicu alert', async () => {
      const r = await kirimHasil(t.A, HASIL.below);
      expect(r.status).toBe(202);
      expect(r.body.data.reason).toBe('batch_sudah_final');
    });
  });

  describe('jalur tidak normal', () => {
    it('AC-13: "Giling Selesai" tanpa hasil IoT -> setelah batas waktu tetap tercatat dengan iot_data_flag=false', async () => {
      const f = await request(app).post(`/api/v1/batches/${t.B}/milling/finish`).set(auth(akun.tokens.operator));
      expect(f.body.data.finalization).toMatchObject({ finalized: false, waitingFor: 'menunggu_hasil_iot' });

      await query(`UPDATE batches SET finish_requested_at = now() - interval '10 minutes' WHERE token_id = $1`, [t.B]);
      await finalizeTimedOut();

      const b = await tungguStatus(app, akun.tokens.operator, t.B, 'on_chain_minted');
      expect(b.quality).toMatchObject({ qualityClass: null, iotDataFlag: false });
      expect(b.unitCount).toBe(50); // berat input 250 kg / 5 kg

      const v = await request(app).get(`/api/v1/verify/kode/${await kodeQr(t.B)}`);
      expect(v.body.data.badge.status).toBe('VERIFIED');
      expect(v.body.data.iot.dataFlag).toBe(false);
    });

    it('di bawah SNI -> tetap tercatat on-chain dengan tingkat mutunya', async () => {
      const c = await daftar();
      t.C = c.body.data.tokenId;
      expect(c.body.data.status).toBe('milling');

      const r = await kirimHasil(t.C, HASIL.below);
      expect(r.body.data.finalization).toMatchObject({ finalized: true, outcome: 'passed' });

      const b = await tungguStatus(app, akun.tokens.operator, t.C, 'on_chain_minted');
      expect(b.quality).toMatchObject({ qualityClass: 'Sedang', qualityClassLabel: 'Sedang' });
      expect(b.rejection).toBeNull();

      const kode = await kodeQr(t.C);
      const v = await request(app).get(`/api/v1/verify/kode/${kode}`);
      expect(v.body.data.badge.status).toBe('VERIFIED');
      expect(v.body.data.product.qualityClassLabel).toBe('Sedang');
      expect(v.body.data.quality.meetsSni).toBe(false);
      expect((await request(app).get(`/api/v1/qr/${kode}`)).status).toBe(200);
    });

    it('batch yang belum tercatat di blockchain: NOT_RECORDED dan QR tidak bisa dibuat', async () => {
      const x = await daftar();
      t.E = x.body.data.tokenId;
      const batal = await request(app)
        .post(`/api/v1/batches/${x.body.data.tokenId}/cancel`)
        .set(auth(akun.tokens.operator))
        .send({ reason: 'Uji' });
      expect(batal.status).toBe(200);
      const kode = await kodeQr(x.body.data.tokenId);
      expect((await request(app).get(`/api/v1/verify/kode/${kode}`)).body.data.badge.status).toBe('NOT_RECORDED');
      expect((await request(app).get(`/api/v1/qr/${kode}`)).status).toBe(409);
    });

    it('parameter kurang -> menunggu input manual QA -> lolos setelah diisi', async () => {
      const d = await daftar();
      t.D = d.body.data.tokenId;

      const r = await kirimHasil(t.D, HASIL.tanpaBendaAsing);
      expect(r.body.data.finalization).toMatchObject({ finalized: false, missingParams: ['foreignMatterPct'] });

      // Nilai di luar batas wajar ditolak dengan nama field polos (bukan
      // "metrics.<kunci>"), supaya form manual bisa menampilkannya.
      const salah = await request(app)
        .patch(`/api/v1/batches/${t.D}/quality`)
        .set(auth(akun.tokens.operator))
        .send({ foreignMatterPct: 500 });
      expect(salah.status).toBe(400);
      expect(salah.body.error.details).toEqual([expect.objectContaining({ field: 'foreignMatterPct' })]);

      // Butir beras yang diuji bukan syarat kelas: menyimpannya saja tidak menutup batch.
      const butir = await request(app)
        .patch(`/api/v1/batches/${t.D}/quality`)
        .set(auth(akun.tokens.operator))
        .send({ testedGrainCount: 1000 });
      expect(butir.body.data.finalization).toMatchObject({ finalized: false, missingParams: ['foreignMatterPct'] });

      const q = await request(app)
        .patch(`/api/v1/batches/${t.D}/quality`)
        .set(auth(akun.tokens.operator))
        .send({ foreignMatterPct: 0.015 });
      expect(q.body.data.finalization).toMatchObject({ finalized: true, outcome: 'passed' });

      const b = await tungguStatus(app, akun.tokens.operator, t.D, 'on_chain_minted');
      expect(b.quality.sources).toMatchObject({ headRicePct: 'iot', foreignMatterPct: 'manual', testedGrainCount: 'manual' });
      expect(b.quality.params.testedGrainCount).toBe(1000);
      expect(b.quality.qualityClass).toBe('Premium');
      expect(b.quality.rulesetVersion).toBe('jejakpangan-5-tingkat-v1');
    });

    it('distributor menolak (F-10) -> badge DITOLAK di halaman publik', async () => {
      const res = await request(app)
        .post(`/api/v1/batches/${t.D}/reject`)
        .set(auth(akun.tokens.distributor))
        .send({ reason: 'Beras berbau tidak normal / apek' });
      expect(res.body.data).toMatchObject({ status: 'rejected' });
      expect(res.body.data.rejection.source).toBe('distributor');

      const v = await request(app).get(`/api/v1/verify/kode/${await kodeQr(t.D)}`);
      expect(v.body.data.badge.status).toBe('REJECTED');
      expect(v.body.data.custody[0]).toMatchObject({ type: 'rejected', reason: 'Beras berbau tidak normal / apek' });
    });

    it('scan tidak wajar -> alert: batch ditolak, scan berlebih, lonjakan; tidak berulang', async () => {
      const alertScan = async () => {
        const al = await request(app).get('/api/v1/alerts?unacknowledged=true&limit=100').set(auth(akun.tokens.admin));
        return al.body.data.items.filter((x) => x.alertType.startsWith('scan_'));
      };
      const pindai = async (tokenId) => request(app).get(`/api/v1/verify/kode/${await kodeQr(tokenId)}`);
      const isiScan = (tokenId, n, umur) =>
        query(
          `INSERT INTO scan_logs (batch_id, verified, scanned_at)
           SELECT batch_id, true, now() - $3::interval FROM batches, generate_series(1, $2) WHERE token_id = $1`,
          [tokenId, n, umur]
        );

      // t.D sudah ditolak distributor dan dipindai di test sebelumnya.
      expect((await alertScan()).filter((x) => x.tokenId === t.D).map((x) => x.alertType)).toEqual(['scan_rejected_batch']);

      // t.A: 48 kemasan x 5 = 240. Scan lama (di luar jendela lonjakan) + 1 scan baru.
      await isiScan(t.A, 240, '2 days');
      await pindai(t.A);
      const berlebih = (await alertScan()).filter((x) => x.tokenId === t.A);
      expect(berlebih).toHaveLength(1);
      expect(berlebih[0]).toMatchObject({ alertType: 'scan_excess', thresholdValue: 240 });

      // t.B: 20 scan dalam beberapa menit terakhir.
      await isiScan(t.B, 19, '1 minute');
      await pindai(t.B);
      await pindai(t.B);
      expect((await alertScan()).filter((x) => x.tokenId === t.B).map((x) => x.alertType)).toEqual(['scan_burst']);

      // Scan berikutnya tidak membuat alert ganda.
      await pindai(t.A);
      await pindai(t.D);
      expect((await alertScan()).filter((x) => [t.A, t.D].includes(x.tokenId))).toHaveLength(2);

      // ?jenis=scan hanya mengembalikan alert scan; Monitoring IoT tidak memuatnya.
      const saring = await request(app).get('/api/v1/alerts?jenis=scan&limit=100').set(auth(akun.tokens.admin));
      expect(saring.body.data.items.length).toBeGreaterThanOrEqual(3);
      expect(saring.body.data.items.every((x) => x.alertType.startsWith('scan_'))).toBe(true);
      const monitor = await request(app).get('/api/v1/iot/monitor').set(auth(akun.tokens.admin));
      expect(monitor.body.data.problems.some((p) => p.type?.startsWith('scan_'))).toBe(false);
      expect((await request(app).get('/api/v1/alerts?jenis=lain').set(auth(akun.tokens.admin))).status).toBe(400);
    });

    it('pembatalan: batch antre dan batch yang sedang digiling', async () => {
      const e = await daftar();
      const f = await daftar();
      expect(e.body.data.status).toBe('milling');
      expect(f.body.data.status).toBe('queued');

      const bf = await request(app).post(`/api/v1/batches/${f.body.data.tokenId}/cancel`).set(auth(akun.tokens.operator)).send({ reason: 'Salah input' });
      expect(bf.body.data.rejection).toMatchObject({ source: 'cancelled' });

      const be = await request(app).post(`/api/v1/batches/${e.body.data.tokenId}/cancel`).set(auth(akun.tokens.operator)).send({ reason: 'Mesin rusak' });
      expect(be.body.data.status).toBe('rejected');

      const q = mesinDi(await request(app).get('/api/v1/milling/queue').set(auth(akun.tokens.operator)));
      expect(q.active).toBeNull();
    });
  });

  describe('burn batch uji', () => {
    it('admin mem-burn batch tercatat -> hilang dari daftar dan laporan, halaman publik DIBATALKAN, QR ditolak', async () => {
      const r = await daftar();
      expect(r.body.data.status).toBe('milling');
      const tokenId = r.body.data.tokenId;
      expect((await kirimHasil(tokenId, HASIL.premium)).status).toBe(201);
      const minted = await tungguStatus(app, akun.tokens.operator, tokenId, 'on_chain_minted');
      expect(minted.availableActions).not.toContain('burn');

      const admin = (await lihat(tokenId, akun.tokens.admin)).body.data;
      expect(admin.availableActions).toContain('burn');

      const burn = (token, body) => request(app).post(`/api/v1/batches/${tokenId}/burn`).set(auth(token)).send(body);
      expect((await burn(akun.tokens.operator, { reason: 'Batch uji gladi', confirmTokenId: tokenId })).status).toBe(403);
      expect((await burn(akun.tokens.admin, { reason: 'Batch uji gladi', confirmTokenId: tokenId + 1 })).status).toBe(400);
      expect((await burn(akun.tokens.admin, { reason: '', confirmTokenId: tokenId })).status).toBe(400);

      const ok = await burn(akun.tokens.admin, { reason: 'Batch uji gladi', confirmTokenId: tokenId });
      expect(ok.status).toBe(200);
      expect(ok.body.data.status).toBe('burned');
      expect(ok.body.data.burn).toMatchObject({ reason: 'Batch uji gladi' });
      expect(ok.body.data.burn.txHash).toMatch(/^0x[0-9a-f]{64}$/);
      expect(ok.body.data.qr).toBeNull();
      expect(ok.body.data.history.some((e) => e.eventType === 'burned')).toBe(true);

      // Idempoten: burn kedua tidak membuat transaksi baru.
      const lagi = await burn(akun.tokens.admin, { reason: 'Batch uji gladi', confirmTokenId: tokenId });
      expect(lagi.status).toBe(200);
      expect(lagi.body.data.chainResult.alreadyBurned).toBe(true);

      // Halaman publik: hanya bukti pembatalan, tanpa data produk maupun alasan internal.
      const v = await request(app).get(`/api/v1/verify/kode/${await kodeQr(tokenId)}`);
      expect(v.body.data.badge.status).toBe('BURNED');
      expect(v.body.data.verified).toBe(false);
      expect(v.body.data.product).toBeNull();
      expect(v.body.data.sensor).toBeNull();
      expect(v.body.data.blockchain.burnTxHash).toBe(ok.body.data.burn.txHash);
      expect(JSON.stringify(v.body.data)).not.toMatch(/Batch uji gladi|TEST Pak Darmo/);

      expect((await request(app).get(`/api/v1/qr/${await kodeQr(tokenId)}?format=png`)).status).toBe(409);
      expect(
        (await request(app).post(`/api/v1/batches/${tokenId}/accept`).set(auth(akun.tokens.distributor)).send({ condition: 'Baik' })).status
      ).toBe(409);

      const biasa = await request(app).get('/api/v1/batches?limit=100').set(auth(akun.tokens.admin));
      expect(biasa.body.data.items.some((b) => b.tokenId === tokenId)).toBe(false);
      const arsip = await request(app).get('/api/v1/batches?status=burned&limit=100').set(auth(akun.tokens.admin));
      expect(arsip.body.data.items.some((b) => b.tokenId === tokenId)).toBe(true);

      const ringkas = await request(app).get('/api/v1/reports/summary').set(auth(akun.tokens.admin));
      expect(ringkas.body.data.batch.burned).toBeGreaterThanOrEqual(1);
    });

    it('batch yang belum tercatat on-chain tidak bisa di-burn', async () => {
      const r = await daftar();
      const tokenId = r.body.data.tokenId;
      const res = await request(app)
        .post(`/api/v1/batches/${tokenId}/burn`)
        .set(auth(akun.tokens.admin))
        .send({ reason: 'Batch uji gladi', confirmTokenId: tokenId });
      expect(res.status).toBe(409);
      await request(app).post(`/api/v1/batches/${tokenId}/cancel`).set(auth(akun.tokens.operator)).send({ reason: 'Selesai uji' });
    });
  });

  describe('hak akses', () => {
    it('setiap role hanya bisa melakukan aksinya sendiri', async () => {
      expect((await daftar().set(auth(akun.tokens.distributor))).status).toBe(403);
      expect((await request(app).post(`/api/v1/batches/${t.B}/accept`).set(auth(akun.tokens.operator)).send({ condition: 'Baik' })).status).toBe(403);
      expect((await lihat(t.E, akun.tokens.distributor)).status).toBe(403);
      expect((await request(app).get('/api/v1/farmers').set(auth(akun.tokens.distributor))).status).toBe(403);
      expect((await lihat('bukan-id')).status).toBe(404);
    });
  });

  describe('manajemen pengguna (F-09)', () => {
    const daftarUser = (params) => request(app).get('/api/v1/users').query(params).set(auth(akun.tokens.admin));

    it('mencari nama, nomor HP, dan alamat wallet; jumlah per role tidak ikut filter', async () => {
      const nama = await daftarUser({ q: 'test cv distri' });
      expect(nama.status).toBe(200);
      expect(nama.body.data.items.map((u) => u.id)).toContain(akun.ids.distributor);
      expect(nama.body.data.items.every((u) => /test cv distri/i.test(u.name))).toBe(true);
      expect(nama.body.data.roleCounts.distributor).toBeGreaterThanOrEqual(1);
      expect(nama.body.data.roleCounts.mill_operator).toBeGreaterThanOrEqual(1);

      const hp = await daftarUser({ q: akun.phones.admin.slice(-6) });
      expect(hp.body.data.items.map((u) => u.id)).toContain(akun.ids.admin);

      const wallet = await daftarUser({ q: akun.operatorWallet.address.slice(2, 12).toUpperCase(), role: 'mill_operator' });
      expect(wallet.body.data.items.map((u) => u.id)).toEqual([akun.ids.operator]);
    });

    it('% dan _ dicari sebagai karakter biasa, bukan pola', async () => {
      const res = await daftarUser({ q: '%_' });
      expect(res.status).toBe(200);
      expect(res.body.data.items.every((u) => [u.name, u.phone, u.walletAddress].some((v) => v?.includes('%_')))).toBe(true);
    });
  });

  describe('laporan (F-09 / F-11)', () => {
    it('ringkasan dan CSV bulanan', async () => {
      const s = await request(app).get('/api/v1/reports/summary').set(auth(akun.tokens.admin));
      expect(s.body.data.batch.byStatus).toHaveProperty('onChainMinted');

      const csv = await request(app).get('/api/v1/reports/monthly?format=csv').set(auth(akun.tokens.admin));
      expect(csv.headers['content-type']).toMatch(/text\/csv/);
      expect(csv.text).toContain(`\n${t.A},`);
    });

    it('PDF bulanan dan penolakan diunduh sebagai berkas', async () => {
      for (const [jalur, nama] of [['monthly', 'jejakpangan-batch'], ['rejections', 'jejakpangan-penolakan']]) {
        const pdf = await request(app)
          .get(`/api/v1/reports/${jalur}?format=pdf&month=2026-11`)
          .set(auth(akun.tokens.admin))
          .buffer(true)
          .parse((res, cb) => {
            const potongan = [];
            res.on('data', (c) => potongan.push(c));
            res.on('end', () => cb(null, Buffer.concat(potongan)));
          });
        expect(pdf.status).toBe(200);
        expect(pdf.headers['content-type']).toBe('application/pdf');
        expect(pdf.headers['content-disposition']).toBe(`attachment; filename="${nama}-2026-11.pdf"`);
        expect(pdf.body.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4');
      }
    });
  });
});
