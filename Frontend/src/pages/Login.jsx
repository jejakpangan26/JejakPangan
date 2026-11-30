import { useState, useEffect, lazy, Suspense } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Lock, Phone, QrCode, ShieldCheck } from 'lucide-react';
import useAuthStore from '../store/useAuthStore';
import logo from '../assets/logo.png';
import api, { getFieldErrors } from '../services/api';
import { getLoginDestination } from '../utils/roles';
import { sesiBerlaku } from '../utils/sesi';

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
// fungsi: petani tidak punya akun (keputusan.md bagian 4) dan role ditentukan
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

const KEUNGGULAN = [
  'Data batch di-hash SHA-256 & dicatat di Polygon',
  'Sensor IoT memantau kadar air & berat secara real-time',
  'QR Code siap cetak untuk setiap kemasan',
];

const TAB = [
  { id: 'phone_pin', label: 'Nomor HP', sub: 'Masuk dengan nomor HP dan PIN 6 digit yang terdaftar.' },
  { id: 'wallet', label: 'Wallet Admin Pabrik', sub: 'Admin Pabrik masuk dengan wallet yang sudah didaftarkan Admin Sistem.' },
];

const kelasInput = (adaGalat) =>
  `w-full h-12 pl-11 pr-4 rounded-xl border bg-white text-base text-jp-hijau-tua placeholder:text-jp-hijau-sekunder/70 transition-colors focus:outline-none focus:ring-2 ${
    adaGalat
      ? 'border-jp-merah-tanah focus:ring-jp-merah-tanah/30'
      : 'border-jp-hijau-garis focus:border-jp-hijau-tua focus:ring-jp-amber/50'
  }`;

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = searchParams.get('next') || '';
  const setCredentials = useAuthStore((state) => state.setCredentials);
  const token = useAuthStore((state) => state.token);
  const role = useAuthStore((state) => state.role);
  const kedaluwarsa = useAuthStore((state) => state.kedaluwarsa);
  const alasanKeluar = useAuthStore((state) => state.alasanKeluar);

  // GET /auth/methods menentukan tab mana yang ditampilkan (L02: "hanya
  // menampilkan metode yang aktif"). null = masih memuat.
  const [methods, setMethods] = useState(null);
  const [activeTab, setActiveTab] = useState('phone_pin');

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

  const showPhoneTab = methods === null || methods.includes('phone_pin');
  const showWalletTab = methods === null || methods.includes('wallet');
  const tabTerlihat = TAB.filter((t) => (t.id === 'phone_pin' ? showPhoneTab : showWalletTab));
  const tabAktif = TAB.find((t) => t.id === activeTab) ?? TAB[0];

  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');

  const [phoneError, setPhoneError] = useState('');
  const [pinError, setPinError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [inactiveRoleMessage, setInactiveRoleMessage] = useState('');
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
      const response = await api.post('/auth/login', { phone, pin });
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
    <div className="min-h-screen bg-jp-krem font-body text-jp-hijau-tua lg:grid lg:grid-cols-[43fr_57fr]">
      {/* Panel merek. Di layar sempit hanya logo; headline dan poin tampil di lg. */}
      <aside className="relative overflow-hidden bg-jp-hijau-tua text-jp-krem px-6 py-5 sm:px-10 lg:flex lg:flex-col lg:px-16 lg:py-14">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute hidden lg:block rounded-full border border-jp-amber/30 size-[700px] left-[180px] top-[380px]"
        />
        <Link to="/" className="relative inline-flex items-center gap-3 min-h-[44px] w-fit rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-jp-amber">
          <img src={logo} alt="" className="size-9 lg:size-[42px]" />
          <span className="font-heading text-xl lg:text-2xl font-bold tracking-tight">JejakPangan</span>
        </Link>

        <div className="relative hidden lg:flex lg:flex-1 lg:flex-col lg:justify-center">
          {/* Desain menulis "petani"; petani tidak memakai portal ini
              (keputusan.md bagian 4), jadi diganti "pabrik". */}
          <h2 className="font-heading font-bold text-[44px] leading-[1.15] tracking-[-0.03em] max-w-[480px]">
            Satu portal untuk pabrik, distributor, dan admin rantai pasok beras Jawa Timur.
          </h2>
          <ul className="mt-8 flex flex-col gap-4">
            {KEUNGGULAN.map((teks) => (
              <li key={teks} className="flex items-center gap-3 text-base text-jp-krem/90">
                <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-jp-amber" strokeWidth={2} />
                {teks}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative hidden lg:block text-[13px] text-jp-krem/65">
          © 2026 JejakPangan · ITS Chapter — Indonesia Blockchain Center
        </p>
      </aside>

      <main className="flex items-start justify-center px-6 py-10 sm:px-10 sm:py-16 lg:items-center lg:py-14">
        <div className="w-full max-w-[420px]">
          <h1 className="font-heading font-bold text-[28px] sm:text-[32px] leading-tight tracking-[-0.03em]">
            Selamat datang kembali
          </h1>
          <p className="mt-2 text-[15px] text-jp-hijau-sekunder">{tabAktif.sub}</p>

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
            <div id="panel-phone_pin" role="tabpanel" aria-labelledby="tab-phone_pin" className="mt-7">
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
                  Lupa PIN? Hubungi admin JejakPangan.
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
        </div>
      </main>
    </div>
  );
}
