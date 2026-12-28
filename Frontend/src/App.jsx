import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Daftar from './pages/Daftar';
import Verify from './pages/Verify';
import Dashboard from './pages/Dashboard';
import Overview from './pages/dashboard/Overview';
import ManajemenBatch from './pages/dashboard/ManajemenBatch';
import DetailBatchAdmin from './pages/dashboard/DetailBatchAdmin';
import MonitoringIot from './pages/dashboard/MonitoringIot';
import Pengguna from './pages/dashboard/Pengguna';
import PetaniAdmin from './pages/dashboard/PetaniAdmin';
import ProtectedRoute from './components/ProtectedRoute';
import NotFound from './pages/shared/NotFound';
import SplashScreen from './components/splash/SplashScreen';
import { splashPerluTampil, storageSesi, tandaiSplashTampil } from './components/splash/splashSesi';
import { judulHalaman } from './utils/judulHalaman';
import useAuthStore from './store/useAuthStore';
import { sesiBerlaku } from './utils/sesi';
import { getLoginDestination } from './utils/roles';
import { useJagaSesi } from './services/sesi';
import { useJagaWallet } from './services/jagaWallet';

// Distributor (L05)
import DistributorDaftarBatch from './pages/distributor/DaftarBatch';

// Admin Pabrik (L06-L11)
import PabrikAntrean from './pages/pabrik/Antrean';
import PabrikDaftarBatch from './pages/pabrik/DaftarBatch';
import PabrikBatchBaru from './pages/pabrik/BatchBaru';
import PabrikDetailBatch from './pages/pabrik/DetailBatch';
import PabrikDaftarPetani from './pages/pabrik/DaftarPetani';
import PabrikFormPetani from './pages/pabrik/FormPetani';
import PabrikAlert from './pages/pabrik/Alert';

// Pemindai QR publik. Dimuat terpisah: hanya dibutuhkan pengunjung yang
// menekan "Scan QR Beras", dan dekoder QR-nya (jsQR) cukup besar.
const Pindai = lazy(() => import('./pages/Pindai'));

// Pratinjau set ilustrasi landing; tidak ikut build produksi.
const LembarIlustrasi = import.meta.env.DEV
  ? lazy(() => import('./components/landing/ilustrasi/LembarIlustrasi'))
  : null;

// Skeleton routing sesuai daftar layar L01-L17, user-flow.md bagian 5.
// Path dan role guard diambil persis dari sana.
//
// L16 (Pengaturan) SENGAJA tidak dirutekan: cakupan dan path belum
// ditentukan (user-flow.md T12, `docs/fe/status.md`). Settings.jsx tetap
// ada tapi belum disambungkan ke Routes mana pun.
//
// InputBatch.jsx, Riwayat.jsx, dan rute /input /riwayat (sisa alur lama
// berbasis role `farmer`, yang sudah tidak bisa login) dihapus Chat 4 --
// sudah tidak terjangkau lewat UI mana pun sejak Chat 3, dan bukan bagian
// dari inventaris L01-L17.
// Alamat lama /dashboard/... (sebelum 22 Desember 2026) dialihkan ke /admin/...
// supaya bookmark dan tautan lama tetap bekerja.
function AlihkanDashboard() {
  const { pathname, search } = useLocation();
  return <Navigate to={`${pathname.replace(/^\/dashboard/, '/admin')}${search}`} replace />;
}

function App() {
  // Splash sekali per sesi browser, di atas rute yang tetap dimuat di bawahnya.
  // Selama splash tampil, app di bawahnya `inert` agar fokus keyboard tidak
  // masuk ke halaman yang belum terlihat.
  // Hanya di landing (`/`): layar internal (pabrik, dashboard) dan halaman
  // lain langsung tampil tanpa splash (permintaan Fasa, 2026-12-22).
  const [splashTampil, setSplashTampil] = useState(
    () => window.location.pathname === '/' && splashPerluTampil(storageSesi())
  );
  const navigate = useNavigate();
  // Setelah splash, sesi yang masih berlaku langsung dibawa ke dashboard
  // perannya tanpa login ulang (keputusan Hans, 22 Desember 2026). Sesi
  // operator wallet yang walletnya terputus sudah dibuang services/jagaWallet.js
  // selama splash tampil, jadi tidak ikut dibawa.
  const selesaiSplash = useCallback(() => {
    tandaiSplashTampil(storageSesi());
    setSplashTampil(false);
    const { role, token, kedaluwarsa } = useAuthStore.getState();
    if (role && sesiBerlaku(token, kedaluwarsa)) navigate(getLoginDestination(role), { replace: true });
  }, [navigate]);

  useJagaSesi();
  useJagaWallet();
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = judulHalaman(pathname);
  }, [pathname]);

  return (
    <>
    {splashTampil && <SplashScreen onSelesai={selesaiSplash} />}
    <div inert={splashTampil}>
    <Routes>
      {/* L01 */}
      <Route path="/" element={<Landing />} />

      {/* L02 */}
      <Route path="/login" element={<Login />} />
      {/* Pendaftaran mandiri Admin Pabrik; aktif setelah disetujui Admin JejakPangan. */}
      <Route path="/daftar" element={<Daftar />} />

      {/* L03 / L04 -- route ditentukan Backend (URL QR). /v/<kode acak> dari QR
          kemasan membuka data lengkap; /verify/<nomor batch> hanya status. */}
      <Route path="/v/:kode" element={<Verify />} />
      <Route path="/verify/:tokenId" element={<Verify />} />

      {/* Pemindai QR publik, dari tombol "Scan QR Beras" di landing */}
      <Route
        path="/pindai"
        element={
          <Suspense
            fallback={
              <div className="min-h-screen bg-jp-krem flex items-center justify-center">
                <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <Pindai />
          </Suspense>
        }
      />

      {/* L05 -- distributor */}
      <Route
        path="/distributor"
        element={
          <ProtectedRoute allowedRoles={['distributor']}>
            <DistributorDaftarBatch />
          </ProtectedRoute>
        }
      />

      {/* L06-L11 -- Admin Pabrik (mill_operator). T13: Admin Sistem tidak
          diberi akses langsung ke layar ini, hanya baca lewat L13. */}
      <Route
        path="/pabrik"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikAntrean />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pabrik/alert"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikAlert />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pabrik/batch"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikDaftarBatch />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pabrik/batch/baru"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikBatchBaru />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pabrik/batch/:batchId"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikDetailBatch />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pabrik/petani"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikDaftarPetani />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pabrik/petani/baru"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikFormPetani />
          </ProtectedRoute>
        }
      />
      <Route
        path="/pabrik/petani/:farmerId"
        element={
          <ProtectedRoute allowedRoles={['mill_operator']}>
            <PabrikFormPetani />
          </ProtectedRoute>
        }
      />

      {/* L12-L15 -- Admin JejakPangan (admin), pintu masuk sendiri. */}
      <Route path="/admin/masuk" element={<Login portal="admin" />} />
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <Dashboard />
          </ProtectedRoute>
        }
      >
        <Route index element={<Overview />} />
        <Route path="batch" element={<ManajemenBatch />} />
        <Route path="batch/:batchId" element={<DetailBatchAdmin />} />
        <Route path="iot" element={<MonitoringIot />} />
        <Route path="petani" element={<PetaniAdmin />} />
        <Route path="pengguna" element={<Pengguna />} />
      </Route>
      <Route path="/dashboard/*" element={<AlihkanDashboard />} />

      {LembarIlustrasi && (
        <Route
          path="/dev/ilustrasi"
          element={
            <Suspense fallback={null}>
              <LembarIlustrasi />
            </Suspense>
          }
        />
      )}

      {/* L17 */}
      <Route path="*" element={<NotFound />} />
    </Routes>
    </div>
    </>
  );
}

export default App;
