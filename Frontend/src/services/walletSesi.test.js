import { describe, expect, it } from 'vitest';
import { masihTersambung } from './walletSesi';

describe('masihTersambung', () => {
  const alamat = '0x70997970c51812dc3a010c7d01b50e0d17dc79c8';

  it('tersambung bila daftar akun memuat alamat sesi, tanpa beda huruf besar-kecil', () => {
    expect(masihTersambung(['0x70997970C51812dc3A010C7d01b50e0d17dc79C8'], alamat)).toBe(true);
  });

  it('terputus bila wallet terkunci atau izin dicabut (daftar kosong)', () => {
    expect(masihTersambung([], alamat)).toBe(false);
  });

  it('terputus bila akun di wallet berganti', () => {
    expect(masihTersambung(['0x0000000000000000000000000000000000000001'], alamat)).toBe(false);
  });

  it('terputus bila wallet tidak memberi daftar akun', () => {
    expect(masihTersambung(undefined, alamat)).toBe(false);
  });
});
