import { describe, expect, it } from 'vitest';
import { kontakMasuk, labelPeran, PERAN, singkatWallet, URUTAN_PERAN } from './pengguna';

describe('pengguna', () => {
  it('setiap peran punya label, tugas, dan cara masuk', () => {
    for (const role of URUTAN_PERAN) {
      expect(PERAN[role]).toMatchObject({ label: expect.any(String), tugas: expect.any(String), caraMasuk: expect.any(String) });
    }
    expect(PERAN.mill_operator.masuk).toBe('wallet');
    expect(labelPeran('distributor')).toBe('Distributor');
    expect(labelPeran('farmer')).toBe('farmer');
  });

  it('menyingkat wallet dan memilih cara masuk yang ditampilkan', () => {
    expect(singkatWallet('0x8f3a5b1c9d2e4f6a7b8c9d0e1f2a3b4c5d6ec21e')).toBe('0x8f3a…c21e');
    expect(kontakMasuk({ walletAddress: '0x8f3a5b1c9d2e4f6a7b8c9d0e1f2a3b4c5d6ec21e' })).toEqual({ metode: 'wallet', teks: 'Wallet 0x8f3a…c21e' });
    expect(kontakMasuk({ phone: '081234567890' })).toEqual({ metode: 'phone_pin', teks: '081234567890' });
    expect(kontakMasuk({}).metode).toBeNull();
  });
});
