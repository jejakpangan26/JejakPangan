import { createServer } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Aedes } from 'aedes';
import mqtt from 'mqtt';

// ═══════════════════════════════════════════════════════════════════════
// Jalur MQTT ujung ke ujung dengan broker aedes di dalam proses test:
//   backend menerbitkan state (retained) + perintah start -> perangkat tiruan
//   mengirim reading dan hasil akhir -> batch dinilai, dicatat on-chain ->
//   perangkat menerima perintah stop dan state kosong.
//
// Modul aplikasi diimpor SETELAH MQTT_URL diisi, karena config dibaca saat
// modul pertama kali dimuat.
// ═══════════════════════════════════════════════════════════════════════

const broker = await Aedes.createBroker();
const server = createServer(broker.handle);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

process.env.MQTT_URL = `mqtt://127.0.0.1:${port}`;
process.env.MQTT_CLIENT_ID = `jp-test-${process.pid}`;

const { dbSiap, siapkanAkun, bersihkan, bersihkanSisaMesinUji, buatPetani, tungguStatus, HASIL } = await import('./helpers/fixtures.js');
const { createApp } = await import('../src/app.js');
const { pool, query } = await import('../src/db/pool.js');
const { startMqtt, stopMqtt, mqttStatus } = await import('../src/services/mqtt.js');
const { ingestReading, ingestResult, ingestStatus } = await import('../src/services/iot.js');
const { registerBatch } = await import('../src/services/milling.js');
const { todayJakarta } = await import('../src/lib/dates.js');

const siap = await dbSiap();
const app = createApp();
const DEVICE = 'gateway-test';
const topik = (k) => `jejakpangan/devices/${DEVICE}/${k}`;

async function tunggu(cek, timeoutMs = 10_000) {
  const batas = Date.now() + timeoutMs;
  while (Date.now() < batas) {
    const hasil = await cek();
    if (hasil) return hasil;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('Waktu tunggu habis');
}

describe.skipIf(!siap)('jalur MQTT (PRD v1.2 §5.1)', () => {
  let akun;
  let perangkat;
  const diterima = { state: [], cmd: [] };

  beforeAll(async () => {
    await bersihkanSisaMesinUji();
    akun = await siapkanAkun(app);

    startMqtt({ readings: ingestReading, result: ingestResult, status: ingestStatus });
    await tunggu(() => mqttStatus().connected);

    perangkat = await mqtt.connectAsync(`mqtt://127.0.0.1:${port}`, { clientId: 'sim-gateway-test' });
    perangkat.on('message', (topic, buf) => {
      const pesan = JSON.parse(buf.toString('utf8'));
      if (topic === topik('state')) diterima.state.push(pesan);
      if (topic === topik('cmd')) diterima.cmd.push(pesan);
    });
    await perangkat.subscribeAsync([topik('state'), topik('cmd')], { qos: 1 });
  });

  afterAll(async () => {
    await perangkat?.endAsync();
    await stopMqtt();
    if (akun) await bersihkan(akun);
    await pool.end();
    await new Promise((r) => broker.close(r));
    server.close();
  });

  it('status perangkat lewat MQTT tercatat', async () => {
    await perangkat.publishAsync(topik('status'), JSON.stringify({ online: true, firmware: 'test' }), { qos: 1 });
    const row = await tunggu(async () => (await query('SELECT * FROM iot_devices WHERE device_id = $1', [DEVICE])).rows[0]);
    expect(row).toMatchObject({ online: true, last_status: { online: true, firmware: 'test' } });
  });

  it('batch baru -> perangkat menerima state retained dan perintah start', async () => {
    const farmerId = await buatPetani(app, akun.tokens.operator);
    const { batch, started } = await registerBatch(
      { millingType: 'sosoh_putih', farmerId, riceVariety: 'Pandan Wangi', harvestDate: todayJakarta(), weightKg: 300, packageSizeKg: 10 },
      { id: akun.ids.operator }
    );
    expect(started).toBe(true);
    const tokenId = Number(batch.token_id);

    const start = await tunggu(() => diterima.cmd.find((c) => c.cmd === 'start' && c.batchId === tokenId));
    expect(start.batchUuid).toBe(batch.batch_id);
    const state = await tunggu(() => diterima.state.find((s) => s.activeBatch?.tokenId === tokenId));
    expect(state.activeBatch.batchUuid).toBe(batch.batch_id);

    // Reading lalu hasil akhir, keduanya lewat MQTT.
    await perangkat.publishAsync(
      topik('readings'),
      JSON.stringify({ ingestId: `mqtt-r-${Date.now()}`, recordedAt: new Date().toISOString(), metrics: { moistureContentPct: 13.1, weightKg: 150 } }),
      { qos: 1 }
    );
    await perangkat.publishAsync(
      topik('result'),
      JSON.stringify({ ingestId: `mqtt-h-${Date.now()}`, recordedAt: new Date().toISOString(), batchId: tokenId, metrics: HASIL.premium }),
      { qos: 1 }
    );

    const akhir = await tungguStatus(app, akun.tokens.operator, tokenId, 'on_chain_minted');
    expect(akhir.quality.qualityClass).toBe('Premium');
    expect(akhir.unitCount).toBe(24); // floor(240,5 kg / 10 kg)

    const stop = await tunggu(() => diterima.cmd.find((c) => c.cmd === 'stop' && c.batchId === tokenId));
    expect(stop.outcome).toBe('passed');
    await tunggu(() => diterima.state.at(-1)?.activeBatch === null);

    const readings = await (await import('supertest')).default(app)
      .get(`/api/v1/iot/readings/${tokenId}`)
      .set({ Authorization: `Bearer ${akun.tokens.operator}` });
    expect(readings.body.data.items).toHaveLength(1);
  });

  it('payload rusak dari perangkat tidak menjatuhkan backend', async () => {
    await perangkat.publishAsync(topik('readings'), 'bukan json', { qos: 1 });
    await perangkat.publishAsync(topik('result'), JSON.stringify({ metrics: {} }), { qos: 1 });
    await new Promise((r) => setTimeout(r, 500));
    expect(mqttStatus().connected).toBe(true);
  });
});
