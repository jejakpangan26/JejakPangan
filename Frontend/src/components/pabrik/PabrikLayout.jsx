import { Package, ListOrdered, Users } from 'lucide-react';
import KerangkaAplikasi from '../ui/KerangkaAplikasi';
import KepalaHalaman from '../ui/KepalaHalaman';

// Layar Admin Pabrik (L06-L11). Header dan navigasi dari KerangkaAplikasi,
// sama dengan Admin Sistem (DashboardLayout).
const NAV_ITEMS = [
  { to: '/pabrik', label: 'Antrean', icon: ListOrdered, end: true },
  { to: '/pabrik/batch', label: 'Batch', icon: Package },
  { to: '/pabrik/petani', label: 'Petani', icon: Users },
];

// Props:
// - title: judul halaman (h1). Wajib.
// - subjudul: kalimat pendek di bawah judul.
// - aksi: tombol di kanan judul (mis. "Batch baru").
// - kembali: { ke, label } tautan kembali di atas judul.
// - judulTambahan: elemen di samping judul (mis. pill status).
// - lebar: 'lebar' (daftar, detail) atau 'sempit' (formulir).
export default function PabrikLayout({
  title,
  subjudul,
  aksi,
  kembali,
  judulTambahan,
  lebar = 'lebar',
  children,
}) {
  const kelasLebar = lebar === 'sempit' ? 'max-w-2xl' : 'max-w-6xl';

  return (
    <KerangkaAplikasi beranda="/pabrik" peran="Pabrik" labelMenu="Menu pabrik" menu={NAV_ITEMS} keSplash>
      <main className={`mx-auto ${kelasLebar} px-4 pt-6 pb-10 sm:px-6 sm:pt-8`}>
        <KepalaHalaman judul={title} subjudul={subjudul} aksi={aksi} kembali={kembali} tambahan={judulTambahan} />
        {children}
      </main>
    </KerangkaAplikasi>
  );
}
