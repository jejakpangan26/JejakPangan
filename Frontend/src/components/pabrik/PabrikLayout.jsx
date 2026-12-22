import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ArrowLeft, FlaskConical, LogOut, Package, ListOrdered, Users } from 'lucide-react';
import useAuthStore from '../../store/useAuthStore';
import { keluar } from '../../services/sesi';
import { useInfoChain, tampilkanLabelSimulasi } from '../../services/modeChain';
import logo from '../../assets/logo.png';

// Kerangka layar Admin Pabrik (L06-L11). Bahasa visualnya mengikuti nav
// landing: header putih tembus pandang dengan logo, tombol pil, font
// Stack Sans. Navigasi: atas di desktop, bawah di HP.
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
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const infoChain = useInfoChain();

  const handleLogout = () => {
    keluar();
    navigate('/login', { replace: true });
  };

  const kelasLebar = lebar === 'sempit' ? 'max-w-2xl' : 'max-w-6xl';

  return (
    <div className="min-h-screen bg-jp-krem pb-24 font-body text-jp-tinta md:pb-0">
      <header className="jp-nav sticky top-0 z-30 border-b border-jp-hijau-garis/70 bg-jp-putih/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
          <Link
            to="/pabrik"
            className="flex min-h-[44px] items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-jp-amber"
          >
            <img src={logo} alt="" className="size-7" />
            <span className="font-heading text-lg font-bold tracking-tight text-jp-hijau-tua">JejakPangan</span>
            <span className="hidden rounded-full bg-jp-hijau-muda px-2.5 py-0.5 text-xs font-medium text-jp-hijau-tua sm:inline">
              Pabrik
            </span>
          </Link>

          {/* Penanda mode simulasi untuk uji: hanya bila Backend memakai
              CHAIN_MODE=simulated dan bukan production (lihat
              services/modeChain.js). Demo di hosting tetap bersih. */}
          {tampilkanLabelSimulasi(infoChain) && (
            <span
              title="Mode simulasi: batch tidak dicatat ke blockchain sungguhan."
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-jp-amber/70 bg-jp-amber-muda px-2.5 py-0.5 text-xs font-medium text-jp-hijau-tua"
            >
              <FlaskConical aria-hidden="true" className="size-3.5" />
              Simulasi
              <span className="sr-only">: batch tidak dicatat ke blockchain sungguhan</span>
            </span>
          )}
          </div>

          <nav aria-label="Menu pabrik" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-[40px] items-center rounded-full px-4 text-sm font-medium transition-colors ${
                    isActive ? 'bg-jp-hijau-tua text-jp-krem' : 'text-jp-tinta hover:bg-jp-hijau-muda'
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
              onClick={handleLogout}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-jp-hijau-sekunder transition-colors hover:bg-jp-hijau-muda focus-visible:outline-2 focus-visible:outline-jp-amber"
              aria-label="Keluar"
              title="Keluar"
            >
              <LogOut className="size-5" />
            </button>
          </div>
        </div>
      </header>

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

      <nav
        aria-label="Menu pabrik"
        className="jp-nav fixed inset-x-0 bottom-0 z-30 flex border-t border-jp-hijau-garis/70 bg-jp-putih/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-[60px] flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                isActive ? 'text-jp-hijau-tua' : 'text-jp-abu-teks'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                    isActive ? 'bg-jp-hijau-muda' : ''
                  }`}
                >
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
