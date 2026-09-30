import { useState, useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import useAuthStore from '../store/useAuthStore';
import api from '../services/api';
import Forbidden from '../pages/shared/Forbidden';

// Sebelumnya komponen ini memanggil GET /auth/me tapi membuang hasilnya --
// role yang dipakai untuk keputusan akses tetap dari store (persisted di
// localStorage), yang bisa basi kalau admin mengubah role akun ini dari
// layar lain sementara sesi di perangkat ini masih terbuka. Sekarang role
// dari respons /auth/me (kontrak-api.md 2.2, `routes/auth.js:97-99`) yang
// dipakai untuk memutuskan akses, dan store disinkronkan mengikutinya.
//
// Ketiadaan token ditangani lewat render langsung (bukan lewat status di
// effect), supaya begitu interceptor api.js melakukan logout otomatis
// (token di store jadi null di tengah pengecekan), redirect ke /login
// langsung terjadi di render berikutnya tanpa harus menunggu effect lain.
export default function ProtectedRoute({ allowedRoles, children }) {
  const token = useAuthStore((state) => state.token);
  const setCredentials = useAuthStore((state) => state.setCredentials);
  const logout = useAuthStore((state) => state.logout);
  const location = useLocation();

  const [status, setStatus] = useState('checking'); // checking | ok | forbidden
  const [serverRole, setServerRole] = useState(null);

  useEffect(() => {
    if (!token) return;
    let mounted = true;

    api
      .get('/auth/me')
      .then((response) => {
        if (!mounted) return;
        const user = response.data?.data?.user;
        const role = user?.role ?? null;
        setServerRole(role);

        // Sinkronkan store dengan role sungguhan dari server. Token tetap
        // yang lama -- endpoint ini tidak menerbitkan token baru.
        setCredentials(user, token);

        setStatus(allowedRoles.includes(role) ? 'ok' : 'forbidden');
      })
      .catch(() => {
        if (!mounted) return;
        // 401 (token kedaluwarsa/tidak valid) sudah ditangani interceptor
        // api.js (logout otomatis, token di store jadi null). Galat lain
        // (jaringan, 500) diperlakukan sama: tidak bisa dipastikan sesi
        // masih sah, jadi diarahkan ke /login supaya user tidak melihat
        // halaman kosong (R6).
        logout();
      });

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (!token) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  if (status === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-jp-krem">
        <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (status === 'forbidden') {
    return <Forbidden role={serverRole} />;
  }

  return children;
}
