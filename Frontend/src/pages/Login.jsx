import { useState, useEffect, lazy, Suspense } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Lock, Phone, QrCode, UserPlus } from 'lucide-react';
import useAuthStore from '../store/useAuthStore';
import KerangkaMasuk from '../components/login/KerangkaMasuk';
import { kelasInput } from '../components/login/kelasInput';
import api, { getFieldErrors } from '../services/api';
import { getLoginDestination } from '../utils/roles';
import { sesiBerlaku } from '../utils/sesi';
import { KUNCI_ALASAN_KELUAR } from '../services/sesi';

// Reown AppKit berat. Dimuat hanya saat tab wallet dibuka, supaya bundel
// utama (termasuk halaman verifikasi publik /verify) tidak ikut memuatnya.
// Bila file-nya gagal diunduh (koneksi putus), tampilkan pesan, bukan layar kosong.
//
// Setelah deploy baru, tab lama bisa meminta file chunk yang sudah diganti.
// Dimuat ulang sekali (main.jsx, vite:preloadError); pesan di bawah hanya
// muncul bila memuat ulang pun tetap gagal (koneksi benar-benar putus).
const LoginWallet = lazy(() =>
  import('../components/login/LoginWallet').catch(() => ({
    default: function GagalMuatWallet() {
      return (
        <div role="alert" className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-xl text-jp-merah-tanah text-sm">
          Login wallet tidak bisa dimuat. Periksa internet, lalu muat ulang halaman.
        </div>
      );
    },
  }))
);

// Tampilan: Figma "JejakPangan — UI Design", frame 03 · Login.
//
// Tab peran di desain (Petani / Distributor / Admin) TIDAK dipakai sebagai
// fungsi: petani tidak punya akun di sistem ini dan role ditentukan
// Backend dari akun. Gaya pill-nya dipakai untuk dua jalur login yang ada
// (keputusan Hans, 2026-11-28):
// - Nomor HP + PIN: untuk distributor dan Admin Sistem. Handler di bawah
//   hanya menolak role `farmer`; akun mill_operator yang punya nomor HP dan
//   PIN tetap diteruskan ke /pabrik. Wallet-only untuk mill_operator belum
//   ditegakkan di FE maupun Backend (status.md bagian D, D3) -- keputusan
//   Fasa dan Hans, sengaja tidak diubah di sini.
// - Wallet (extension browser langsung, atau WalletConnect lewat Reown AppKit
//   -> tantangan -> personal_sign -> verify): untuk Admin Pabrik, lihat
//   components/login/LoginWallet.jsx.


const TAB = [
  { id: 'phone_pin', label: 'Nomor HP', sub: 'Admin Pabrik dan distributor masuk dengan nomor HP dan PIN 6 digit.' },
  { id: 'wallet', label: 'Wallet Admin Pabrik', sub: 'Admin Pabrik masuk dengan wallet yang sudah disetujui Admin JejakPangan.' },
];

// Dua pintu masuk (keputusan Hans, 22 Desember 2026):
// - 'umum'  (/login): Admin Pabrik dan distributor, nomor HP atau wallet.
// - 'admin' (/admin/masuk): hanya Admin JejakPangan, nomor HP + PIN.
// Akun yang masuk lewat pintu yang salah dijawab backend persis seperti
// kredensial salah, supaya /login tidak membocorkan akun admin.
const PINTU = {
  umum: {
    endpoint: '/auth/login',
    judul: 'Selamat datang kembali',
    headline: 'Satu portal untuk pabrik dan distributor rantai pasok beras Jawa Timur.',
  },
  admin: {
    endpoint: '/auth/admin/login',
    judul: 'Masuk Admin JejakPangan',
    sub: 'Khusus Admin JejakPangan. Masuk dengan nomor HP dan PIN 6 digit.',
    headline: 'Panel Admin JejakPangan untuk mengelola pengguna, batch, dan alat pemeriksa mutu.',
  },
};


export default function Login({ portal = 'umum' }) {
  const pintu = PINTU[portal] ?? PINTU.umum;
  const pintuAdmin = portal === 'admin';
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get('next') || '';
  const setCredentials = useAuthStore((state) => state.setCredentials);
  const token = useAuthStore((state) => state.token);
  const role = useAuthStore((state) => state.role);
  const kedaluwarsa = useAuthStore((state) => state.kedaluwarsa);
  const alasanKeluar = useAuthStore((state) => state.alasanKeluar);
  // Dibaca sekali dari sessionStorage: keluarKeSplash memuat ulang halaman,
  // jadi alasan di memori sudah hilang.
  const [walletTerputus] = useState(() => {
    try {
      const alasan = window.sessionStorage.getItem(KUNCI_ALASAN_KELUAR);
      window.sessionStorage.removeItem(KUNCI_ALASAN_KELUAR);
      return alasan === 'wallet-terputus';
    } catch {
      return false;
    }
  });

  // GET /auth/methods menentukan tab mana yang ditampilkan (L02: "hanya
  // menampilkan metode yang aktif"). null = masih memuat.
  const [methods, setMethods] = useState(null);
  // Sesi berakhir karena wallet terputus: langsung buka tab wallet.
  const [activeTab, setActiveTab] = useState(() => (walletTerputus && !pintuAdmin ? 'wallet' : 'phone_pin'));

  useEffect(() => {
    let mounted = true;
    api
      .get('/auth/methods')
      .then((response) => {
        if (!mounted) return;
        const list = response.data?.data?.methods ?? [];
        setMethods(list);
        if (!list.includes('phone_pin') && list.includes('wallet')) {
          setActiveTab('wallet');
        }
      })
      .catch(() => {
        // Galat jaringan: tampilkan kedua tab sebagai cadangan, daripada
        // mengunci user dari satu-satunya jalur yang bekerja.
        if (mounted) setMethods(['phone_pin', 'wallet']);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const showPhoneTab = pintuAdmin || methods === null || methods.includes('phone_pin');
  const showWalletTab = !pintuAdmin && (methods === null || methods.includes('wallet'));
  const tabTerlihat = TAB.filter((t) => (t.id === 'phone_pin' ? showPhoneTab : showWalletTab));
  const tabAktif = TAB.find((t) => t.id === activeTab) ?? TAB[0];

  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');

  const [phoneError, setPhoneError] = useState('');
  const [pinError, setPinError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [inactiveRoleMessage, setInactiveRoleMessage] = useState('');
  // Pendaftaran yang menunggu persetujuan bukan galat: ditampilkan sebagai info.
  const [infoMessage, setInfoMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handlePhoneChange = (e) => {
    const val = e.target.value.replace(/\D/g, '');
    setPhone(val);
    if (val) setPhoneError('');
    setGeneralError('');
  };

  const handlePinChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setPin(val);
    if (val) setPinError('');
    setGeneralError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    let hasError = false;

    setGeneralError('');
    setPhoneError('');
    setPinError('');
    setInactiveRoleMessage('');
    setInfoMessage('');

    if (!phone) {
      setPhoneError('Nomor HP tidak boleh kosong');
      hasError = true;
    }

    if (pin.length < 6) {
      setPinError('PIN harus terisi 6 digit');
      hasError = true;
    }

    if (hasError) return;

    setIsLoading(true);
    try {
      const response = await api.post(pintu.endpoint, { phone, pin });
      const data = response.data.data || response.data;

      // Role `farmer` tidak punya tujuan (user-flow.md bagian 1: "Tampilkan
      // pesan bahwa akun ini tidak dipakai lagi"). Tidak seharusnya terjadi
      // karena akun farmer dinonaktifkan saat migrasi, tapi ditangani
      // eksplisit sesuai dokumen, bukan diasumsikan tidak akan pernah muncul.
      if (data.user.role === 'farmer') {
        setInactiveRoleMessage('Akun ini tidak dipakai lagi di JejakPangan.');
        setIsLoading(false);
        return;
      }

      setCredentials(data.user, data.token);
      // replace: tombol Back dari halaman tujuan tidak kembali ke /login.
      navigate(getLoginDestination(data.user.role, next), { replace: true });
    } catch (error) {
      const fieldErrors = getFieldErrors(error);

      if (Object.keys(fieldErrors).length > 0) {
        if (fieldErrors.phone) setPhoneError(fieldErrors.phone);
        if (fieldErrors.pin) setPinError(fieldErrors.pin);
      } else if (error.response?.data?.error?.code === 'ACCOUNT_PENDING') {
        setInfoMessage(error.friendlyMessage);
      } else {
        setGeneralError(error.friendlyMessage || 'Data login tidak valid');
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Masih punya sesi aktif (mis. menekan Back ke /login): langsung ke
  // halamannya, tanpa menambah riwayat.
  if (role && sesiBerlaku(token, kedaluwarsa)) {
    return <Navigate to={getLoginDestination(role, next)} replace />;
  }

  return (
    <KerangkaMasuk headline={pintu.headline}>
          <h1 className="font-heading font-bold text-[28px] sm:text-[32px] leading-tight tracking-[-0.03em]">
            {pintu.judul}
          </h1>
          <p className="mt-2 text-[15px] text-jp-hijau-sekunder">{pintu.sub ?? tabAktif.sub}</p>

          {tabTerlihat.length > 1 && (
            <div role="tablist" aria-label="Cara masuk" className="mt-7 grid grid-cols-2 gap-1 rounded-full bg-jp-hijau-muda p-1">
              {tabTerlihat.map((t) => {
                const aktif = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    id={`tab-${t.id}`}
                    type="button"
                    role="tab"
                    aria-selected={aktif}
                    aria-controls={`panel-${t.id}`}
                    onClick={() => setActiveTab(t.id)}
                    className={`min-h-[44px] rounded-full px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-hijau-tua ${
                      aktif
                        ? 'bg-white font-medium text-jp-hijau-tua shadow-sm'
                        : 'text-jp-hijau-sekunder hover:text-jp-hijau-tua'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}

          {walletTerputus && (
            <div role="status" className="mt-6 p-3 bg-jp-amber-muda border border-jp-amber rounded-xl text-jp-hijau-tua text-sm">
              Wallet terputus, jadi sesi Admin Pabrik diakhiri. Hubungkan wallet lagi untuk masuk.
            </div>
          )}

          {alasanKeluar === 'kedaluwarsa' && (
            <div role="status" className="mt-6 p-3 bg-jp-amber-muda border border-jp-amber rounded-xl text-jp-hijau-tua text-sm">
              Sesi Anda sudah berakhir (maksimal 1 jam). Silakan masuk lagi.
            </div>
          )}

          {inactiveRoleMessage && (
            <div role="alert" className="mt-6 p-3 bg-jp-amber-muda border border-jp-amber rounded-xl text-jp-hijau-tua text-sm">
              {inactiveRoleMessage}
            </div>
          )}

          {activeTab === 'phone_pin' && showPhoneTab && (
            <div
              id="panel-phone_pin"
              role={tabTerlihat.length > 1 ? 'tabpanel' : undefined}
              aria-labelledby={tabTerlihat.length > 1 ? 'tab-phone_pin' : undefined}
              className="mt-7"
            >
              {infoMessage && (
                <div role="status" className="mb-5 p-3 bg-jp-amber-muda border border-jp-amber rounded-xl text-jp-hijau-tua text-sm">
                  {infoMessage}
                </div>
              )}
              {generalError && (
                <div role="alert" className="mb-5 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-xl text-jp-merah-tanah text-sm">
                  {generalError}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="flex flex-col">
                <label htmlFor="phone" className="text-sm font-medium">
                  Nomor HP
                </label>
                <div className="relative mt-2">
                  <Phone aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 size-[18px] text-jp-hijau-sekunder" />
                  <input
                    id="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={phone}
                    onChange={handlePhoneChange}
                    placeholder="0812 3456 7890"
                    aria-invalid={!!phoneError}
                    aria-describedby={phoneError ? 'phone-error' : undefined}
                    className={kelasInput(phoneError)}
                  />
                </div>
                {phoneError && <p id="phone-error" className="mt-1.5 text-xs text-jp-merah-tanah">{phoneError}</p>}

                <label htmlFor="pin" className="mt-5 text-sm font-medium">
                  PIN 6 digit
                </label>
                <div className="relative mt-2">
                  <Lock aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 size-[18px] text-jp-hijau-sekunder" />
                  <input
                    id="pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete="current-password"
                    maxLength={6}
                    value={pin}
                    onChange={handlePinChange}
                    aria-invalid={!!pinError}
                    aria-describedby={pinError ? 'pin-error pin-bantuan' : 'pin-bantuan'}
                    className={`${kelasInput(pinError)} tracking-[0.3em]`}
                  />
                </div>
                {pinError && <p id="pin-error" className="mt-1.5 text-xs text-jp-merah-tanah">{pinError}</p>}
                <p id="pin-bantuan" className="mt-2 text-[13px] text-jp-hijau-sekunder">
                  {pintuAdmin ? 'Lupa PIN? Hubungi tim JejakPangan.' : 'Lupa PIN? Hubungi admin JejakPangan.'}
                </p>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="mt-7 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-jp-hijau-tua px-6 font-medium text-jp-krem transition hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isLoading ? 'Memproses...' : 'Masuk'}
                  {!isLoading && <ArrowRight aria-hidden="true" className="size-[18px]" />}
                </button>
              </form>
            </div>
          )}

          {activeTab === 'wallet' && showWalletTab && (
            <div id="panel-wallet" role="tabpanel" aria-labelledby="tab-wallet" className="mt-7">
              <Suspense
                fallback={
                  <p className="text-sm text-jp-hijau-sekunder py-6" aria-live="polite">
                    Menyiapkan login wallet...
                  </p>
                }
              >
                <LoginWallet next={next} />
              </Suspense>
            </div>
          )}

          {!pintuAdmin && (
            <p className="mt-8 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-jp-hijau-sekunder">
              Admin Pabrik belum punya akun?
              <Link
                to="/daftar"
                className="inline-flex min-h-[44px] items-center gap-1.5 font-medium text-jp-hijau-tua underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber"
              >
                <UserPlus aria-hidden="true" className="size-4" />
                Daftar di sini
              </Link>
            </p>
          )}

          {!pintuAdmin && (
            <>
            <div className="mt-9 flex items-center gap-3 text-[13px] text-jp-hijau-sekunder" aria-hidden="true">
              <span className="h-px flex-1 bg-jp-hijau-garis" />
              atau
              <span className="h-px flex-1 bg-jp-hijau-garis" />
            </div>

            <Link
              to="/"
              className="mt-9 inline-flex h-12 items-center gap-2.5 rounded-full border border-jp-hijau-garis bg-white px-6 font-medium text-jp-hijau-tua transition-colors hover:border-jp-hijau-tua focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber"
            >
              Cek keaslian beras (tanpa login)
              <QrCode aria-hidden="true" className="size-[18px]" />
            </Link>
            <p className="mt-8 text-[13px] text-jp-hijau-sekunder">
              Konsumen tidak perlu akun — cukup scan QR Code pada kemasan.
            </p>
            </>
          )}
    </KerangkaMasuk>
  );
}
