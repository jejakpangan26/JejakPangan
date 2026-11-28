import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Package, ListOrdered, Users } from 'lucide-react';
import useAuthStore from '../../store/useAuthStore';
import { keluar } from '../../services/sesi';

// Navigasi bersama L06-L11 (Admin Pabrik), padanan sidebar F-01 lama
// (Input Batch/Riwayat/Settings -> Antrean/Batch/Petani, user-flow.md 6.1).
// Bukan bagian eksplisit dari 7 poin instruksi sesi ini, tapi diperlukan
// supaya enam layar ini bisa dijelajahi -- komponen bersama modul Chat 4,
// murah diubah kalau tidak sesuai.
const NAV_ITEMS = [
  { to: '/pabrik', label: 'Antrean', icon: ListOrdered, end: true },
  { to: '/pabrik/batch', label: 'Batch', icon: Package },
  { to: '/pabrik/petani', label: 'Petani', icon: Users },
];

export default function PabrikLayout({ title, children }) {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);

  const handleLogout = () => {
    keluar();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-jp-krem pb-20 md:pb-0">
      <header className="sticky top-0 z-30 bg-jp-krem border-b border-jp-hijau-garis">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-['Stack_Sans_Headline'] font-bold text-lg text-jp-hijau-tua truncate">
              {title}
            </p>
            {user?.name && (
              <p className="text-xs text-jp-hijau-sekunder truncate">{user.name}</p>
            )}
          </div>
          <nav className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `min-h-[44px] px-4 flex items-center rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-jp-hijau-tua text-jp-krem'
                      : 'text-jp-hijau-tua hover:bg-jp-hijau-muda'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-jp-hijau-sekunder hover:bg-jp-hijau-muda transition-colors"
            aria-label="Keluar"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-5">{children}</main>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-jp-krem border-t border-jp-hijau-garis flex">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex-1 min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
                isActive ? 'text-jp-hijau-tua' : 'text-jp-hijau-nonaktif'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
