import { describe, expect, it } from 'vitest';
import { bentukJenis, jenisBatch, MESIN, mesinUntukJenis } from '../src/services/mesin.js';

describe('dua mesin giling', () => {
  it('setiap jenis punya tepat satu mesin', () => {
    expect(mesinUntukJenis('sosoh_putih').id).toBe('mesin-pemutihan');
    expect(mesinUntukJenis('tanpa_sosoh').id).toBe('mesin-tanpa-pemutihan');
    expect(new Set(MESIN.map((m) => m.millingType)).size).toBe(MESIN.length);
  });

  it('tanpa pilihan mesin ditolak, tidak ada bawaan', () => {
    expect(() => mesinUntukJenis(undefined)).toThrow(/Pilih mesin/);
    expect(() => mesinUntukJenis('lainnya')).toThrow(/Pilih mesin/);
  });

  it('batch lama tanpa kolom jenis dianggap beras putih', () => {
    expect(jenisBatch({})).toBe('sosoh_putih');
    expect(bentukJenis({ device_id: 'ricegrader-001' })).toEqual({
      millingType: 'sosoh_putih',
      millingTypeLabel: 'Beras putih (disosoh, komersial)',
      graded: true,
      machine: null,
    });
  });

  it('batch tanpa pemutihan tidak dinilai SNI dan membawa mesinnya', () => {
    expect(bentukJenis({ milling_type: 'tanpa_sosoh', device_id: 'mesin-tanpa-pemutihan' })).toMatchObject({
      graded: false,
      millingTypeLabel: 'Beras giling (tanpa pemutihan)',
      machine: { id: 'mesin-tanpa-pemutihan', label: 'Mesin tanpa pemutihan' },
    });
  });
});
