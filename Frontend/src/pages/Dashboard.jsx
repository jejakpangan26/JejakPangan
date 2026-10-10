import { Outlet, useMatches } from 'react-router-dom';
import DashboardLayout from '../components/dashboard/DashboardLayout';

// Layout L12-L15 (Admin Sistem) -- sebelumnya sidebar placeholder
// inline-style tanpa token warna. Diganti DashboardLayout (padanan
// PabrikLayout, Chat 4) supaya konsisten dengan modul lain. Judul header
// diambil dari `handle.title` tiap route anak (App.jsx), bukan nama file.
export default function Dashboard() {
  const matches = useMatches();
  const title = [...matches].reverse().find((m) => m.handle?.title)?.handle?.title ?? 'Dasbor';

  return (
    <DashboardLayout title={title}>
      <Outlet />
    </DashboardLayout>
  );
}
