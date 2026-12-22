import { describe, expect, it } from 'vitest';
import { bagianAwal, bagianMasalah, kembaranAlat, komponenAlat, ringkasanBagian, susunDaftarBagian, varianSah } from './kembaranAlat';

const NOW = new Date('2026-11-29T03:00:00Z').getTime();
const menitLalu = (m) => new Date(NOW - m * 60_000).toISOString();
const DEFS = [
  { key: 'moistureContentPct', label: 'Kadar air', unit: '%', decimals: 2, validRange: { min: 0, max: 100 }, anomalyRange: { min: null, max: 14 } },
  { key: 'headRicePct', label: 'Butir kepala', unit: '%', decimals: 2, validRange: { min: 0, max: 100 }, anomalyRange: { min: 75, max: null } },
  { key: 'brokenGrainPct', label: 'Butir patah', unit: '%', decimals: 2, validRange: { min: 0, max: 100 }, anomalyRange: { min: null, max: 22 } },
  { key: 'menirPct', label: 'Butir menir', unit: '%', decimals: 2, validRange: { min: 0, max: 100 }, anomalyRange: { min: null, max: 5 } },
];
const HASIL = {
  id: 41,
  accepted: true,
  tokenId: 68,
  grainCount: 1000,
  recordedAt: menitLalu(3),
  metrics: { moistureContentPct: 13.5, headRicePct: 72, brokenGrainPct: 18, menirPct: 7 },
};
const alat = (ubah = {}) => ({ deviceId: 'ricegrader-001', isMillDevice: true, lastSeenAt: null, activeBatch: null, recentResults: [], ...ubah });
const kembar = (a, masalah = [], opsi = {}) => kembaranAlat(a, masalah, DEFS, { now: NOW, ...opsi });

const TIDAK_DIPANTAU_KECIL = ['konveyor', 'motor', 'driver', 'stepdown', 'catu', 'panel'];

describe('komponenAlat', () => {
  it('opsi kecil: tanpa separator; opsi sedang: separator dan motornya; tidak ada timbangan', () => {
    const kecil = komponenAlat('kecil').map((k) => k.id);
    const sedang = komponenAlat('sedang').map((k) => k.id);
    expect(kecil).not.toContain('separator');
    expect(sedang).toEqual(expect.arrayContaining(['separator', 'motorSeparator']));
    expect(sedang.filter((id) => !kecil.includes(id))).toEqual(['separator', 'motorSeparator', 'driverSeparator']);
    for (const ids of [kecil, sedang]) {
      expect(ids).not.toContain('timbangan');
      expect(ids).not.toContain('esp32');
    }
  });

  it('motor dan driver mengikuti opsinya', () => {
    const cari = (varian, id) => komponenAlat(varian).find((k) => k.id === id);
    expect(cari('kecil', 'motor').namaTeknis).toBe('Motor PG36');
    expect(cari('sedang', 'motor').namaTeknis).toBe('Motor PG45');
    expect(cari('kecil', 'driver').nama).toBe('Driver motor');
    expect(cari('sedang', 'driver').nama).toBe('Driver motor konveyor');
    expect(cari('sedang', 'driverSeparator').nama).toBe('Driver motor separator');
    for (const varian of ['kecil', 'sedang']) {
      for (const k of komponenAlat(varian)) expect(k.peran, `${varian}/${k.id}`).toBeTruthy();
    }
  });

  it('opsi tak dikenal jatuh ke opsi bawaan', () => {
    expect(varianSah('besar')).toBe('kecil');
    expect(varianSah(undefined)).toBe('kecil');
    expect(varianSah('toString')).toBe('kecil');
    expect(komponenAlat('besar')).toEqual(komponenAlat('kecil'));
  });
});

describe('kembaranAlat', () => {
  it('alat yang belum pernah terhubung: bagian data "belum", bagian mekanis & listrik "tidak dipantau"', () => {
    const { bagian, aliran, sampel, varian } = kembar(alat());
    expect(varian).toBe('kecil');
    expect(Object.keys(bagian)).toEqual(komponenAlat('kecil').map((k) => k.id));
    for (const id of ['sensorAir', 'kamera', 'stm32', 'pi', 'broker']) expect(bagian[id].kode).toBe('belum');
    for (const id of TIDAK_DIPANTAU_KECIL) expect(bagian[id]).toMatchObject({ kode: 'tidak_dipantau', nada: 'abu' });
    expect(bagian.karung.kode).toBe('kosong');
    expect(bagian.jejakpangan.kode).toBe('normal');
    expect(aliran).toEqual({ data: 'mati', beras: 'mati' });
    expect(sampel).toBeNull();
  });

  it('opsi sedang: separator dan motornya ikut, tidak dipantau', () => {
    const { bagian, varian } = kembar(alat(), [], { varian: 'sedang' });
    expect(varian).toBe('sedang');
    expect(Object.keys(bagian)).toEqual(komponenAlat('sedang').map((k) => k.id));
    for (const id of ['separator', 'motorSeparator', 'driverSeparator']) expect(bagian[id].kode).toBe('tidak_dipantau');
  });

  it('data baru saat batch digiling: semua normal, nilai terbaca, jalur mengalir', () => {
    const a = alat({ lastSeenAt: menitLalu(3), activeBatch: { tokenId: 68, millingStartedAt: menitLalu(20) }, recentResults: [HASIL] });
    const { bagian, aliran, sampel } = kembar(a);
    expect(bagian.karung).toMatchObject({ kode: 'bekerja', nada: 'hijau' });
    expect(bagian.karung.alasan).toContain('Batch #68');
    expect(bagian.sensorAir).toMatchObject({ kode: 'normal' });
    expect(bagian.sensorAir.nilai).toEqual([{ key: 'moistureContentPct', label: 'Kadar air', teks: '13,5%', nada: 'hijau', keterangan: 'Normal' }]);
    // Mutu di luar batas mewarnai nilainya, bukan status kesehatan kamera.
    expect(bagian.kamera.kode).toBe('normal');
    expect(bagian.kamera.nilai.map((n) => [n.key, n.nada])).toEqual([
      ['headRicePct', 'kuning'],
      ['brokenGrainPct', 'hijau'],
      ['menirPct', 'kuning'],
    ]);
    expect(bagian.kamera.alasan).toContain('1.000 butir');
    expect(bagian.stm32.kode).toBe('normal');
    expect(bagian.broker.kode).toBe('normal');
    expect(aliran).toEqual({ data: 'aktif', beras: 'aktif' });
    expect(sampel).toMatchObject({ id: 41, butir: 1000, tokenId: 68 });
  });

  it('data lebih dari sehari: "tidak ada kabar", nilai terakhir tetap ditampilkan', () => {
    const { bagian, aliran } = kembar(alat({ lastSeenAt: menitLalu(60 * 30), recentResults: [{ ...HASIL, recordedAt: menitLalu(60 * 30) }] }));
    expect(bagian.pi.kode).toBe('diam');
    expect(bagian.broker.alasan).toMatch(/Raspberry Pi\/jembatan terputus/);
    expect(bagian.sensorAir.nilai[0].teks).toBe('13,5%');
    expect(aliran.data).toBe('mati');
  });

  it('batch digiling tapi alat belum mengirim hasil untuknya: menunggu', () => {
    const a = alat({ lastSeenAt: menitLalu(120), activeBatch: { tokenId: 70, millingStartedAt: menitLalu(10) }, recentResults: [{ ...HASIL, recordedAt: menitLalu(120) }] });
    const { bagian } = kembar(a);
    expect(bagian.pi.kode).toBe('menunggu');
    expect(bagian.karung.kode).toBe('bekerja');
  });

  it('masalah dipetakan ke bagian yang tepat; alert yang sudah ditandai diabaikan', () => {
    const masalah = [
      { id: 'o1', source: 'orphan', type: 'hasil_tidak_valid', fromDevice: true, deviceId: 'ricegrader-001', at: menitLalu(5), details: ['moisture.value bukan angka'] },
      { id: 'a1', source: 'alert', type: 'metric_anomaly', fromDevice: true, deviceId: 'ricegrader-001', metricKey: 'headRicePct', at: menitLalu(30), acknowledgedAt: null },
      { id: 'a2', source: 'alert', type: 'sensor_silent', fromDevice: true, deviceId: 'ricegrader-001', at: menitLalu(50), acknowledgedAt: menitLalu(40) },
      { id: 'x', source: 'orphan', type: 'hasil_tidak_valid', fromDevice: true, deviceId: 'alat-lain', at: menitLalu(5), details: [] },
    ];
    const { bagian } = kembar(alat({ lastSeenAt: menitLalu(5), recentResults: [HASIL] }), masalah);
    expect(bagian.stm32).toMatchObject({ kode: 'rusak', nada: 'merah', alasan: 'Data dari alat tidak bisa dibaca.' });
    expect(bagian.stm32.masalah.map((m) => m.id)).toEqual(['o1']);
    expect(bagian.kamera).toMatchObject({ kode: 'perhatian', alasan: 'Mutu beras di luar batas normal.' });
    expect(bagian.pi.kode).toBe('normal');
    expect(bagian.broker.kode).toBe('normal');
  });

  it('alat berhenti mengirim: Raspberry Pi bermasalah, broker MQTT ikut perlu dicek', () => {
    const masalah = [{ id: 'a3', source: 'alert', type: 'sensor_silent', fromDevice: true, deviceId: 'ricegrader-001', at: menitLalu(5), acknowledgedAt: null }];
    const { bagian } = kembar(alat({ lastSeenAt: menitLalu(90), recentResults: [HASIL] }), masalah);
    expect(bagian.pi.kode).toBe('rusak');
    expect(bagian.broker.kode).toBe('perhatian');
  });

  it('data tanpa batch aktif menunjuk karung beras', () => {
    const masalah = [{ id: 'r1', source: 'result', type: 'tidak_ada_batch_aktif', fromDevice: true, deviceId: 'ricegrader-001', at: menitLalu(5) }];
    for (const varian of ['kecil', 'sedang']) {
      expect(kembar(alat({ lastSeenAt: menitLalu(5), recentResults: [HASIL] }), masalah, { varian }).bagian.karung.kode).toBe('perhatian');
    }
  });

  it('halaman gagal memuat data terbaru: bagian JejakPangan perlu dicek', () => {
    expect(kembar(alat(), [], { stale: true }).bagian.jejakpangan.kode).toBe('perhatian');
  });
});

describe('bagianMasalah', () => {
  it('nilai di luar kemampuan sensor menunjuk sensornya', () => {
    expect(bagianMasalah({ source: 'result', type: 'nilai_tidak_wajar', fromDevice: true, metrics: { moistureContentPct: 150, headRicePct: 72 } }, DEFS)).toEqual([{ id: 'sensorAir' }]);
  });

  it('payload rusak: rincian jembatan menentukan bagiannya', () => {
    const ke = (details) => bagianMasalah({ source: 'orphan', type: 'hasil_tidak_valid', fromDevice: true, details }).map((b) => b.id);
    expect(ke(['moisture.value bukan angka'])).toEqual(['stm32']);
    expect(ke(['classification.total_grains harus bilangan bulat > 0'])).toEqual(['kamera']);
    expect(ke(['timestamp bukan waktu ISO 8601'])).toEqual(['pi']);
    expect(ke([])).toEqual(['pi']);
  });

  it('alat ini tidak menimbang: masalah berat jatuh ke Raspberry Pi', () => {
    expect(bagianMasalah({ source: 'alert', type: 'weight_mismatch', fromDevice: true, metricKey: 'weightKg' })).toEqual([{ id: 'pi' }]);
    expect(bagianMasalah({ source: 'alert', type: 'metric_anomaly', fromDevice: true, metricKey: 'weightKg' })).toEqual([{ id: 'pi' }]);
  });

  it('hasil terlambat menunjuk broker MQTT', () => {
    expect(bagianMasalah({ source: 'alert', type: 'late_iot_result', fromDevice: true })).toEqual([{ id: 'broker' }]);
  });

  it('masalah data & blockchain menunjuk JejakPangan, bukan alat', () => {
    expect(bagianMasalah({ source: 'alert', type: 'hash_mismatch', fromDevice: false })).toEqual([{ id: 'jejakpangan' }]);
  });
});

describe('ringkasanBagian dan bagianAwal', () => {
  it('menyebut bagian yang bermasalah lebih dulu', () => {
    const masalah = [{ id: 'a3', source: 'alert', type: 'sensor_silent', fromDevice: true, deviceId: 'ricegrader-001', at: menitLalu(5), acknowledgedAt: null }];
    const { bagian } = kembar(alat({ lastSeenAt: menitLalu(90), recentResults: [HASIL] }), masalah);
    expect(ringkasanBagian(bagian)).toEqual({ nada: 'merah', teks: '1 bagian bermasalah: Raspberry Pi. 1 lainnya perlu dicek.' });
    expect(bagianAwal(bagian)).toBe('pi');
  });

  it('semua baik: kalimat normal dan Raspberry Pi dipilih', () => {
    for (const varian of ['kecil', 'sedang']) {
      const { bagian } = kembar(alat({ lastSeenAt: menitLalu(3), recentResults: [HASIL] }), [], { varian });
      expect(ringkasanBagian(bagian)).toEqual({ nada: 'hijau', teks: 'Semua bagian yang dipantau bekerja normal.' });
      expect(bagianAwal(bagian)).toBe('pi');
    }
  });

  it('alat baru: kalimat belum terhubung', () => {
    expect(ringkasanBagian(kembar(alat()).bagian).teks).toBe('Alat belum pernah mengirim data ke JejakPangan.');
  });
});

describe('susunDaftarBagian (QA-03)', () => {
  const komponen = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
  const bagian = {
    a: { kode: 'tidak_dipantau' },
    b: { kode: 'diam' },
    c: { kode: 'perhatian' },
    d: { kode: 'tidak_dipantau' },
  };

  it('yang perlu dicek paling atas, tidak dipantau dipisah', () => {
    const { utama, tidakDipantau } = susunDaftarBagian(komponen, bagian);
    expect(utama.map((k) => k.id)).toEqual(['c', 'b']);
    expect(tidakDipantau.map((k) => k.id)).toEqual(['a', 'd']);
  });
});
