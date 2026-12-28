import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { FlaskConical, LogOut } from 'lucide-react';
import useAuthStore from '../../store/useAuthStore';
import { keluar, keluarKeSplash } from '../../services/sesi';
import { useInfoChain, tampilkanLabelSimulasi } from '../../services/modeChain';
import logo from '../../assets/logo.png';
import DialogKonfirmasi from './DialogKonfirmasi';

// Kerangka bersama layar yang perlu login: Admin Pabrik (PabrikLayout) dan
// Admin Sistem (DashboardLayout). Bahasa visualnya mengikuti nav landing:
// logo dan font Stack Sans. Header putih polos dengan menu teks bergaris bawah.
// Navigasi: atas di desktop, bawah di HP. Konten halaman (<main>) diisi
// layout pemakainya.
//
// Props:
// - beranda: tujuan klik logo, mis. '/pabrik'.
// - peran: label di samping logo, mis. 'Pabrik'.
// - labelMenu: aria-label navigasi, mis. 'Menu pabrik'.
// - menu: [{ to, label, icon, end, labelPendek }]. labelPendek dipakai di
//   navigasi bawah HP bila label terlalu panjang untuk satu baris.
// - halamanMasuk: tujuan setelah keluar, mis. '/admin/masuk'. Bawaan '/login'.
// - keSplash: keluar kembali ke splash screen di landing (Admin Pabrik).
export default function KerangkaAplikasi({ beranda, peran, labelMenu, menu, halamanMasuk = '/login', keSplash = false, children }) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const infoChain = useInfoChain();

  // Keluar selalu dikonfirmasi dulu (keputusan Hans, 22 Desember 2026).
  const [tanyaKeluar, setTanyaKeluar] = useState(false);
  const [sedangKeluar, setSedangKeluar] = useState(false);

  const handleLogout = () => {
    if (keSplash) {
      setSedangKeluar(true);
      void keluarKeSplash('keluar');
      return;
    }
    keluar();
    navigate(halamanMasuk, { replace: true });
  };

  return (
    <div className="min-h-screen bg-jp-krem pb-24 font-body text-jp-tinta md:pb-0">
      <header className="sticky top-0 z-30 border-b border-jp-hijau-garis bg-jp-putih">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to={beranda}
              className="flex min-h-[44px] items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-jp-amber"
            >
              <img src={logo} alt="" className="size-7" />
              <span className="font-heading text-lg font-bold tracking-tight text-jp-hijau-tua">JejakPangan</span>
              <span className="hidden border-l border-jp-hijau-garis pl-2.5 text-sm text-jp-abu-teks sm:inline">
                {peran}
              </span>
            </Link>

            {/* Penanda mode simulasi untuk uji: hanya bila Backend memakai
                CHAIN_MODE=simulated dan bukan production (lihat
                services/modeChain.js). Demo di hosting tetap bersih. */}
            {tampilkanLabelSimulasi(infoChain) && (
              <span
                title="Mode simulasi: batch tidak dicatat ke blockchain sungguhan."
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-jp-amber-muda px-2 py-0.5 text-xs font-medium text-jp-hijau-tua"
              >
                <FlaskConical aria-hidden="true" className="size-3.5" />
                Simulasi
                <span className="sr-only">: batch tidak dicatat ke blockchain sungguhan</span>
              </span>
            )}
          </div>

          <nav aria-label={labelMenu} className="hidden h-full items-stretch gap-6 md:flex">
            {menu.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center whitespace-nowrap border-y-2 border-t-transparent text-sm transition-colors focus-visible:outline-2 focus-visible:outline-jp-amber ${
                    isActive
                      ? 'border-b-jp-hijau-tua font-bold text-jp-hijau-tua'
                      : 'border-b-transparent font-medium text-jp-abu-teks hover:text-jp-hijau-tua'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex min-w-0 items-center gap-1">
            {user?.name && (
              <span className="hidden max-w-[160px] truncate text-sm text-jp-abu-teks lg:block">{user.name}</span>
            )}
            <button
              type="button"
              onClick={() => setTanyaKeluar(true)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-jp-hijau-sekunder transition-colors hover:bg-jp-hijau-muda focus-visible:outline-2 focus-visible:outline-jp-amber"
              aria-label="Keluar"
              title="Keluar"
            >
              <LogOut className="size-5" />
            </button>
          </div>
        </div>
      </header>

      {children}

      <DialogKonfirmasi
        terbuka={tanyaKeluar}
        judul="Yakin ingin keluar?"
        sibuk={sedangKeluar}
        onYa={handleLogout}
        onBatal={() => setTanyaKeluar(false)}
      >
        {keSplash
          ? 'Sesi Anda diakhiri dan wallet diputus. Untuk masuk lagi, Anda perlu menghubungkan wallet atau memasukkan PIN.'
          : 'Sesi Anda diakhiri. Untuk masuk lagi, Anda perlu memasukkan nomor HP dan PIN.'}
      </DialogKonfirmasi>

      <nav
        aria-label={labelMenu}
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-jp-hijau-garis bg-jp-putih pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {menu.map(({ to, label, labelPendek, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            aria-label={labelPendek ? label : undefined}
            className={({ isActive }) =>
              `-mt-px flex min-h-[60px] min-w-0 flex-1 flex-col items-center justify-center gap-1 border-t-2 text-xs transition-colors ${
                isActive ? 'border-jp-hijau-tua font-bold text-jp-hijau-tua' : 'border-transparent font-medium text-jp-abu-teks'
              }`
            }
          >
            <Icon aria-hidden="true" className="size-5" />
            <span className="max-w-full truncate px-1">{labelPendek ?? label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
