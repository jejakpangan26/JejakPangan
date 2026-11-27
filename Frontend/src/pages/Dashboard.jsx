import { Outlet, useLocation } from 'react-router-dom';
import DashboardLayout from '../components/dashboard/DashboardLayout';

// Layout L12-L15 (Admin Sistem) -- sebelumnya sidebar placeholder
// inline-style tanpa token warna. Diganti DashboardLayout (padanan
// PabrikLayout, Chat 4) supaya konsisten dengan modul lain.
//
// Judul header sebelumnya dibaca lewat `useMatches()` + `handle.title` per
// route anak (App.jsx) -- tapi `useMatches`/`handle` hanya didukung oleh
// data router (`createBrowserRouter`/`RouterProvider`). Aplikasi ini
// memakai `<BrowserRouter>` (main.jsx), router deklaratif yang TIDAK
// menyediakan context data router, jadi `useMatches` melempar
// "must be used within a data router" dan seluruh pohon di bawahnya tidak
// pernah ter-render (halaman putih kosong). Diganti `useLocation` + peta
// pathname->judul lokal, yang berjalan di router apa pun. Prop
// `handle={{title}}` di App.jsx (tidak pernah efektif dengan BrowserRouter)
// ikut dihapus.
const TITLE_BY_PATH = [
  { test: (p) => /^\/dashboard\/batch\/[^/]+\/?$/.test(p), title: 'Detail Batch' },
  { test: (p) => /^\/dashboard\/batch\/?$/.test(p), title: 'Manajemen Batch' },
  { test: (p) => /^\/dashboard\/iot\/?$/.test(p), title: 'Monitoring IoT' },
  { test: (p) => /^\/dashboard\/pengguna\/?$/.test(p), title: 'Pengguna' },
  { test: (p) => /^\/dashboard\/?$/.test(p), title: 'Ringkasan' },
];

export default function Dashboard() {
  const { pathname } = useLocation();
  const title = TITLE_BY_PATH.find((entry) => entry.test(pathname))?.title ?? 'Dasbor';

  return (
    <DashboardLayout title={title}>
      <Outlet />
    </DashboardLayout>
  );
}
