import { describe, it, expect } from 'vitest';
import { bandingkanKodeUnit } from '../src/lib/urut.js';
import {
  CONTOH_DOKUMEN,
  METRIK_DIKIRIM,
  deviceDariTopik,
  ingestIdUntuk,
  nasibRespons,
  petakan,
} from '../scripts/jembatan-ricegrader.mjs';

const TOPIK = 'ricegrader/ricegrader-001/telemetry';
const kirim = (payload) => petakan(TOPIK, JSON.stringify(payload));

describe('petakan: telemetry RiceGrader v1 -> POST /iot/results', () => {
  it('contoh payload dokumen bagian 9.3', () => {
    const { ok, body } = kirim(CONTOH_DOKUMEN);
    expect(ok).toBe(true);
    expect(body).toMatchObject({
      deviceId: 'ricegrader-001',
      ingestId: 'ricegrader-001:SAMPLE-1795621920005',
      recordedAt: '2026-11-27T13:00:00.000Z',
      grainCount: 1000,
      metrics: { moistureContentPct: 13.5, headRicePct: 72, brokenGrainPct: 18, menirPct: 7 },
    });
    // batch_id RiceGrader bukan batch JejakPangan: Backend memakai batch yang sedang digiling.
    expect(body).not.toHaveProperty('batchId');
  });

  it('persentase sama dengan dashboard RiceGrader (1020 butir)', () => {
    const { body } = kirim({
      ...CONTOH_DOKUMEN,
      batch_id: 'BATCH-20261125-001',
      timestamp: '2026-11-25T15:52:00.005Z',
      classification: { total_grains: 1020, intact: 720, broken: 200, menir: 70, yellow: 20, damaged: 10 },
    });
    expect(body.metrics).toEqual({ moistureContentPct: 13.5, headRicePct: 70.59, brokenGrainPct: 19.61, menirPct: 6.86 });
    expect(body.ricegrader).toMatchObject({ yellowPct: 1.96, damagedPct: 0.98, batchId: 'BATCH-20261125-001' });
  });

  it('hanya mengirim metrik yang aktif di metric_definitions', () => {
    expect(Object.keys(kirim(CONTOH_DOKUMEN).body.metrics).sort(bandingkanKodeUnit)).toEqual([...METRIK_DIKIRIM].sort(bandingkanKodeUnit));
  });

  it('jumlah kategori kurang dari total tetap diterima (dokumen 10.1)', () => {
    const { ok } = kirim({ ...CONTOH_DOKUMEN, classification: { ...CONTOH_DOKUMEN.classification, total_grains: 1005 } });
    expect(ok).toBe(true);
  });

  it.each([
    ['bukan JSON', 'bukan json{', /bukan objek JSON/],
    ['schema_version lain', JSON.stringify({ ...CONTOH_DOKUMEN, schema_version: 2 }), /schema_version 2/],
    ['device_id beda dengan topik', JSON.stringify({ ...CONTOH_DOKUMEN, device_id: 'ricegrader-002' }), /beda dengan topik/],
    ['timestamp bukan ISO', JSON.stringify({ ...CONTOH_DOKUMEN, timestamp: '25/11/2026 15:52' }), /ISO 8601/],
    ['kadar air hilang', JSON.stringify({ ...CONTOH_DOKUMEN, moisture: { unit: 'percent' } }), /moisture.value/],
    [
      'kategori melebihi total',
      JSON.stringify({ ...CONTOH_DOKUMEN, classification: { ...CONTOH_DOKUMEN.classification, total_grains: 900 } }),
      /melebihi total_grains/,
    ],
  ])('%s: ditandai bermasalah, payload asli ikut dikirim', (_judul, teks, pola) => {
    const hasil = petakan(TOPIK, teks);
    expect(hasil.ok).toBe(false);
    expect(hasil.masalah.join('; ')).toMatch(pola);
    expect(hasil.body.deviceId).toMatch(/^ricegrader-00[12]$/);
    expect(hasil.body.ricegrader.payload).toBeDefined();
    // Tanpa metrics/recordedAt: Backend menolak (400) dan menyimpannya di orphan_readings.
    expect(hasil.body).not.toHaveProperty('metrics');
  });
});

describe('ingestIdUntuk', () => {
  it('stabil untuk sampel yang sama', () => {
    expect(ingestIdUntuk('ricegrader-001', 'SAMPLE-1')).toBe(ingestIdUntuk('ricegrader-001', 'SAMPLE-1'));
  });

  it('tidak pernah melebihi 64 karakter', () => {
    const panjang = ingestIdUntuk('ricegrader-001', 'S'.repeat(100));
    expect(panjang.length).toBeLessThanOrEqual(64);
    expect(panjang).toBe(ingestIdUntuk('ricegrader-001', 'S'.repeat(100)));
  });
});

describe('deviceDariTopik', () => {
  it('membaca device_id dari topik telemetry', () => {
    expect(deviceDariTopik(TOPIK)).toBe('ricegrader-001');
    expect(deviceDariTopik('ricegrader/ricegrader-001/status')).toBeNull();
  });
});

describe('nasibRespons: kapan PUBACK dikirim', () => {
  it.each([201, 200, 202])('HTTP %i: selesai', (s) => expect(nasibRespons(s)).toBe('selesai'));
  it.each([400, 413, 422])('HTTP %i: ditolak permanen, tetap di-ack', (s) => expect(nasibRespons(s)).toBe('ditolak'));
  it.each([401, 403, 404, 408, 429, 500, 502, 503])('HTTP %i: diulang, data tidak dibuang', (s) =>
    expect(nasibRespons(s)).toBe('ulangi')
  );
});
