import axios from 'axios';
import useAuthStore from '../store/useAuthStore';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  timeout: 30_000,
});

// Token dibaca langsung dari store, bukan dari localStorage. Store-nya sendiri
// yang di-persist -- jadi hanya ada satu sumber kebenaran.
api.interceptors.request.use(
  (config) => {
    const { token } = useAuthStore.getState();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => {
    // Tangani jika backend mengembalikan HTTP 200 tapi membawa flag success: false
    if (response.data && response.data.success === false) {
      const error = new Error(response.data.message || 'API Error');
      error.response = response;
      error.code = response.data.error?.code;
      
      if (error.code === 'UNAUTHORIZED' || response.status === 401) {
        useAuthStore.getState().logout('kedaluwarsa');
      }

      error.friendlyMessage =
        response.data.message ?? 'Terjadi kesalahan dari server.';
        
      return Promise.reject(error);
    }
    return response;
  },
  (error) => {
    // Token kedaluwarsa atau dicabut: bersihkan sesi supaya ProtectedRoute
    // langsung mengarahkan ke /login, bukan menampilkan halaman kosong.
    if (error.response?.status === 401 || error.response?.data?.error?.code === 'UNAUTHORIZED') {
      useAuthStore.getState().logout('kedaluwarsa');
    }

    // Backend selalu menjawab dengan { success, data, message, error }.
    // Pesan dari server dipakai apa adanya supaya user membaca penjelasan
    // yang benar, bukan "Request failed with status code 400".
    error.friendlyMessage =
      error.response?.data?.message ??
      (error.code === 'ECONNABORTED'
        ? 'Koneksi terlalu lama. Periksa jaringan lalu coba lagi.'
        : 'Tidak bisa terhubung ke server JejakPangan.');

    return Promise.reject(error);
  }
);

export default api;

export const getFieldErrors = (error) => {
  const details = error?.response?.data?.error?.details;
  if (!Array.isArray(details)) return {};
  
  return details.reduce((acc, curr) => {
    if (curr.field && curr.message) {
      acc[curr.field] = curr.message;
    }
    return acc;
  }, {});
};
