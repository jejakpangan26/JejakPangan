import { Outlet } from 'react-router-dom';
import DashboardLayout from '../components/dashboard/DashboardLayout';

// Layout L12-L15 (Admin Sistem). Header dan navigasi sama dengan Admin
// Pabrik (components/ui/KerangkaAplikasi.jsx). Judul halaman ditulis di tiap
// halaman; judul tab browser dari utils/judulHalaman.js.
export default function Dashboard() {
  return (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  );
}
