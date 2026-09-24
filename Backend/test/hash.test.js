import { describe, it, expect } from 'vitest';
// Hash v1 dipanggil langsung dari modulnya: sejak PRD v1.2 versi berjalan adalah
// v2, tapi batch v1 yang sudah tercatat tetap harus terverifikasi dengan v1.
import { computeHash, HASH_VERSION } from '../src/services/hash/v1.js';
import { verifyHash } from '../src/services/hash/index.js';
import { canonicalize, normalizeName, decimal } from '../src/services/hash/canonical.js';

// ═══════════════════════════════════════════════════════════════════════
// GOLDEN VECTORS — jawaban atas butir no.05 dokumen review.
//
// Nilai hash di bawah ini SUDAH DIKUNCI. Kalau ada perubahan pada logika
// hashing yang membuat test ini merah, itu bukan test-nya yang perlu
// diperbaiki -- itu perubahan yang akan membuat semua batch lama gagal
// verifikasi selamanya.
//
// Kalau perubahan itu memang disengaja: naikkan HASH_VERSION, buat modul
// v2.js baru, dan BIARKAN v1 apa adanya. Batch lama tetap diverifikasi
// dengan versi yang dipakai saat dicatat.
//
// Tanpa test ini, KPI "hash integrity check pass rate 100%" di PRD §7.1
// cuma klaim yang tidak bisa dibuktikan.
// ═══════════════════════════════════════════════════════════════════════

const BATCH = {
  batch_id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  farmer_name: '  Budi   Santoso ',
  rice_variety: 'IR64',
  harvest_date: '2026-09-01',
  weight_kg: 250.5,
  ipfs_cid: 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
  grade: 'PREMIUM',
  grading_ruleset_version: 'bapanas-2023.1',
  hash_salt: '9f86d081884c7d659a2feaa0c55ad015',
};

const METRICS = {
  kadar_air_pct: 13.4,
  bulir_utuh_pct: 92.1,
  bulir_patah_pct: 5.35,
  benda_asing_count: 0,
};

const DECIMALS = {
  kadar_air_pct: 2,
  bulir_utuh_pct: 2,
  bulir_patah_pct: 2,
  benda_asing_count: 0,
};

const VECTOR_1 = 'b9d9efdd4400ddc958c074f64a4cfe4c6ee7bffd146d0545d1beec641a134d23';
const VECTOR_2 = '16ff6be5aa7515c50d191c726b45351832cddb522fcefdeacecd00538b522579';

describe('golden vectors hash v1', () => {
  it('batch lengkap menghasilkan hash yang sudah dikunci', () => {
    const { hash, hashVersion } = computeHash(BATCH, METRICS, { metricDecimals: DECIMALS });
    expect(hashVersion).toBe('1');
    expect(hash).toBe(VECTOR_1);
  });

  it('batch tanpa data IoT sama sekali (fallback AC-13) juga dikunci', () => {
    const { hash } = computeHash(
      { ...BATCH, ipfs_cid: null, grade: 'UNGRADED', grading_ruleset_version: null },
      {}
    );
    expect(hash).toBe(VECTOR_2);
  });

  it('HASH_VERSION modul v1 tidak berubah tanpa disengaja', () => {
    expect(HASH_VERSION).toBe('1');
  });
});

describe('determinisme — hal yang tidak boleh mengubah hash', () => {
  it('urutan kunci metrik tidak berpengaruh', () => {
    const acak = {
      benda_asing_count: 0,
      bulir_patah_pct: 5.35,
      kadar_air_pct: 13.4,
      bulir_utuh_pct: 92.1,
    };
    expect(computeHash(BATCH, acak, { metricDecimals: DECIMALS }).hash).toBe(VECTOR_1);
  });

  it('kapitalisasi dan spasi berlebih di nama petani tidak berpengaruh', () => {
    const variasi = ['BUDI SANTOSO', 'budi santoso', '  Budi  Santoso  ', 'Budi Santoso'];
    for (const nama of variasi) {
      expect(computeHash({ ...BATCH, farmer_name: nama }, METRICS, { metricDecimals: DECIMALS }).hash).toBe(
        VECTOR_1
      );
    }
  });

  it('tanggal dengan komponen waktu dipotong ke YYYY-MM-DD', () => {
    const withTime = { ...BATCH, harvest_date: '2026-09-01T07:30:00.000Z' };
    expect(computeHash(withTime, METRICS, { metricDecimals: DECIMALS }).hash).toBe(VECTOR_1);
  });

  // Regresi: driver pg pernah mengembalikan kolom DATE sebagai objek Date,
  // dan `String(date).slice(0,10)` menghasilkan 'Thu Sep 01' -- teks lokal,
  // bukan tanggal. Hash-nya tetap "cocok" karena kedua sisi sama-sama salah,
  // jadi bug ini tidak terlihat sampai response API dibaca manusia.
  //
  // Test ini memastikan objek Date menghasilkan hash yang SAMA dengan string
  // 'YYYY-MM-DD' yang setara.
  it('objek Date menghasilkan hash yang sama dengan string tanggalnya', () => {
    const asDate = { ...BATCH, harvest_date: new Date(2026, 8, 1) }; // 1 Sep 2026 waktu lokal
    expect(computeHash(asDate, METRICS, { metricDecimals: DECIMALS }).hash).toBe(VECTOR_1);
  });

  it('tanggal yang tidak bisa dibaca ditolak, bukan diam-diam dipotong', () => {
    const rusak = { ...BATCH, harvest_date: 'Thu Sep 01 2026' };
    expect(() => computeHash(rusak, METRICS, { metricDecimals: DECIMALS })).toThrow(/YYYY-MM-DD/);
  });
});

describe('sensitivitas — hal yang HARUS mengubah hash', () => {
  it('berat berbeda menghasilkan hash berbeda', () => {
    expect(computeHash({ ...BATCH, weight_kg: 250.51 }, METRICS, { metricDecimals: DECIMALS }).hash).not.toBe(
      VECTOR_1
    );
  });

  it('satu metrik berubah sedikit pun menghasilkan hash berbeda', () => {
    const ubah = { ...METRICS, kadar_air_pct: 13.41 };
    expect(computeHash(BATCH, ubah, { metricDecimals: DECIMALS }).hash).not.toBe(VECTOR_1);
  });

  it('salt berbeda menghasilkan hash berbeda (butir no.10)', () => {
    const lain = { ...BATCH, hash_salt: '0123456789abcdef0123456789abcdef' };
    expect(computeHash(lain, METRICS, { metricDecimals: DECIMALS }).hash).not.toBe(VECTOR_1);
  });

  it('grade berbeda menghasilkan hash berbeda', () => {
    expect(computeHash({ ...BATCH, grade: 'MEDIUM' }, METRICS, { metricDecimals: DECIMALS }).hash).not.toBe(
      VECTOR_1
    );
  });
});

describe('verifyHash', () => {
  it('cocok bila data tidak berubah', () => {
    const hasil = verifyHash({
      batch: { ...BATCH, hash_version: '1' },
      metrics: METRICS,
      expectedHash: VECTOR_1,
      options: { metricDecimals: DECIMALS },
    });
    expect(hasil.matches).toBe(true);
  });

  it('tidak cocok bila data batch diubah di DB tanpa update chain (AC-07)', () => {
    const hasil = verifyHash({
      batch: { ...BATCH, hash_version: '1', weight_kg: 999 },
      metrics: METRICS,
      expectedHash: VECTOR_1,
      options: { metricDecimals: DECIMALS },
    });
    expect(hasil.matches).toBe(false);
    expect(hasil.computed).not.toBe(hasil.expected);
  });

  it('versi hash yang tidak dikenal ditolak dengan jelas', () => {
    expect(() =>
      verifyHash({ batch: { ...BATCH, hash_version: '99' }, metrics: {}, expectedHash: 'x' })
    ).toThrow(/tidak dikenal/);
  });
});

describe('canonicalize', () => {
  it('mengurutkan kunci objek', () => {
    expect(canonicalize({ b: '2', a: '1' })).toBe('{"a":"1","b":"2"}');
  });

  it('menolak angka JavaScript mentah', () => {
    expect(() => canonicalize({ a: 1.1 })).toThrow(/Angka tidak boleh/);
  });

  it('menolak undefined alih-alih membuangnya diam-diam', () => {
    expect(() => canonicalize({ a: undefined })).toThrow(/undefined/);
  });

  it('menormalkan string ke NFC', () => {
    // 'é' sebagai satu code point vs 'e' + combining acute -- terlihat sama,
    // byte-nya beda. Tanpa normalisasi, dua nama identik bisa beda hash.
    const nfc = 'é';
    const nfd = 'é';
    expect(canonicalize({ a: nfc })).toBe(canonicalize({ a: nfd }));
  });
});

describe('helper', () => {
  it('normalizeName merapatkan spasi dan menurunkan kapital', () => {
    expect(normalizeName('  Siti   Aminah  ')).toBe('siti aminah');
  });

  it('decimal memberi jumlah digit tetap', () => {
    expect(decimal(250.5, 2)).toBe('250.50');
    expect(decimal(0, 0)).toBe('0');
  });

  it('decimal menolak nilai yang bukan angka', () => {
    expect(() => decimal('bukan-angka')).toThrow(/tidak valid/);
  });
});
