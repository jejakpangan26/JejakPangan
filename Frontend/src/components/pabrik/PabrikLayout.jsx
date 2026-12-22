import { Link } from 'react-router-dom';
import { ArrowLeft, Package, ListOrdered, Users } from 'lucide-react';
import KerangkaAplikasi from '../ui/KerangkaAplikasi';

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
        {kembali && (
          <Link
            to={kembali.ke}
            state={kembali.state}
            className="mb-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full text-sm font-medium text-jp-hijau-sekunder hover:text-jp-hijau-tua"
          >
            <ArrowLeft aria-hidden="true" className="size-4" /> {kembali.label}
          </Link>
        )}

        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h1 className="font-heading text-[26px] font-bold leading-tight tracking-[-0.02em] text-jp-tinta sm:text-[32px]">
                {title}
              </h1>
              {judulTambahan}
            </div>
            {subjudul && <p className="mt-1.5 text-[15px] text-jp-abu-teks">{subjudul}</p>}
          </div>
          {aksi && <div className="flex shrink-0 gap-2">{aksi}</div>}
        </div>

        {children}
      </main>
    </KerangkaAplikasi>
  );
}
