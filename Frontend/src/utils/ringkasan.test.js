import { describe, expect, it } from 'vitest';
import { alurBatch, perluTindakan, persen, selisihHarian } from './ringkasan';

const SUMMARY = {
  batch: {
    total: 86,
    byStatus: { draft: 3, queued: 2, milling: 1, iotComplete: 4, onChainMinted: 21, distributed: 47, rejected: 8 },
    rejectedBy: { quality: 5, distributor: 2, cancelled: 1 },
  },
};

describe('alurBatch', () => {
  it('menyusun tahap sesuai urutan alur, dengan jumlah dan persen', () => {
    const a = alurBatch(SUMMARY.batch);
    expect(a.tahap.map((t) => [t.status, t.jumlah])).toEqual([
      ['queued', 2],
      ['milling', 1],
      ['iot_complete', 4],
      ['on_chain_minted', 21],
      ['distributed', 47],
    ]);
    expect(a.lain.map((t) => [t.status, t.jumlah])).toEqual([
      ['rejected', 8],
      ['draft', 3],
    ]);
    expect(a.tahap[4].persen).toBe(55);
    expect(a).toMatchObject({ total: 86, berjalan: 7, tercatat: 68, ditolak: 8 });
  });

  it('data kosong tidak membuat NaN', () => {
    const a = alurBatch(undefined);
    expect(a.total).toBe(0);
    expect(a.tahap.every((t) => t.jumlah === 0 && t.persen === 0)).toBe(true);
  });
});

describe('persen dan selisihHarian', () => {
  it('membulatkan persen dan aman untuk total nol', () => {
    expect(persen(1228, 1240)).toBe(99);
    expect(persen(3, 0)).toBe(0);
  });

  it('membandingkan pemindaian hari ini dengan kemarin', () => {
    expect(selisihHarian(37, 29)).toEqual({ arah: 'naik', teks: '+28% dari kemarin (29)' });
    expect(selisihHarian(10, 20)).toEqual({ arah: 'turun', teks: '-50% dari kemarin (20)' });
    expect(selisihHarian(5, 5).arah).toBe('sama');
    expect(selisihHarian(4, 0)).toEqual({ arah: 'naik', teks: 'Kemarin belum ada pemindaian' });
    expect(selisihHarian(0, 0).arah).toBeNull();
  });
});

describe('perluTindakan', () => {
  it('pendaftaran Admin Pabrik yang menunggu muncul dengan tautan ke halaman Pengguna', () => {
    const daftar = perluTindakan({ summary: { registrations: { pending: 2 } }, alat: {}, masalah: [] });
    expect(daftar[0]).toMatchObject({ id: 'pendaftaran-menunggu', ke: '/admin/pengguna' });
    expect(daftar[0].judul).toMatch(/^2 pendaftaran/);
  });

  it('semua aman: daftar kosong', () => {
    const daftar = perluTindakan({ summary: { batch: { byStatus: { iotComplete: 0 } } }, alat: { bermasalah: 0, perluDicek: 0 }, masalah: [] });
    expect(daftar).toEqual([]);
  });

  it('mengurutkan dari yang paling penting dan mengelompokkan masalah data', () => {
    const masalah = [
      { source: 'alert', type: 'commit_failed', fromDevice: false, acknowledgedAt: null },
      { source: 'alert', type: 'commit_failed', fromDevice: false, acknowledgedAt: null },
      { source: 'alert', type: 'quality_incomplete', fromDevice: false, acknowledgedAt: null },
      { source: 'alert', type: 'batch_rejected', fromDevice: false, acknowledgedAt: null },
      { source: 'alert', type: 'hash_mismatch', fromDevice: false, acknowledgedAt: '2026-11-29T01:00:00Z' },
      { source: 'alert', type: 'metric_anomaly', fromDevice: true, acknowledgedAt: null },
    ];
    const daftar = perluTindakan({ summary: SUMMARY, alat: { bermasalah: 1, perluDicek: 2 }, masalah });
    expect(daftar.map((d) => [d.nada, d.judul])).toEqual([
      ['merah', '1 alat IoT bermasalah'],
      ['merah', 'Gagal mencatat ke blockchain (2 batch)'],
      ['kuning', 'Data mutu belum lengkap'],
      ['kuning', '2 alat IoT perlu dicek'],
      ['info', '4 batch menunggu dicatat ke blockchain'],
    ]);
    expect(daftar.at(-1).ke).toBe('/admin/batch?status=iot_complete');
  });

  it('scan QR tidak wajar: satu baris per batch, merah bila ada yang kritis, menuju bagian di Ringkasan', () => {
    const scan = [
      { alertType: 'scan_burst', batchId: 'a', acknowledgedAt: null },
      { alertType: 'scan_excess', batchId: 'a', acknowledgedAt: null },
      { alertType: 'scan_burst', batchId: 'b', acknowledgedAt: null },
      { alertType: 'scan_rejected_batch', batchId: 'c', acknowledgedAt: '2026-12-29T01:00:00Z' },
    ];
    const [d] = perluTindakan({ summary: {}, alat: {}, scan });
    expect(d).toMatchObject({ id: 'scan-tidak-wajar', nada: 'merah', judul: 'Pemindaian QR tidak wajar pada 2 batch', ke: '#pindaian-tidak-wajar' });

    const [kuning] = perluTindakan({ summary: {}, alat: {}, scan: [scan[0]] });
    expect(kuning.nada).toBe('kuning');
  });

  it('alert scan dari monitor IoT tidak dihitung dua kali sebagai masalah data', () => {
    const masalah = [{ source: 'alert', type: 'scan_excess', fromDevice: false, acknowledgedAt: null }];
    expect(perluTindakan({ summary: {}, alat: {}, masalah })).toEqual([]);
  });
});
