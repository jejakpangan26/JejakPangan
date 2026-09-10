import { create } from 'zustand';

const useAuthStore = create((set, get) => ({
  user: null,
  token: null,
  role: null,
  setCredentials: (user, token) => set({ user, token, role: user?.role || null }),
  logout: () => set({ user: null, token: null, role: null }),
  hasRole: (role) => {
    const currentRole = get().role;
    return currentRole === role;
  },
}));

export default useAuthStore;
