import { Routes, Route } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import InputBatch from './pages/InputBatch';
import Verify from './pages/Verify';
import Dashboard from './pages/Dashboard';
import Riwayat from './pages/Riwayat';
import Overview from './pages/dashboard/Overview';
import ManajemenBatch from './pages/dashboard/ManajemenBatch';
import MonitoringIot from './pages/dashboard/MonitoringIot';
import Pengguna from './pages/dashboard/Pengguna';
import ProtectedRoute from './components/ProtectedRoute';
import NotFound from './pages/shared/NotFound';

// Distributor (L05)
import DistributorDaftarBatch from './pages/distributor/DaftarBatch';

// Admin Pabrik (L06-L11)
import PabrikAntrean from './pages/pabrik/Antrean';
import PabrikDaftarBatch from './pages/pabrik/DaftarBatch';
import PabrikBatchBaru from './pages/pabrik/BatchBaru';
import PabrikDetailBatch from './pages/pabrik/DetailBatch';
import PabrikDaftarPetani from './pages/pabrik/DaftarPetani';
import PabrikFormPetani from './pages/pabrik/FormPetani';

// Skeleton routing sesuai daftar layar L01-L17, user-flow.md bagian 5.
// Path dan role guard diambil persis dari sana. Layar yang belum
// dikerjakan (L05-L11) memakai PlaceholderScreen, bukan isi asli --
// itu kerjaan Chat 4/5.
//
// L16 (Pengaturan) SENGAJA tidak dirutekan: cakupan dan path belum
// ditentukan (user-flow.md T12, `docs/fe/status.md`). Settings.jsx tetap
// ada tapi belum disambungkan ke Routes mana pun.
//
// InputBatch.jsx dan Riwayat.jsx (route /input, /riwayat) bukan bagian
// dari L01-L17 -- keduanya sisa alur lama berbasis role `farmer`, yang
// sudah tidak bisa login (kontrak-api.md bagian 3 & 5). Route-nya
// dipertahankan apa adanya (tidak dihapus, tidak diubah) sesuai instruksi
// sesi ini untuk tidak mengubah isi file yang sudah ada; efeknya kedua
// layar ini jadi tidak terjangkau lewat UI mana pun. Diserahkan ke Chat 4
// untuk diputuskan (dihapus atau dijadikan dasar L08/L09).
function App() {
  return (
    <Routes>
      {/* L01 */}
      <Route path="/" element={<Landing />} />

      {/* L02 */}
      <Route path="/login" element={<Login />} />

      {/* L03 / L04 -- route ditentukan Backend (URL QR), lihat kontrak-api.md
          bagian 4 item 7: <PUBLIC_VERIFY_BASE_URL>/verify/<tokenId> */}
      <Route path="/verify/:tokenId" element={<Verify />} />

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

      {/* Sisa alur lama (bukan bagian L01-L17), lihat catatan di atas. */}
      <Route
        path="/input"
        element={
          <ProtectedRoute allowedRoles={['farmer']}>
            <InputBatch />
          </ProtectedRoute>
        }
      />
      <Route
        path="/riwayat"
        element={
          <ProtectedRoute allowedRoles={['farmer']}>
            <Riwayat />
          </ProtectedRoute>
        }
      />

      {/* L12-L15 -- Admin Sistem (admin) */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <Dashboard />
          </ProtectedRoute>
        }
      >
        <Route index element={<Overview />} />
        <Route path="batch" element={<ManajemenBatch />} />
        <Route path="iot" element={<MonitoringIot />} />
        <Route path="pengguna" element={<Pengguna />} />
      </Route>

      {/* L17 */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default App;
