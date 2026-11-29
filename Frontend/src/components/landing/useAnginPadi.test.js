import { describe, it, expect } from 'vitest';
import { sudutAngin } from './useAnginPadi';

describe('sudutAngin', () => {
  it('tegak saat mouse di tengah dan diam', () => {
    expect(sudutAngin(0, 0)).toBe(0);
  });
  it('condong ke arah mouse: kanan positif, kiri negatif', () => {
    expect(sudutAngin(1, 0)).toBeGreaterThan(0);
    expect(sudutAngin(-1, 0)).toBeLessThan(0);
  });
  it('hembusan menambah condong searah gerak mouse', () => {
    expect(sudutAngin(0.5, 4)).toBeGreaterThan(sudutAngin(0.5, 0));
  });
  it('dibatasi supaya tidak rebah', () => {
    expect(sudutAngin(10, 100)).toBe(sudutAngin(1, 9));
    expect(Math.abs(sudutAngin(-10, -100))).toBeLessThanOrEqual(14);
  });
});
