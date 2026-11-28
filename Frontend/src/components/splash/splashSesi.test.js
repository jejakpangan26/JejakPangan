import { describe, it, expect } from 'vitest';
import { splashPerluTampil, tandaiSplashTampil } from './splashSesi';

function storageTiruan() {
  const isi = new Map();
  return {
    getItem: (k) => (isi.has(k) ? isi.get(k) : null),
    setItem: (k, v) => isi.set(k, String(v)),
  };
}

const storageRusak = {
  getItem() {
    throw new Error('SecurityError');
  },
  setItem() {
    throw new Error('QuotaExceededError');
  },
};

describe('splashPerluTampil', () => {
  it('tampil di kunjungan pertama sesi', () => {
    expect(splashPerluTampil(storageTiruan())).toBe(true);
  });

  it('tidak tampil lagi setelah ditandai', () => {
    const s = storageTiruan();
    tandaiSplashTampil(s);
    expect(splashPerluTampil(s)).toBe(false);
  });

  it('tetap tampil bila storage melempar galat, dan menandai tidak ikut melempar', () => {
    expect(splashPerluTampil(storageRusak)).toBe(true);
    expect(() => tandaiSplashTampil(storageRusak)).not.toThrow();
  });

  it('tetap tampil bila storage tidak ada', () => {
    expect(splashPerluTampil(undefined)).toBe(true);
  });
});
