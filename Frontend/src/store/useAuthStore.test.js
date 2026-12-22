import { beforeEach, describe, expect, it, vi } from 'vitest';

// Tes berjalan di Node: localStorage dan sessionStorage ditiru di memori.
function storageTiruan() {
  const isi = new Map();
  return {
    getItem: (k) => (isi.has(k) ? isi.get(k) : null),
    setItem: (k, v) => isi.set(k, String(v)),
    removeItem: (k) => isi.delete(k),
    clear: () => isi.clear(),
    key: (i) => [...isi.keys()][i] ?? null,
    get length() {
      return isi.size;
    },
  };
}

const WALLET = { jalur: 'hp', idWallet: null, alamat: '0x70997970c51812dc3a010c7d01b50e0d17dc79c8' };
const OPERATOR = { id: 'u1', name: 'Operator', role: 'mill_operator' };

let store;
let walletSesi;

beforeEach(async () => {
  const local = storageTiruan();
  const sesi = storageTiruan();
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', sesi);
  vi.stubGlobal('window', { localStorage: local, sessionStorage: sesi });
  vi.resetModules();
  store = (await import('./useAuthStore')).default;
  walletSesi = await import('../services/walletSesi');
});

describe('catatan wallet sesi dibersihkan di setiap pergantian sesi', () => {
  it('login baru (mis. nomor HP + PIN) membuang catatan wallet sesi lama', () => {
    walletSesi.catatWalletSesi(WALLET);
    store.getState().setCredentials(OPERATOR, 'token-hp');
    expect(walletSesi.walletSesi()).toBeNull();
  });

  it('login wallet tetap tercatat: LoginWallet mencatat sesudah setCredentials', () => {
    store.getState().setCredentials(OPERATOR, 'token-wallet');
    walletSesi.catatWalletSesi(WALLET);
    expect(walletSesi.walletSesi()?.alamat).toBe(WALLET.alamat);
  });

  it('sinkronisasi /auth/me dengan token yang sama tidak membuang catatan', () => {
    store.getState().setCredentials(OPERATOR, 'token-wallet');
    walletSesi.catatWalletSesi(WALLET);
    store.getState().setCredentials(OPERATOR, 'token-wallet');
    expect(walletSesi.walletSesi()?.alamat).toBe(WALLET.alamat);
  });

  it('logout (tombol keluar, 401 dari API, sesi habis) membuang catatan', () => {
    store.getState().setCredentials(OPERATOR, 'token-wallet');
    walletSesi.catatWalletSesi(WALLET);
    store.getState().logout('kedaluwarsa');
    expect(walletSesi.walletSesi()).toBeNull();
  });

  it('sesi kedaluwarsa saat browser dibuka lagi ikut membuang catatan', async () => {
    window.localStorage.setItem(
      'jejakpangan-auth',
      JSON.stringify({ state: { user: OPERATOR, token: 'token-lama', role: 'mill_operator', kedaluwarsa: Date.now() - 1000 }, version: 0 })
    );
    walletSesi.catatWalletSesi(WALLET);
    await store.persist.rehydrate();
    expect(store.getState().token).toBeNull();
    expect(walletSesi.walletSesi()).toBeNull();
  });

  it('sesi yang masih berlaku saat dimuat ulang tidak membuang catatan', async () => {
    window.localStorage.setItem(
      'jejakpangan-auth',
      JSON.stringify({ state: { user: OPERATOR, token: 'token-wallet', role: 'mill_operator', kedaluwarsa: Date.now() + 60_000 }, version: 0 })
    );
    walletSesi.catatWalletSesi(WALLET);
    await store.persist.rehydrate();
    expect(store.getState().token).toBe('token-wallet');
    expect(walletSesi.walletSesi()?.alamat).toBe(WALLET.alamat);
  });
});
