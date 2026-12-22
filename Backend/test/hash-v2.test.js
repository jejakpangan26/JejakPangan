import { describe, it, expect } from 'vitest';
import { bandingkanKodeUnit } from '../src/lib/urut.js';
import { computeHash, inputFromRow, publicHashInput, HASH_VERSION, NA } from '../src/services/hash/v2.js';
import { CURRENT_HASH_VERSION, hashFromRow } from '../src/services/hash/index.js';

// ═══════════════════════════════════════════════════════════════════════
// GOLDEN VECTORS hash v2 (PRD v1.2).
//
// Nilai di bawah SUDAH DIKUNCI dan sudah dicocokkan dengan implementasi
// independen (Python: json.dumps(sort_keys=True, separators=(',',':')) +
// hashlib.sha256) -- bukti bahwa pihak ketiga bisa memverifikasi hash dari
// metadata IPFS tanpa kode JejakPangan.
//
// Kalau test ini merah, itu bukan test-nya yang salah: perubahan itu akan
// membuat semua batch v2 yang sudah on-chain gagal verifikasi. Buat v3.js.
// ═══════════════════════════════════════════════════════════════════════

const INPUT = {
  tokenId: 12,
  farmerId: 'PTN-7K2M9QXA',
  riceVariety: 'IR64',
  harvestDate: '2026-09-01',
  moistureContentPct: 13.4,
  millingDegreePct: 100,
  headRicePct: 86.25,
  brokenGrainPct: 12.1,
  menirPct: 0.4,
  paddyGrainPer100g: 1,
  foreignMatterPct: 0.015,
  qualityClass: 'Premium',
  weightKg: 250.5,
  unitCount: 50,
  ipfsCid: 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy',
};

const VECTOR_LENGKAP = '7cb43403e0c5dbb4fb1cc505dd6247c95370be534a6917584e445ed21a730fef';
const VECTOR_TANPA_IOT = '239383a3e04067eccda9534a66fb0779e8ce9d355685f282a12484a2021e5c22';

const TANPA_IOT = {
  ...INPUT,
  moistureContentPct: null,
  millingDegreePct: null,
  headRicePct: null,
  brokenGrainPct: null,
  menirPct: null,
  paddyGrainPer100g: null,
  foreignMatterPct: null,
  qualityClass: null,
};

// Bentuk baris database untuk input yang sama: NUMERIC datang sebagai string,
// BIGINT juga string.
const ROW = {
  hash_version: '2',
  token_id: '12',
  farmer_id: 'PTN-7K2M9QXA',
  rice_variety: 'IR64',
  harvest_date: '2026-09-01',
  moisture_content_pct: '13.40',
  milling_degree_pct: '100.00',
  head_rice_pct: '86.25',
  broken_grain_pct: '12.10',
  menir_pct: '0.40',
  paddy_grain_per_100g: '1.00',
  foreign_matter_pct: '0.015',
  quality_class: 'Premium',
  final_weight_kg: '250.50',
  unit_count: 50,
  metadata_cid: 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy',
};

describe('golden vectors hash v2', () => {
  it('batch lengkap', () => {
    const { hash, hashVersion } = computeHash(INPUT);
    expect(hashVersion).toBe('2');
    expect(hash).toBe(VECTOR_LENGKAP);
  });

  it('batch tanpa data IoT (AC-13): parameter mutu dan kelas jadi N/A', () => {
    const { hash, payload } = computeHash(TANPA_IOT);
    expect(hash).toBe(VECTOR_TANPA_IOT);
    expect(payload.qualityClass).toBe(NA);
    expect(payload.moistureContentPct).toBe(NA);
  });

  it('baris database (NUMERIC sebagai string) menghasilkan hash yang sama', () => {
    expect(computeHash(inputFromRow(ROW)).hash).toBe(VECTOR_LENGKAP);
    expect(hashFromRow(ROW).hash).toBe(VECTOR_LENGKAP);
  });

  it('versi berjalan adalah v2', () => {
    expect(HASH_VERSION).toBe('2');
    expect(CURRENT_HASH_VERSION).toBe('2');
  });
});

describe('isi payload sesuai PRD v1.2', () => {
  it('memuat tepat field PRD + hashVersion, tanpa nama petani dan tanpa salt', () => {
    const { payload } = computeHash(INPUT);
    expect(Object.keys(payload).sort(bandingkanKodeUnit)).toEqual(
      [
        'batchId', 'brokenGrainPct', 'farmerId', 'foreignMatterPct', 'harvestDate', 'hashVersion', 'headRicePct',
        'ipfsCID', 'menirPct', 'millingDegreePct', 'moistureContentPct', 'paddyGrainPer100g', 'qualityClass',
        'riceVariety', 'unitCount', 'weightKg',
      ].sort(bandingkanKodeUnit)
    );
  });

  it('batchId yang di-hash adalah tokenId publik, bukan UUID', () => {
    expect(computeHash(INPUT).payload.batchId).toBe('12');
    expect(() => computeHash({ ...INPUT, tokenId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' })).toThrow(/tokenId/);
  });

  it('benda asing tiga desimal: 0,024% tidak dibulatkan jadi 0,02% (batas Premium)', () => {
    expect(computeHash({ ...INPUT, foreignMatterPct: 0.024 }).payload.foreignMatterPct).toBe('0.024');
  });

  it('publicHashInput = payload tanpa ipfsCID (untuk metadata IPFS)', () => {
    const pub = publicHashInput(INPUT);
    expect(pub.ipfsCID).toBeUndefined();
    expect(pub.batchId).toBe('12');
  });
});

describe('sensitivitas', () => {
  const beda = (patch) => computeHash({ ...INPUT, ...patch }).hash;

  it.each([
    ['berat', { weightKg: 250.51 }],
    ['jumlah kemasan', { unitCount: 51 }],
    ['kelas mutu', { qualityClass: 'MediumI' }],
    ['CID metadata', { ipfsCid: 'bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }],
    ['petani', { farmerId: 'PTN-0000000A' }],
    ['butir patah', { brokenGrainPct: 12.11 }],
  ])('%s berubah -> hash berubah', (_nama, patch) => {
    expect(beda(patch)).not.toBe(VECTOR_LENGKAP);
  });

  it('field wajib yang kosong ditolak, bukan di-hash diam-diam', () => {
    expect(() => computeHash({ ...INPUT, ipfsCid: null })).toThrow(/ipfsCid/);
    expect(() => computeHash({ ...INPUT, unitCount: 0 })).toThrow(/unitCount/);
  });
});

describe('hash unik lintas operator', () => {
  it('dua batch dengan isi sama milik operator berbeda tetap beda hash (tokenId global beda)', () => {
    // Nomor tampilan per operator (keduanya "Batch #1") tidak ikut di-hash;
    // yang di-hash adalah tokenId global.
    const operatorA = computeHash({ ...INPUT, tokenId: 73 });
    const operatorB = computeHash({ ...INPUT, tokenId: 74 });
    expect(operatorA.hash).not.toBe(operatorB.hash);
    expect(operatorA.payload).not.toHaveProperty('nomorOperator');
  });
});
