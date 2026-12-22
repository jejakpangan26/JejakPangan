import { LayoutDashboard, Package, Gauge, Sprout, Users } from 'lucide-react';
import KerangkaAplikasi from '../ui/KerangkaAplikasi';
import { HALAMAN_MASUK_ADMIN } from '../../utils/roles';

// Layar Admin Sistem (L12-L15). Header dan navigasi dari KerangkaAplikasi,
// sama dengan Admin Pabrik (PabrikLayout). Judul halaman ditulis di tiap
// halaman (h1); tab browser memakai utils/judulHalaman.js. L16 (Pengaturan)
// sengaja tidak masuk daftar nav: belum dirutekan (T12, user-flow.md).
const NAV_ITEMS = [
  { to: '/admin', label: 'Ringkasan', icon: LayoutDashboard, end: true },
  { to: '/admin/batch', label: 'Batch', icon: Package },
  { to: '/admin/petani', label: 'Petani', icon: Sprout },
  { to: '/admin/iot', label: 'Monitoring IoT', labelPendek: 'IoT', icon: Gauge },
  { to: '/admin/pengguna', label: 'Pengguna', icon: Users },
];

export default function DashboardLayout({ children }) {
  return (
    <KerangkaAplikasi
      beranda="/admin"
      peran="Admin"
      labelMenu="Menu admin"
      menu={NAV_ITEMS}
      halamanMasuk={HALAMAN_MASUK_ADMIN}
    >
      <main className="mx-auto max-w-6xl px-4 pt-6 pb-10 sm:px-6 sm:pt-8">{children}</main>
    </KerangkaAplikasi>
  );
}
