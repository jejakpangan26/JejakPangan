import { describe, it, expect } from 'vitest';
import { babAktif, modeBab, stasiun } from './gerak';

const AMBANG = [0.04, 0.27, 0.5, 0.73, 0.96];

describe('stasiun', () => {
  it('belum ada titik dilewati sebelum titik pertama', () => {
    expect(stasiun(0, AMBANG, 0.04)).toEqual({ lewat: 0, aktif: -1 });
  });
  it('aktif saat butir dalam jendela titik, dan titik itu terhitung lewat', () => {
    expect(stasiun(0.04, AMBANG, 0.04)).toEqual({ lewat: 1, aktif: 0 });
    expect(stasiun(0.25, AMBANG, 0.04)).toEqual({ lewat: 2, aktif: 1 });
  });
  it('di antara titik: tidak ada yang aktif, yang sudah lewat tetap terhitung', () => {
    expect(stasiun(0.4, AMBANG, 0.04)).toEqual({ lewat: 2, aktif: -1 });
  });
  it('di ujung jalur semua titik sudah lewat', () => {
    expect(stasiun(1, AMBANG, 0.04)).toEqual({ lewat: 5, aktif: 4 });
  });
});

describe('babAktif', () => {
  it('membagi progres rata ke 5 bab', () => {
    expect(babAktif(0, 5)).toBe(0);
    expect(babAktif(0.19, 5)).toBe(0);
    expect(babAktif(0.2, 5)).toBe(1);
    expect(babAktif(0.5, 5)).toBe(2);
    expect(babAktif(0.99, 5)).toBe(4);
    expect(babAktif(1, 5)).toBe(4);
  });
  it('meng-clamp progres di luar 0..1', () => {
    expect(babAktif(-0.3, 5)).toBe(0);
    expect(babAktif(1.4, 5)).toBe(4);
  });
});

describe('modeBab', () => {
  it('sticky hanya untuk layar lebar dengan mouse dan gerak diizinkan', () => {
    expect(modeBab({ lebar: 1280, pointerKasar: false, kurangiGerak: false })).toBe('sticky');
    expect(modeBab({ lebar: 768, pointerKasar: false, kurangiGerak: false })).toBe('sticky');
  });
  it('tumpuk untuk ponsel, perangkat sentuh, atau kurangi gerak', () => {
    expect(modeBab({ lebar: 767, pointerKasar: false, kurangiGerak: false })).toBe('tumpuk');
    expect(modeBab({ lebar: 1024, pointerKasar: true, kurangiGerak: false })).toBe('tumpuk');
    expect(modeBab({ lebar: 1280, pointerKasar: false, kurangiGerak: true })).toBe('tumpuk');
  });
});
