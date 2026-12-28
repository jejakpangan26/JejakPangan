import { describe, expect, it } from 'vitest';
import { daftarOriginResmi, pesanTafsiran, tafsirkanNomorBatch, tafsirkanQr } from './pindaiQr';

describe('tafsirkanQr', () => {
  it('QR label resmi -> nomor batch', () => {
    expect(tafsirkanQr('https://jejakpangan.com/verify/69')).toEqual({ ok: true, halaman: '/verify/69' });
    expect(tafsirkanQr(' https://www.jejakpangan.com/verify/70/ ')).toEqual({ ok: true, halaman: '/verify/70' });
    expect(tafsirkanQr('https://JEJAKPANGAN.com/verify/71?utm=x#a')).toEqual({ ok: true, halaman: '/verify/71' });
  });

  it('domain lain (QR palsu) ditolak dengan nama host-nya', () => {
    expect(tafsirkanQr('https://jejakpangan.com.penipu.id/verify/69')).toEqual({
      ok: false,
      alasan: 'domain_lain',
      host: 'jejakpangan.com.penipu.id',
    });
    expect(tafsirkanQr('https://jejakpangan.id/verify/69').alasan).toBe('domain_lain');
    // http (tanpa TLS) bukan origin resmi
    expect(tafsirkanQr('http://jejakpangan.com/verify/69').alasan).toBe('domain_lain');
  });

  it('origin halaman ini ikut dianggap resmi (localhost saat pengembangan)', () => {
    const resmi = daftarOriginResmi('http://localhost:5177');
    expect(tafsirkanQr('http://localhost:5177/verify/5', resmi)).toEqual({ ok: true, halaman: '/verify/5' });
    expect(daftarOriginResmi('https://jejakpangan.com')).toHaveLength(2);
  });

  it('QR dengan kode acak membuka halaman lengkap', () => {
    expect(tafsirkanQr('https://jejakpangan.com/v/0123456789abcdef')).toEqual({ ok: true, halaman: '/v/0123456789abcdef' });
    expect(tafsirkanQr('https://jejakpangan.com/v/0123').alasan).toBe('bukan_qr_batch');
    expect(tafsirkanQr('https://penipu.id/v/0123456789abcdef').alasan).toBe('domain_lain');
  });

  it('bukan URL atau bukan QR batch', () => {
    expect(tafsirkanQr('').alasan).toBe('kosong');
    expect(tafsirkanQr('69').alasan).toBe('bukan_url');
    expect(tafsirkanQr('javascript:alert(1)').alasan).toBe('bukan_url');
    expect(tafsirkanQr('https://jejakpangan.com/login').alasan).toBe('bukan_qr_batch');
    expect(tafsirkanQr('https://jejakpangan.com/verify/0').alasan).toBe('bukan_qr_batch');
    expect(tafsirkanQr('https://jejakpangan.com/verify/69/extra').alasan).toBe('bukan_qr_batch');
  });

  it('pesan untuk QR domain lain menyebut host-nya', () => {
    expect(pesanTafsiran({ alasan: 'domain_lain', host: 'contoh.id' })).toMatch(/contoh\.id/);
  });
});

describe('tafsirkanNomorBatch', () => {
  it('angka bulat positif, boleh diawali #', () => {
    expect(tafsirkanNomorBatch('69')).toBe('69');
    expect(tafsirkanNomorBatch(' #70 ')).toBe('70');
    expect(tafsirkanNomorBatch('0')).toBeNull();
    expect(tafsirkanNomorBatch('6a')).toBeNull();
    expect(tafsirkanNomorBatch('')).toBeNull();
  });
});
