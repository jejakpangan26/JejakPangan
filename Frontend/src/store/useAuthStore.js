import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { isValidRole } from '../utils/roles';
import { hitungKedaluwarsa, sesiBerlaku } from '../utils/sesi';
import { hapusWalletSesi } from '../services/walletSesi';

// Store ini satu-satunya sumber token; api.js membacanya dari sini.
//
// Aturan sesi (utils/sesi.js): paling lama 1 jam sejak login, disimpan di
// localStorage sehingga tab baru dan browser yang dibuka ulang tetap masuk
// selama sesi berlaku (keputusan Hans, 22 Desember 2026; sebelumnya per tab).
// Sesi Admin Pabrik yang masuk dengan wallet tetap berakhir bila wallet
// terputus (services/jagaWallet.js). Keluar di satu tab ikut mengeluarkan tab
// lain (services/sesi.js, useJagaSesi).

export const KUNCI_SESI = 'jejakpangan-auth';
const KUNCI = KUNCI_SESI;

// Versi sebelumnya menyimpan sesi per tab di sessionStorage; salinannya
// dibuang supaya tidak ada dua sumber sesi.
try {
  sessionStorage.removeItem(KUNCI);
} catch {
  // Storage diblokir: tidak ada yang perlu dibersihkan.
}

const KOSONG = { user: null, token: null, role: null, kedaluwarsa: null };

const useAuthStore = create(
  persist(
    (set, get) => ({
      ...KOSONG,
      // Alasan sesi terakhir berakhir ('kedaluwarsa' | 'keluar' | null).
      // Tidak disimpan; dipakai halaman login untuk menjelaskan kenapa user
      // diminta masuk lagi.
      alasanKeluar: null,

      // Role yang tidak dikenal (mis. akun `farmer` lama) disimpan sebagai
      // null, supaya tidak diperlakukan sebagai role sah (utils/roles.js).
      //
      // Token yang sama (sinkronisasi dari /auth/me) TIDAK memperpanjang
      // sesi: batas 1 jam dihitung dari login, bukan dari refresh terakhir.
      //
      // Catatan wallet (services/walletSesi.js) milik sesi sebelumnya dibuang
      // setiap kali login baru (token berganti). Tanpa ini, Admin Pabrik yang
      // masuk dengan nomor HP + PIN ikut dijaga services/jagaWallet.js memakai
      // wallet sesi lama, lalu dikeluarkan dengan pesan "Wallet terputus".
      // Login wallet mencatat ulang wallet-nya SESUDAH memanggil fungsi ini
      // (components/login/LoginWallet.jsx), jadi catatannya tetap ada.
      setCredentials: (user, token) => {
        const lama = get();
        if (lama.token !== token) hapusWalletSesi();
        const kedaluwarsa =
          lama.token === token && lama.kedaluwarsa ? lama.kedaluwarsa : hitungKedaluwarsa(token);
        set({
          user,
          token,
          role: isValidRole(user?.role) ? user.role : null,
          kedaluwarsa,
          alasanKeluar: null,
        });
      },

      // Semua jalur akhir sesi lewat sini (tombol keluar, 401 dari API di
      // services/api.js, sesi lewat 1 jam), jadi catatan wallet ikut dibuang.
      logout: (alasan = 'keluar') => {
        hapusWalletSesi();
        set({ ...KOSONG, alasanKeluar: alasan });
      },

      hasRole: (role) => get().role === role,

      isAuthenticated: () => sesiBerlaku(get().token, get().kedaluwarsa),
    }),
    {
      name: KUNCI,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        role: state.role,
        kedaluwarsa: state.kedaluwarsa,
      }),
      // Sesi yang sudah lewat 1 jam saat halaman dibuka ulang langsung dibuang.
      merge: (tersimpan, sekarang) => {
        const s = tersimpan ?? {};
        if (!sesiBerlaku(s.token, s.kedaluwarsa)) {
          // Sesi kedaluwarsa saat browser dibuka lagi: catatan wallet-nya juga
          // sudah tidak berlaku.
          if (s.token) hapusWalletSesi();
          return { ...sekarang, ...KOSONG, alasanKeluar: s.token ? 'kedaluwarsa' : null };
        }
        return { ...sekarang, ...s };
      },
    }
  )
);

export default useAuthStore;
