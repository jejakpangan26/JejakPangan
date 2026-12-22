import { describe, expect, it } from 'vitest';
import { perluPenandaSimulasi, tampilkanLabelSimulasi } from './modeChain';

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

describe('perluPenandaSimulasi', () => {
  const simulasi = { chain: { simulated: true } };
  it('batch simulasi lama saat Backend sudah Polygon: ditandai', () => {
    expect(perluPenandaSimulasi(simulasi, 'polygon')).toBe(true);
  });
  it('saat mode aktif simulasi: tidak ditandai per batch', () => {
    expect(perluPenandaSimulasi(simulasi, 'simulated')).toBe(false);
  });
  it('batch sungguhan: tidak ditandai', () => {
    expect(perluPenandaSimulasi({ chain: { simulated: false } }, 'polygon')).toBe(false);
  });
});
