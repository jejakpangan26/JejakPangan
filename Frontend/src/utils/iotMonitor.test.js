import { describe, expect, it } from 'vitest';
import {
  alatTampil,
  alertKeMasalah,
  bacaMetrik,
  hitungPerTingkat,
  kelompokkanMasalah,
  batasNormal,
  formatNilai,
  jenisDariCatatan,
  jenisMasalah,
  kalimatRingkas,
  masalahAktif,
  nilaiTidakWajar,
  relatif,
  rincianMasalah,
  ringkasSemua,
  sebutNamaAlat,
  statusAlat,
  urutkanAlat,
} from './iotMonitor';

const NOW = new Date('2026-11-29T03:00:00Z').getTime();
const menitLalu = (m) => new Date(NOW - m * 60_000).toISOString();
const KADAR_AIR = { key: 'moistureContentPct', label: 'Kadar air', unit: '%', decimals: 2, validRange: { min: 0, max: 100 }, anomalyRange: { min: null, max: 14 } };
const BUTIR_KEPALA = { key: 'headRicePct', label: 'Butir kepala', unit: '%', decimals: 2, validRange: { min: 0, max: 100 }, anomalyRange: { min: 75, max: null } };
const alat = (ubah = {}) => ({ deviceId: 'ricegrader-001', isMillDevice: true, lastSeenAt: null, activeBatch: null, ...ubah });

describe('statusAlat', () => {
  it('belum pernah terhubung', () => {
    expect(statusAlat(alat(), [], NOW)).toMatchObject({ kode: 'belum', nada: 'abu' });
  });

  it('normal bila ada data dalam 24 jam dan tanpa masalah', () => {
    expect(statusAlat(alat({ lastSeenAt: menitLalu(10) }), [], NOW)).toMatchObject({ kode: 'normal', nada: 'hijau', alasan: 'Data terakhir 10 menit lalu, tanpa masalah.' });
  });

  it('tidak ada kabar bila data terakhir lebih dari sehari', () => {
    expect(statusAlat(alat({ lastSeenAt: menitLalu(60 * 30) }), [], NOW)).toMatchObject({ kode: 'diam', label: 'Tidak ada kabar' });
  });

  it('menunggu hasil saat batch digiling dan alat belum mengirim sejak itu', () => {
    const s = statusAlat(alat({ lastSeenAt: menitLalu(120), activeBatch: { tokenId: 68, millingStartedAt: menitLalu(15) } }), [], NOW);
    expect(s).toMatchObject({ kode: 'menunggu', nada: 'abu' });
    expect(s.alasan).toContain('Batch #68');
  });

  it('masalah berat membuat alat bermasalah; alert yang sudah ditandai tidak dihitung', () => {
    const masalah = [
      { source: 'orphan', type: 'hasil_tidak_valid', deviceId: 'ricegrader-001', at: menitLalu(5) },
      { source: 'alert', type: 'sensor_silent', deviceId: 'ricegrader-001', at: menitLalu(50), acknowledgedAt: menitLalu(40) },
    ];
    expect(statusAlat(alat({ lastSeenAt: menitLalu(5) }), masalah, NOW)).toMatchObject({ kode: 'bermasalah', alasan: 'Data dari alat tidak bisa dibaca' });
  });

  it('masalah ringan membuat perlu dicek; data ditolak lebih dari 24 jam tidak dihitung', () => {
    const masalah = [
      { source: 'alert', type: 'metric_anomaly', deviceId: 'ricegrader-001', at: menitLalu(30), acknowledgedAt: null },
      { source: 'orphan', type: 'hasil_tidak_valid', deviceId: 'ricegrader-001', at: menitLalu(60 * 25) },
    ];
    expect(statusAlat(alat({ lastSeenAt: menitLalu(30) }), masalah, NOW)).toMatchObject({ kode: 'perlu_dicek', nada: 'kuning' });
  });
});

describe('ringkasSemua', () => {
  it('menghitung alat per status dan masalah aktif', () => {
    const daftar = [alat({ lastSeenAt: menitLalu(5) }), alat({ deviceId: 'gateway-01', isMillDevice: false })];
    const masalah = [{ source: 'result', type: 'nilai_tidak_wajar', deviceId: 'ricegrader-001', at: menitLalu(5) }];
    expect(ringkasSemua(daftar, masalah, NOW)).toEqual({ total: 2, aktifHariIni: 1, bermasalah: 1, perluDicek: 0, masalahAktif: 1 });
  });
});

describe('parameter mutu', () => {
  it('membaca nilai terhadap batas normal dan batas sensor', () => {
    expect(bacaMetrik(13.5, KADAR_AIR).status).toBe('normal');
    expect(bacaMetrik(15.1, KADAR_AIR)).toMatchObject({ status: 'tinggi', nada: 'kuning' });
    expect(bacaMetrik(15.1, KADAR_AIR).petunjuk).toMatch(/berjamur/);
    expect(bacaMetrik(70.59, BUTIR_KEPALA).status).toBe('rendah');
    expect(bacaMetrik(150, KADAR_AIR)).toMatchObject({ status: 'tidak_wajar', nada: 'merah' });
    expect(bacaMetrik(undefined, KADAR_AIR).status).toBe('kosong');
  });

  it('menulis nilai dan batas dengan satuan', () => {
    expect(formatNilai(13.5, KADAR_AIR)).toBe('13,5%');
    expect(batasNormal(KADAR_AIR)).toBe('maksimal 14%');
    expect(batasNormal(BUTIR_KEPALA)).toBe('minimal 75%');
  });

  it('menyebut parameter yang angkanya di luar kemampuan sensor', () => {
    expect(nilaiTidakWajar({ moistureContentPct: 150, headRicePct: 72 }, [KADAR_AIR, BUTIR_KEPALA])).toEqual([
      { key: 'moistureContentPct', label: 'Kadar air', teks: '150%', rentang: '0% sampai 100%' },
    ]);
  });
});

describe('jenis masalah', () => {
  it('memetakan catatan hasil yang ditolak', () => {
    expect(jenisDariCatatan('ditolak: Nilai metrik tidak valid')).toBe('nilai_tidak_wajar');
    expect(jenisDariCatatan('tidak_ada_batch_aktif')).toBe('tidak_ada_batch_aktif');
  });

  it('punya judul untuk setiap jenis, termasuk yang belum dikenal', () => {
    expect(jenisMasalah({ type: 'payload_tidak_valid' }).judul).toBe('Data dari alat tidak bisa dibaca');
    expect(jenisMasalah({ type: 'sesuatu_baru' }).judul).toBe('Kejadian lain');
  });

  it('alert aktif sampai ditandai; data ditolak aktif 24 jam', () => {
    expect(masalahAktif({ source: 'alert', acknowledgedAt: null, at: menitLalu(60 * 48) }, NOW)).toBe(true);
    expect(masalahAktif({ source: 'orphan', at: menitLalu(60 * 23) }, NOW)).toBe(true);
    expect(masalahAktif({ source: 'orphan', at: menitLalu(60 * 25) }, NOW)).toBe(false);
  });
});

describe('rincianMasalah', () => {
  const defs = [KADAR_AIR, BUTIR_KEPALA];

  it('anomali mutu: nilai, batas, dan petunjuk', () => {
    const r = rincianMasalah({ source: 'alert', type: 'metric_anomaly', metricKey: 'moistureContentPct', actualValue: 15.1, message: 'x' }, defs);
    expect(r[0]).toBe('Kadar air terukur 15,1% (batas normal maksimal 14%).');
    expect(r[1]).toMatch(/dikeringkan/);
  });

  it('nilai tidak wajar menyebut sensor yang bermasalah', () => {
    expect(rincianMasalah({ source: 'result', type: 'nilai_tidak_wajar', metrics: { moistureContentPct: 150 } }, defs)).toEqual([
      'Kadar air 150%, padahal sensor hanya bisa mengukur 0% sampai 100%.',
    ]);
  });

  it('data ditolak jembatan: rincian teknis ditujukan ke tim IoT', () => {
    expect(rincianMasalah({ source: 'orphan', type: 'hasil_tidak_valid', details: ['moisture.value bukan angka'] }, defs)).toEqual([
      'Untuk tim IoT: moisture.value bukan angka',
    ]);
  });
});

describe('relatif', () => {
  it('menulis waktu yang mudah dibaca', () => {
    expect(relatif(menitLalu(0), NOW)).toBe('baru saja');
    expect(relatif(menitLalu(5), NOW)).toBe('5 menit lalu');
    expect(relatif(menitLalu(180), NOW)).toBe('3 jam lalu');
    expect(relatif(menitLalu(60 * 50), NOW)).toBe('2 hari lalu');
    expect(relatif(null, NOW)).toBe('belum pernah');
  });
});

describe('kelompokkanMasalah (QA-02)', () => {
  const m = (id, type, at) => ({ id, type, at, source: 'alert' });

  it('menggabungkan alert sejenis menjadi satu kelompok dengan jumlah kejadian', () => {
    const grup = kelompokkanMasalah([
      m(1, 'tidak_ada_batch_aktif', '2026-12-22T01:00:00Z'),
      m(2, 'tidak_ada_batch_aktif', '2026-12-22T03:00:00Z'),
      m(3, 'tidak_ada_batch_aktif', '2026-12-22T02:00:00Z'),
    ]);
    expect(grup).toHaveLength(1);
    expect(grup[0].item.map((x) => x.id)).toEqual([2, 3, 1]);
    expect(grup[0].terbaru).toBe('2026-12-22T03:00:00Z');
  });

  it('mengurutkan dari tingkat terberat', () => {
    const tingkat = kelompokkanMasalah([
      m(1, 'tidak_ada_batch_aktif', '2026-12-22T05:00:00Z'),
      m(2, 'commit_failed', '2026-12-22T01:00:00Z'),
    ]).map((g) => g.tingkat);
    expect(tingkat[0]).toBe('bermasalah');
  });

  it('hitungPerTingkat menjumlah kejadian per tingkat', () => {
    const n = hitungPerTingkat([m(1, 'commit_failed', 'x'), m(2, 'commit_failed', 'x'), m(3, 'tidak_ada_batch_aktif', 'x')]);
    expect(n.bermasalah).toBe(2);
    expect(n.perhatian).toBe(1);
  });
});

describe('alertKeMasalah', () => {
  const dasar = {
    id: 7,
    batchId: 'b1',
    tokenId: 41,
    nomorOperator: 3,
    alertType: 'metric_anomaly',
    metricKey: 'moistureContentPct',
    actualValue: 15.8,
    thresholdValue: 14,
    message: 'Kadar air di atas batas',
    acknowledgedAt: null,
    createdAt: '2026-12-23T02:00:00Z',
  };

  it('memetakan item GET /alerts ke bentuk masalah', () => {
    const m = alertKeMasalah(dasar);
    expect(m).toMatchObject({
      id: 'alert-7',
      source: 'alert',
      type: 'metric_anomaly',
      fromDevice: true,
      alertId: 7,
      nomorOperator: 3,
      at: '2026-12-23T02:00:00Z',
    });
    expect(masalahAktif(m)).toBe(true);
    expect(jenisMasalah(m).judul).toBe('Mutu beras di luar batas normal');
  });

  it('alert yang sudah ditandai tidak aktif, alert data bukan dari alat', () => {
    const m = alertKeMasalah({ ...dasar, alertType: 'commit_failed', acknowledgedAt: '2026-12-23T03:00:00Z' });
    expect(m.fromDevice).toBe(false);
    expect(masalahAktif(m)).toBe(false);
  });

  it('alert sejenis tergabung dalam satu kelompok', () => {
    const grup = kelompokkanMasalah([alertKeMasalah(dasar), alertKeMasalah({ ...dasar, id: 8 })]);
    expect(grup).toHaveLength(1);
    expect(grup[0].item).toHaveLength(2);
  });
});

describe('urutkanAlat', () => {
  it('menaruh alat yang perlu dilihat di atas dan mempertahankan urutan untuk status yang sama', () => {
    const daftar = [
      alat({ deviceId: 'ricegrader-003' }),
      alat({ deviceId: 'ricegrader-002', lastSeenAt: menitLalu(5) }),
      alat({ deviceId: 'ricegrader-001', lastSeenAt: menitLalu(60 * 72) }),
      alat({ deviceId: 'ricegrader-004', lastSeenAt: menitLalu(10) }),
    ];
    const hasil = urutkanAlat(daftar, [], NOW);
    expect(hasil.map((h) => h.alat.deviceId)).toEqual(['ricegrader-002', 'ricegrader-004', 'ricegrader-003', 'ricegrader-001']);
    expect(hasil[0].status.kode).toBe('normal');
  });

  it('daftar kosong tetap aman', () => {
    expect(urutkanAlat()).toEqual([]);
  });
});

describe('kalimatRingkas', () => {
  it('menyebut hanya angka yang bukan nol', () => {
    expect(kalimatRingkas({ total: 3, bermasalah: 0, perluDicek: 1, masalahAktif: 2 })).toBe('3 alat, 1 perlu dicek, 2 masalah belum ditangani.');
    expect(kalimatRingkas({ total: 1, bermasalah: 0, perluDicek: 0, masalahAktif: 0 })).toBe('1 alat, tidak ada masalah.');
    expect(kalimatRingkas({ total: 0 })).toBe('Belum ada alat terdaftar.');
  });
});

describe('alatTampil', () => {
  const urut = ['rg-10', 'rg-3', 'rg-2', 'rg-1'].map((deviceId) => ({ alat: alat({ deviceId }), status: {} }));
  const id = (daftar) => daftar.map((u) => u.alat.deviceId);

  it('selalu urut nama, angka dibaca sebagai angka', () => {
    expect(id(alatTampil(urut))).toEqual(['rg-1', 'rg-2', 'rg-3', 'rg-10']);
  });

  it('saat diringkas menyimpan yang paling mendesak dan alat yang sedang dibuka', () => {
    expect(id(alatTampil(urut, 'rg-10', 2))).toEqual(['rg-3', 'rg-10']);
    expect(id(alatTampil(urut, 'rg-1', 2))).toEqual(['rg-1', 'rg-10']);
  });

  it('tidak mengubah daftar asal', () => {
    alatTampil(urut, 'rg-1', 2);
    expect(id(urut)).toEqual(['rg-10', 'rg-3', 'rg-2', 'rg-1']);
  });
});

describe('sebutNamaAlat', () => {
  const m = (...daftar) => daftar.map((deviceId) => ({ deviceId }));

  it('menyebut paling banyak dua nama tanpa pengulangan', () => {
    expect(sebutNamaAlat(m('rg-1', 'rg-1'))).toBe('rg-1');
    expect(sebutNamaAlat(m('rg-2', 'rg-1'))).toBe('rg-1 dan rg-2');
    expect(sebutNamaAlat(m('rg-4', 'rg-2', 'rg-1', 'rg-3'))).toBe('rg-1, rg-2, dan 2 alat lain');
  });

  it('kosong bila masalahnya tidak berasal dari alat', () => {
    expect(sebutNamaAlat(m(null))).toBe('');
  });
});
