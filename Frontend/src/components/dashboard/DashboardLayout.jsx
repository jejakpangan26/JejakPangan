import { LayoutDashboard, Package, Gauge, Users } from 'lucide-react';
import KerangkaAplikasi from '../ui/KerangkaAplikasi';

// Layar Admin Sistem (L12-L15). Header dan navigasi dari KerangkaAplikasi,
// sama dengan Admin Pabrik (PabrikLayout). Judul halaman ditulis di tiap
// halaman (h1); tab browser memakai utils/judulHalaman.js. L16 (Pengaturan)
// sengaja tidak masuk daftar nav: belum dirutekan (T12, user-flow.md).
const NAV_ITEMS = [
  { to: '/dashboard', label: 'Ringkasan', icon: LayoutDashboard, end: true },
  { to: '/dashboard/batch', label: 'Batch', icon: Package },
  { to: '/dashboard/iot', label: 'Monitoring IoT', icon: Gauge },
  { to: '/dashboard/pengguna', label: 'Pengguna', icon: Users },
];

export default function DashboardLayout({ children }) {
  return (
    <KerangkaAplikasi beranda="/dashboard" peran="Admin" labelMenu="Menu admin" menu={NAV_ITEMS}>
      <main className="mx-auto max-w-6xl px-4 pt-6 pb-10 sm:px-6 sm:pt-8">{children}</main>
    </KerangkaAplikasi>
  );
}
