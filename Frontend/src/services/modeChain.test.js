import { describe, expect, it } from 'vitest';
import { tampilkanLabelSimulasi } from './modeChain';

describe('tampilkanLabelSimulasi', () => {
  it('tampil saat uji lokal dengan mode simulasi', () => {
    expect(tampilkanLabelSimulasi({ mode: 'simulated', env: 'development' })).toBe(true);
  });
  it('tidak tampil di production walau mode simulasi (demo)', () => {
    expect(tampilkanLabelSimulasi({ mode: 'simulated', env: 'production' })).toBe(false);
  });
  it('tidak tampil di mode polygon', () => {
    expect(tampilkanLabelSimulasi({ mode: 'polygon', env: 'development' })).toBe(false);
  });
  it('tidak tampil bila info belum diketahui', () => {
    expect(tampilkanLabelSimulasi({ mode: null, env: null })).toBe(false);
  });
});
