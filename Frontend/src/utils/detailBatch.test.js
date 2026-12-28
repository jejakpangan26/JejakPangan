import { describe, expect, it } from 'vitest';
import { adaAksi, hitungLangkah, langkahUntuk } from './detailBatch';

const riwayat = (...jenis) => jenis.map((eventType) => ({ eventType }));

describe('hitungLangkah', () => {
  it('batch antre: tahap Didaftarkan selesai, Antre berjalan', () => {
    expect(hitungLangkah({ status: 'queued', history: riwayat('created', 'queued') })).toEqual({
      selesaiSampai: 0,
      sedang: 1,
      gagal: -1,
    });
  });

  it('menunggu pencatatan: uji mutu selesai, Tercatat berjalan', () => {
    expect(hitungLangkah({ status: 'iot_complete', history: [] })).toMatchObject({ selesaiSampai: 3, sedang: 4 });
  });

  it('batch uji selesai di uji mutu, tidak menunggu pencatatan', () => {
    expect(hitungLangkah({ status: 'iot_complete', isTest: true, history: [] })).toEqual({ selesaiSampai: 3, sedang: -1, gagal: -1 });
    expect(langkahUntuk({ isTest: true }).map((l) => l.label)).toEqual(['Didaftarkan', 'Antre', 'Digiling', 'Uji mutu']);
    expect(langkahUntuk({})).toHaveLength(6);
  });

  it('sudah di distributor: semua tahap selesai', () => {
    expect(hitungLangkah({ status: 'distributed' })).toMatchObject({ selesaiSampai: 5, sedang: -1, gagal: -1 });
  });

  it('ditolak karena mutu: gagal di Uji mutu', () => {
    const b = { status: 'rejected', rejection: { source: 'quality' }, history: riwayat('created', 'queued', 'milling_started', 'graded') };
    expect(hitungLangkah(b)).toEqual({ selesaiSampai: 2, sedang: -1, gagal: 3 });
  });

  it('ditolak distributor: gagal di tahap Distributor', () => {
    const b = { status: 'rejected', rejection: { source: 'distributor' }, history: riwayat('created', 'committed') };
    expect(hitungLangkah(b)).toEqual({ selesaiSampai: 4, sedang: -1, gagal: 5 });
  });

  it('dibatalkan saat antre: gagal di tahap sesudah yang terakhir tercapai', () => {
    const b = { status: 'rejected', rejection: { source: 'cancelled' }, history: riwayat('created', 'queued', 'cancelled') };
    expect(hitungLangkah(b)).toEqual({ selesaiSampai: 1, sedang: -1, gagal: 2 });
  });
});

describe('adaAksi', () => {
  it('kosong bila tidak ada aksi dan tidak menunggu IoT', () => {
    expect(adaAksi({ status: 'on_chain_minted' }, [])).toBe(false);
  });

  it('tampil bila ada aksi cetak QR', () => {
    expect(adaAksi({ status: 'on_chain_minted' }, ['printQr'])).toBe(true);
  });

  it('tampil saat menunggu hasil akhir IoT walau tanpa aksi', () => {
    expect(adaAksi({ status: 'milling', timestamps: { finishRequestedAt: '2026-12-22T00:00:00Z' } }, [])).toBe(true);
  });
});
