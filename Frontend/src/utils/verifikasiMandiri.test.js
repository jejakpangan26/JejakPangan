import { describe, expect, it } from 'vitest';
import {
  bandingkanTampilan,
  base32,
  canonicalize,
  cidBisaDiperiksa,
  cidRawDariBytes,
  hashDariMetadata,
  samaPersis,
} from './verifikasiMandiri';

// Golden vector yang sama dengan Backend/test/hash-v2.test.js (VECTOR_LENGKAP).
// Kalau test ini merah, browser akan menghitung hash berbeda dari Backend dan
// "Periksa sendiri" salah menuduh data dirusak.
const CID = 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy';
const HASH_INPUT = {
  hashVersion: '2',
  batchId: '12',
  farmerId: 'PTN-7K2M9QXA',
  riceVariety: 'IR64',
  harvestDate: '2026-09-01',
  qualityClass: 'Premium',
  weightKg: '250.50',
  unitCount: '50',
  moistureContentPct: '13.40',
  millingDegreePct: '100.00',
  headRicePct: '86.25',
  brokenGrainPct: '12.10',
  menirPct: '0.40',
  paddyGrainPer100g: '1.00',
  foreignMatterPct: '0.015',
};
const VECTOR_LENGKAP = '7cb43403e0c5dbb4fb1cc505dd6247c95370be534a6917584e445ed21a730fef';

const SENSOR = {
  deviceId: 'ricegrader-001',
  sampleId: 'SAMPLE-1',
  measuredAt: '2026-09-01T03:00:00.000Z',
  grainCount: 1000,
  sampleCount: 1,
  values: [{ key: 'headRicePct', label: 'Butir kepala', unit: '%', value: 86.25 }],
};

const METADATA = {
  name: 'JejakPangan Batch #12',
  properties: { hashVersion: '2', hashInput: HASH_INPUT, origin: { villageName: 'Desa Uji' }, sensor: SENSOR },
};

// Bentuk respons GET /verify untuk batch yang sama.
const VERIFY = {
  batchId: 12,
  product: { riceVariety: 'IR64', harvestDate: '2026-09-01', qualityClass: 'Premium', weightKg: 250.5, unitCount: 50 },
  origin: { villageName: 'Desa Uji' },
  quality: {
    params: [
      { key: 'moistureContentPct', label: 'Kadar air', value: 13.4 },
      { key: 'millingDegreePct', label: 'Derajat sosoh', value: 100 },
      { key: 'headRicePct', label: 'Butir kepala', value: 86.25 },
      { key: 'brokenGrainPct', label: 'Butir patah', value: 12.1 },
      { key: 'menirPct', label: 'Butir menir', value: 0.4 },
      { key: 'paddyGrainPer100g', label: 'Butir gabah', value: 1 },
      { key: 'foreignMatterPct', label: 'Benda asing', value: 0.015 },
    ],
  },
  sensor: SENSOR,
};

describe('hash dari metadata (sama dengan Backend hash v2)', () => {
  it('golden vector batch lengkap', async () => {
    expect(await hashDariMetadata(METADATA, CID)).toBe(VECTOR_LENGKAP);
  });

  it('canonicalize menolak angka, sama seperti Backend', () => {
    expect(() => canonicalize({ a: 1 })).toThrow(TypeError);
    expect(canonicalize({ b: '2', a: 'é' })).toBe('{"a":"é","b":"2"}');
  });

  it('metadata tanpa hashInput ditolak', async () => {
    await expect(hashDariMetadata({ properties: {} }, CID)).rejects.toThrow(/hashInput/);
  });
});

describe('CID raw (bafkrei...)', () => {
  it('vektor "hello world" (dicocokkan dengan pustaka multiformats)', async () => {
    const cid = await cidRawDariBytes(new TextEncoder().encode('hello world'));
    expect(cid).toBe('bafkreifzjut3te2nhyekklss27nh3k72ysco7y32koao5eei66wof36n5e');
  });

  it('base32 RFC 4648 tanpa padding', () => {
    expect(base32(new TextEncoder().encode('foobar'))).toBe('mzxw6ytboi');
    expect(base32(new Uint8Array())).toBe('');
  });

  it('hanya CID raw sha2-256 yang dihitung ulang di browser', () => {
    expect(cidBisaDiperiksa(CID)).toBe(true);
    expect(cidBisaDiperiksa('bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi')).toBe(false);
    expect(cidBisaDiperiksa('bafysim123')).toBe(false);
  });
});

describe('bandingkanTampilan', () => {
  it('semua data yang tampil sama dengan yang terkunci', () => {
    const b = bandingkanTampilan(VERIFY, METADATA);
    expect(b.filter((x) => !x.cocok)).toEqual([]);
    expect(b.length).toBe(6 + 7 + 1 + 1);
  });

  it('angka yang diubah server ketahuan', () => {
    const palsu = { ...VERIFY, product: { ...VERIFY.product, weightKg: 251 } };
    const beda = bandingkanTampilan(palsu, METADATA).filter((x) => !x.cocok);
    expect(beda.map((x) => x.label)).toEqual(['Berat (kg)']);
    expect(beda[0]).toMatchObject({ tampil: '251.00', terkunci: '250.50' });
  });

  it('parameter kosong ditampilkan sebagai N/A sesuai hash', () => {
    const meta = { ...METADATA, properties: { ...METADATA.properties, hashInput: { ...HASH_INPUT, paddyGrainPer100g: 'N/A' } } };
    const v = {
      ...VERIFY,
      quality: { params: VERIFY.quality.params.map((p) => (p.key === 'paddyGrainPer100g' ? { ...p, value: null } : p)) },
    };
    expect(bandingkanTampilan(v, meta).every((x) => x.cocok)).toBe(true);
  });

  it('ringkasan sensor yang diubah ketahuan', () => {
    const v = { ...VERIFY, sensor: { ...SENSOR, grainCount: 2000 } };
    const beda = bandingkanTampilan(v, METADATA).filter((x) => !x.cocok);
    expect(beda.map((x) => x.label)).toEqual(['Ringkasan sensor']);
  });

  it('batch lama: derajat sosoh di metadata yang tidak ditampilkan lagi bukan perbedaan', () => {
    const sosoh = { key: 'millingDegreePct', label: 'Derajat sosoh', unit: '%', value: 95 };
    const lama = { ...METADATA, properties: { ...METADATA.properties, sensor: { ...SENSOR, values: [sosoh, ...SENSOR.values] } } };
    expect(bandingkanTampilan(VERIFY, lama).every((x) => x.cocok)).toBe(true);

    const diubah = { ...VERIFY, sensor: { ...SENSOR, values: [{ ...SENSOR.values[0], value: 99 }] } };
    expect(bandingkanTampilan(diubah, lama).filter((x) => !x.cocok).map((x) => x.label)).toEqual(['Ringkasan sensor']);
  });

  it('metadata lama tanpa properties.sensor: baris sensor dilewati, bukan dianggap berbeda', () => {
    const lama = { ...METADATA, properties: { hashVersion: '2', hashInput: HASH_INPUT, origin: { villageName: 'Desa Uji' } } };
    const b = bandingkanTampilan(VERIFY, lama);
    expect(b.some((x) => x.label === 'Ringkasan sensor')).toBe(false);
    expect(b.every((x) => x.cocok)).toBe(true);
  });

  it('samaPersis tidak peduli urutan kunci', () => {
    expect(samaPersis({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
    expect(samaPersis({ a: 1 }, { a: 2 })).toBe(false);
    expect(samaPersis(null, undefined)).toBe(true);
  });
});
