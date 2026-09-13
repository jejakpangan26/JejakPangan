import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

// Sebelumnya store ini hanya hidup di memori, sementara services/api.js membaca
// token dari localStorage -- dan tidak ada satu baris pun yang menulis ke sana.
// Akibatnya semua request terkirim tanpa header Authorization, dan refresh
// halaman melempar user kembali ke /login.
//
// Sekarang store-nya sendiri yang jadi satu-satunya sumber token, dan
// middleware persist yang mengurus localStorage. api.js membaca dari store,
// bukan dari localStorage secara langsung -- jadi tidak ada lagi dua sumber
// kebenaran yang bisa berbeda isi.
const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      role: null,

      setCredentials: (user, token) =>
        set({ user, token, role: user?.role ?? null }),

      logout: () => set({ user: null, token: null, role: null }),

      hasRole: (role) => get().role === role,

      isAuthenticated: () => Boolean(get().token),
    }),
    {
      name: 'jejakpangan-auth',
      storage: createJSONStorage(() => localStorage),
      // Hanya tiga field ini yang disimpan. Kalau nanti ada state sementara
      // di store ini, jangan ikut tertulis ke localStorage.
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        role: state.role,
      }),
    }
  )
);

export default useAuthStore;
