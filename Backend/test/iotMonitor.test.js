import { describe, it, expect } from 'vitest';
import { susunMonitor } from '../src/services/iotMonitor.js';

const NOW = new Date('2026-11-29T03:00:00Z').getTime();
const menitLalu = (m) => new Date(NOW - m * 60_000).toISOString();
const kosong = { perangkat: [], hasil: [], statHasil: [], statReading: [], yatim: [], ditolak: [], alerts: [], aktif: [] };
const opsi = { millDeviceId: 'ricegrader-001', silenceSec: 300, now: NOW };

describe('susunMonitor', () => {
  it('alat penggilingan tetap tampil walau belum pernah mengirim data', () => {
    const { devices } = susunMonitor(kosong, opsi);
    expect(devices).toHaveLength(1);
    expect(devices[0]).toMatchObject({ deviceId: 'ricegrader-001', isMillDevice: true, registered: false, online: false, lastSeenAt: null });
  });

  it('online hanya bila melapor online dan terdengar dalam batas waktu', () => {
    const { devices } = susunMonitor(
      {
        ...kosong,
        perangkat: [
          { device_id: 'ricegrader-001', label: null, online: true, last_seen_at: menitLalu(2), last_status: null },
          { device_id: 'gateway-01', label: 'Simulator', online: true, last_seen_at: menitLalu(30), last_status: null },
        ],
      },
      opsi
    );
    expect(devices.map((d) => [d.deviceId, d.online])).toEqual([
      ['ricegrader-001', true], // alat penggilingan selalu di urutan pertama
      ['gateway-01', false],
    ]);
  });

  it('ringkasan 24 jam, batch aktif, dan hasil terakhir per alat', () => {
    const { devices } = susunMonitor(
      {
        ...kosong,
        perangkat: [{ device_id: 'ricegrader-001', label: null, online: true, last_seen_at: menitLalu(1), last_status: null }],
        statHasil: [{ device_id: 'ricegrader-001', total: 5, diterima: 4 }],
        aktif: [{ batch_id: 'uuid-68', token_id: '68', device_id: 'ricegrader-001', milling_started_at: menitLalu(10) }],
        hasil: [
          { id: '9', device_id: 'ricegrader-001', batch_id: 'uuid-68', token_id: '68', metrics: { moistureContentPct: 13.5 }, grain_count: 1020, accepted: true, note: null, recorded_at: menitLalu(1), received_at: menitLalu(1) },
        ],
      },
      opsi
    );
    expect(devices[0].stats24h).toEqual({ results: 5, accepted: 4, rejected: 1, readings: 0 });
    expect(devices[0].activeBatch).toMatchObject({ tokenId: 68 });
    expect(devices[0].recentResults[0]).toMatchObject({ id: 9, tokenId: 68, grainCount: 1020, accepted: true });
  });

  it('masalah dari tiga sumber digabung, terbaru di atas, dengan jenis yang tepat', () => {
    const { problems } = susunMonitor(
      {
        ...kosong,
        alerts: [
          { id: '3', alert_type: 'metric_anomaly', metric_key: 'moistureContentPct', actual_value: '15.10', threshold_value: '14', message: 'Kadar air di atas batas', acknowledged_at: null, created_at: menitLalu(30), batch_id: 'uuid-68', token_id: '68', device_id: 'ricegrader-001' },
          { id: '4', alert_type: 'hash_mismatch', metric_key: null, actual_value: null, threshold_value: null, message: 'Hash berubah', acknowledged_at: null, created_at: menitLalu(60), batch_id: 'uuid-60', token_id: '60', device_id: null },
        ],
        yatim: [
          { id: '7', device_id: 'ricegrader-001', reason: 'hasil_tidak_valid', payload: { ricegrader: { masalah: ['moisture.value bukan angka'] } }, received_at: menitLalu(5) },
        ],
        ditolak: [
          { id: '11', device_id: 'ricegrader-001', batch_id: null, token_id: null, note: 'ditolak: Nilai metrik tidak valid', metrics: { moistureContentPct: 150 }, received_at: menitLalu(10) },
          { id: '12', device_id: 'ricegrader-001', batch_id: null, token_id: null, note: 'tidak_ada_batch_aktif', metrics: {}, received_at: menitLalu(20) },
        ],
      },
      opsi
    );
    expect(problems.map((p) => [p.id, p.type])).toEqual([
      ['orphan-7', 'hasil_tidak_valid'],
      ['result-11', 'nilai_tidak_wajar'],
      ['result-12', 'tidak_ada_batch_aktif'],
      ['alert-3', 'metric_anomaly'],
      ['alert-4', 'hash_mismatch'],
    ]);
    expect(problems.find((p) => p.id === 'orphan-7').details).toEqual(['moisture.value bukan angka']);
    expect(problems.find((p) => p.id === 'alert-3')).toMatchObject({ fromDevice: true, actualValue: 15.1, tokenId: 68, alertId: 3 });
    expect(problems.find((p) => p.id === 'alert-4')).toMatchObject({ fromDevice: false, deviceId: null });
  });
});
