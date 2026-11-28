import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { isValidRole } from '../utils/roles';
import { hitungKedaluwarsa, sesiBerlaku } from '../utils/sesi';

// Store ini satu-satunya sumber token; api.js membacanya dari sini.
//
// Aturan sesi (utils/sesi.js): paling lama 1 jam, disimpan per tab di
// sessionStorage. Refresh tetap masuk (status wallet tidak berpengaruh:
// sesi = token server, bukan sambungan wallet), tapi menutup tab atau lewat
// 1 jam = harus login lagi.

const KUNCI = 'jejakpangan-auth';

// Versi lama menyimpan sesi 24 jam di localStorage. Dibuang sekali, supaya
// token lama tidak tertinggal di perangkat bersama.
try {
  localStorage.removeItem(KUNCI);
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
      setCredentials: (user, token) => {
        const lama = get();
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

      logout: (alasan = 'keluar') => set({ ...KOSONG, alasanKeluar: alasan }),

      hasRole: (role) => get().role === role,

      isAuthenticated: () => sesiBerlaku(get().token, get().kedaluwarsa),
    }),
    {
      name: KUNCI,
      storage: createJSONStorage(() => sessionStorage),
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
          return { ...sekarang, ...KOSONG, alasanKeluar: s.token ? 'kedaluwarsa' : null };
        }
        return { ...sekarang, ...s };
      },
    }
  )
);

export default useAuthStore;
