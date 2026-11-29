import { describe, it, expect } from 'vitest';
import { easeInOutCubic, posisiGulir } from './gulirHalus';

describe('easeInOutCubic', () => {
  it('mulai di 0, selesai di 1, tepat setengah di tengah', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
  });
  it('pelan di awal dan akhir', () => {
    expect(easeInOutCubic(0.1)).toBeLessThan(0.1);
    expect(easeInOutCubic(0.9)).toBeGreaterThan(0.9);
  });
});

describe('posisiGulir', () => {
  it('bergerak dari awal ke tujuan sesuai waktu', () => {
    expect(posisiGulir(0, 1000, 0, 1200)).toBe(0);
    expect(posisiGulir(0, 1000, 600, 1200)).toBeCloseTo(500);
    expect(posisiGulir(0, 1000, 1200, 1200)).toBe(1000);
  });
  it('tidak melewati tujuan walau waktu berlebih', () => {
    expect(posisiGulir(200, 800, 5000, 1200)).toBe(800);
  });
  it('bisa menggulir ke atas', () => {
    expect(posisiGulir(1000, 0, 1200, 1200)).toBe(0);
  });
});
