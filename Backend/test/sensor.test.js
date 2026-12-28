import { describe, expect, it } from 'vitest';
import { ringkasSensor } from '../src/services/sensor.js';
import { buildMetadata } from '../src/services/commit.js';
import { publicHashInput, inputFromRow } from '../src/services/hash/v2.js';

// Baris iot_results seperti yang dibaca ambilHasilSensor(): hasil RiceGrader
// lewat jembatan (ingestId "<device>:<sample_id>").
const HASIL_RICEGRADER = {
  device_id: 'ricegrader-001',
  ingest_id: 'ricegrader-001:SAMPLE-1795968818912',
  metrics: { moistureContentPct: 13.4, headRicePct: 88.5, brokenGrainPct: 10.8, menirPct: 0.4 },
  grain_count: 1000,
  recorded_at: new Date('2026-12-01T03:15:00.000Z'),
  jumlah_sampel: 2,
};

const BATCH = {
  batch_id: '6f1c0c55-2f43-4b7e-9d0a-1b2c3d4e5f60',
  token_id: '69',
  hash_version: '2',
  farmer_id: 'PTN-7K2M9QXA',
  rice_variety: 'IR64',
  harvest_date: '2026-11-30',
  moisture_content_pct: '13.40',
  milling_degree_pct: '100.00',
  head_rice_pct: '88.50',
  broken_grain_pct: '10.80',
  menir_pct: '0.40',
  paddy_grain_per_100g: '0.00',
  foreign_matter_pct: '0.005',
  quality_class: 'Premium',
  final_weight_kg: '250.00',
  unit_count: 50,
  grading_ruleset_version: 'sni-6128-2020',
  iot_data_flag: true,
  quality_sources: { moistureContentPct: 'iot', headRicePct: 'iot', brokenGrainPct: 'iot', menirPct: 'iot', millingDegreePct: 'manual', paddyGrainPer100g: 'manual', foreignMatterPct: 'manual' },
  mill_name: null,
  metadata_cid: null,
};

describe('ringkasSensor', () => {
  it('memetakan hasil RiceGrader menjadi ringkasan untuk metadata dan halaman verifikasi', () => {
    expect(ringkasSensor(HASIL_RICEGRADER)).toEqual({
      deviceId: 'ricegrader-001',
      sampleId: 'SAMPLE-1795968818912',
      measuredAt: '2026-12-01T03:15:00.000Z',
      grainCount: 1000,
      sampleCount: 2,
      values: [
        { key: 'moistureContentPct', label: 'Kadar air', unit: '%', value: 13.4 },
        { key: 'headRicePct', label: 'Butir kepala', unit: '%', value: 88.5 },
        { key: 'brokenGrainPct', label: 'Butir patah', unit: '%', value: 10.8 },
        { key: 'menirPct', label: 'Butir menir', unit: '%', value: 0.4 },
      ],
    });
  });

  it('ingestId tanpa awalan device dipakai apa adanya; metrik non-mutu diabaikan', () => {
    const r = ringkasSensor({
      ...HASIL_RICEGRADER,
      device_id: 'gateway-01',
      ingest_id: 'sample-7',
      grain_count: null,
      metrics: { weightKg: 240.5, headRicePct: 86 },
    });
    expect(r.sampleId).toBe('sample-7');
    expect(r.grainCount).toBeNull();
    expect(r.values).toEqual([{ key: 'headRicePct', label: 'Butir kepala', unit: '%', value: 86 }]);
  });

  it('derajat sosoh yang tersimpan di hasil lama tidak ikut ringkasan', () => {
    const r = ringkasSensor({ ...HASIL_RICEGRADER, metrics: { millingDegreePct: 95, headRicePct: 86 } });
    expect(r.values.map((v) => v.key)).toEqual(['headRicePct']);
  });

  it('tanpa hasil IoT -> null', () => {
    expect(ringkasSensor(null)).toBeNull();
  });
});

describe('buildMetadata dengan ringkasan sensor', () => {
  const sensor = ringkasSensor(HASIL_RICEGRADER);

  it('ringkasan sensor dan sumber parameter ikut masuk properties', () => {
    const m = buildMetadata(BATCH, null, [], sensor);
    expect(m.properties.sensor).toEqual(sensor);
    expect(m.properties.qualitySources).toEqual(BATCH.quality_sources);
    expect(m.attributes).toContainEqual({ trait_type: 'Alat sensor mutu', value: 'ricegrader-001' });
    expect(m.attributes).toContainEqual({ trait_type: 'Butir beras yang diuji', value: 1000 });
    // Batch lama (ruleset sni-6128-2020) tetap mencantumkan butir gabahnya.
    expect(m.attributes).toContainEqual({ trait_type: 'Butir gabah', value: 0 });
  });

  it('butir beras yang diuji dari kolom batch didahulukan daripada ringkasan sensor', () => {
    const m = buildMetadata({ ...BATCH, tested_grain_count: 850 }, null, [], sensor);
    expect(m.attributes).toContainEqual({ trait_type: 'Butir beras yang diuji', value: 850 });
  });

  it('hashInput tidak berubah oleh ringkasan sensor (hash v2 tetap)', () => {
    const tanpa = buildMetadata(BATCH, null, [], null);
    const dengan = buildMetadata(BATCH, null, [], sensor);
    expect(dengan.properties.hashInput).toEqual(tanpa.properties.hashInput);
    expect(dengan.properties.hashInput).toEqual(publicHashInput(inputFromRow(BATCH)));
  });

  it('deterministik: input sama menghasilkan dokumen yang sama persis (CID tetap saat pin ulang)', () => {
    const a = JSON.stringify(buildMetadata(BATCH, null, [], ringkasSensor(HASIL_RICEGRADER)));
    const b = JSON.stringify(buildMetadata(BATCH, null, [], ringkasSensor({ ...HASIL_RICEGRADER })));
    expect(a).toBe(b);
  });

  it('batch tanpa hasil IoT: sensor null, tanpa atribut alat', () => {
    const m = buildMetadata({ ...BATCH, iot_data_flag: false }, null, [], null);
    expect(m.properties.sensor).toBeNull();
    expect(m.attributes.some((x) => x.trait_type === 'Alat sensor mutu')).toBe(false);
  });
});
