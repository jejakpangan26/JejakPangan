import { describe, expect, it } from 'vitest';
import { bacaDpi, isiLabel, mmKePx, namaBerkasLabel, ptKePx, sisipkanDpi } from './labelKemasan';

// PNG 1 x 1 piksel.
const PNG_KECIL = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0)
);

describe('ukuran label', () => {
  it('90 x 50 mm pada 300 dpi', () => {
    expect(mmKePx(90)).toBe(1063);
    expect(mmKePx(50)).toBe(591);
    expect(ptKePx(72)).toBe(300);
  });
});

describe('isiLabel', () => {
  it('mengambil isi dari batch', () => {
    const isi = isiLabel({ riceVariety: 'IR64', millingType: 'tanpa_sosoh', packageSizeKg: 5, harvestDate: '2026-12-10', tokenId: 42 });
    expect(isi).toMatchObject({ varietas: 'IR64', jenis: 'Tanpa pemutihan', berat: '5 kg', catatan: 'Pindai untuk cek asal beras · ID #42' });
    expect(isi.panen).toContain('2026');
  });
  it('nama berkas memakai ID token', () => {
    expect(namaBerkasLabel({ tokenId: 42 })).toBe('label-jejakpangan-42.png');
  });
});

describe('sisipkanDpi', () => {
  it('menambah pHYs 300 dpi tepat setelah IHDR', () => {
    expect(bacaDpi(PNG_KECIL)).toBeNull();
    const hasil = sisipkanDpi(PNG_KECIL);
    expect(hasil.length).toBe(PNG_KECIL.length + 21);
    expect(bacaDpi(hasil)).toBe(300);
    // IHDR (8 + 25 byte) lalu pHYs.
    expect(String.fromCharCode(...hasil.subarray(37, 41))).toBe('pHYs');
  });
  it('mengganti pHYs lama, tidak menggandakan', () => {
    const dua = sisipkanDpi(sisipkanDpi(PNG_KECIL, 72), 300);
    expect(dua.length).toBe(PNG_KECIL.length + 21);
    expect(bacaDpi(dua)).toBe(300);
  });
});
