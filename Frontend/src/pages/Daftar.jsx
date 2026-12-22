import { useEffect, useState, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, Lock, MapPin, Phone, User } from 'lucide-react';
import api, { getFieldErrors } from '../services/api';
import KerangkaMasuk from '../components/login/KerangkaMasuk';
import { kelasInput } from '../components/login/kelasInput';

// Pendaftaran mandiri Admin Pabrik (keputusan Hans, 22 Desember 2026).
// Pendaftar memilih cara masuk (nomor HP + PIN atau wallet). Akun berstatus
// menunggu dan baru bisa dipakai setelah disetujui Admin JejakPangan di
// halaman Pengguna (/admin/pengguna).

// Wallet (Reown AppKit) berat; dimuat hanya bila pendaftar memilih wallet.
const LoginWallet = lazy(() =>
  import('../components/login/LoginWallet').catch(() => ({
    default: function GagalMuatWallet() {
      return (
        <div role="alert" className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-xl text-jp-merah-tanah text-sm">
          Pendaftaran wallet tidak bisa dimuat. Periksa internet, lalu muat ulang halaman.
        </div>
      );
    },
  }))
);

const CARA = [
  { id: 'phone_pin', label: 'Nomor HP + PIN' },
  { id: 'wallet', label: 'Wallet' },
];

const KOSONG = { name: '', millName: '', regency: '', phone: '', pin: '', pinUlang: '' };

// Pemeriksaan di peramban hanya untuk umpan balik cepat; aturan yang mengikat
// tetap di Backend (services/pendaftaran.js).
function periksaData(f) {
  const g = {};
  if (!f.name.trim()) g.name = 'Nama wajib diisi';
  if (f.millName.trim().length < 2) g.millName = 'Nama penggilingan wajib diisi';
  if (f.regency.trim().length < 2) g.regency = 'Kabupaten/kota wajib diisi';
  return g;
}

function periksaHp(f) {
  const g = {};
  if (!/^0\d{8,14}$/.test(f.phone)) g.phone = 'Nomor HP diawali 0, 9-15 digit';
  if (!/^\d{6}$/.test(f.pin)) g.pin = 'PIN harus 6 digit angka';
  if (f.pinUlang !== f.pin) g.pinUlang = 'PIN tidak sama';
  return g;
}

function Kolom({ id, label, ikon: Ikon, galat, bantuan, children }) {
  const idBantuan = bantuan ? `${id}-bantuan` : undefined;
  const idGalat = galat ? `${id}-galat` : undefined;
  return (
    <div className="flex flex-col">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative mt-2">
        <Ikon aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 size-[18px] text-jp-hijau-sekunder" />
        {children({ 'aria-invalid': Boolean(galat), 'aria-describedby': [idGalat, idBantuan].filter(Boolean).join(' ') || undefined })}
      </div>
      {galat && (
        <p id={idGalat} className="mt-1.5 text-xs text-jp-merah-tanah">
          {galat}
        </p>
      )}
      {bantuan && !galat && (
        <p id={idBantuan} className="mt-1.5 text-[13px] text-jp-hijau-sekunder">
          {bantuan}
        </p>
      )}
    </div>
  );
}

function Berhasil({ hasil }) {
  return (
    <div role="status" className="flex flex-col">
      <CheckCircle2 aria-hidden="true" className="size-10 text-jp-hijau-tua" />
      <h1 className="mt-4 font-heading font-bold text-[28px] sm:text-[32px] leading-tight tracking-[-0.03em]">
        Pendaftaran terkirim
      </h1>
      <p className="mt-2 text-[15px] text-jp-hijau-sekunder">
        Admin JejakPangan akan memeriksa data Anda. Anda bisa masuk setelah pendaftaran disetujui.
      </p>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-jp-hijau-garis bg-white p-4 text-sm">
        <dt className="text-jp-hijau-sekunder">Nama</dt>
        <dd className="font-medium">{hasil.name}</dd>
        <dt className="text-jp-hijau-sekunder">Penggilingan</dt>
        <dd className="font-medium">{hasil.millName}</dd>
        <dt className="text-jp-hijau-sekunder">Kab/kota</dt>
        <dd className="font-medium">{hasil.regency}</dd>
        <dt className="text-jp-hijau-sekunder">Cara masuk</dt>
        <dd className="font-medium">{hasil.loginMethod === 'wallet' ? 'Wallet' : 'Nomor HP + PIN'}</dd>
      </dl>
      <Link
        to="/login"
        className="mt-7 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-jp-hijau-tua px-6 font-medium text-jp-krem transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber"
      >
        Ke halaman masuk
        <ArrowRight aria-hidden="true" className="size-[18px]" />
      </Link>
    </div>
  );
}

export default function Daftar() {
  const [form, setForm] = useState(KOSONG);
  const [galat, setGalat] = useState({});
  const [galatUmum, setGalatUmum] = useState('');
  const [mengirim, setMengirim] = useState(false);
  const [hasil, setHasil] = useState(null);
  const [cara, setCara] = useState('phone_pin');
  const [metode, setMetode] = useState(null);

  // Hanya tampilkan cara yang aktif di server (GET /auth/methods).
  useEffect(() => {
    let aktif = true;
    api
      .get('/auth/methods')
      .then((r) => aktif && setMetode(r.data?.data?.methods ?? []))
      .catch(() => aktif && setMetode(['phone_pin', 'wallet']));
    return () => {
      aktif = false;
    };
  }, []);
  const caraTerlihat = CARA.filter((c) => metode === null || metode.includes(c.id));

  const ubah = (kolom, saring) => (e) => {
    const nilai = saring ? saring(e.target.value) : e.target.value;
    setForm((f) => ({ ...f, [kolom]: nilai }));
    setGalat((g) => ({ ...g, [kolom]: undefined }));
    setGalatUmum('');
  };
  const hanyaAngka = (maks) => (v) => v.replace(/\D/g, '').slice(0, maks);

  const dataDaftar = { name: form.name.trim(), millName: form.millName.trim(), regency: form.regency.trim() };
  const dataLengkap = Object.keys(periksaData(form)).length === 0;

  const kirimHp = async (e) => {
    e.preventDefault();
    // Dengan wallet, pendaftaran dikirim lewat tombol wallet, bukan Enter.
    if (cara !== 'phone_pin') return;
    const g = { ...periksaData(form), ...periksaHp(form) };
    setGalat(g);
    setGalatUmum('');
    if (Object.keys(g).length) return;

    setMengirim(true);
    try {
      const res = await api.post('/auth/register/phone', { ...dataDaftar, phone: form.phone, pin: form.pin });
      setHasil(res.data.data);
    } catch (err) {
      const perKolom = getFieldErrors(err);
      if (Object.keys(perKolom).length) setGalat(perKolom);
      else setGalatUmum(err.friendlyMessage || 'Pendaftaran gagal. Coba lagi.');
    } finally {
      setMengirim(false);
    }
  };

  if (hasil) {
    return (
      <KerangkaMasuk headline="Daftarkan penggilingan Anda di JejakPangan.">
        <Berhasil hasil={hasil} />
      </KerangkaMasuk>
    );
  }

  return (
    <KerangkaMasuk headline="Daftarkan penggilingan Anda di JejakPangan.">
      <h1 className="font-heading font-bold text-[28px] sm:text-[32px] leading-tight tracking-[-0.03em]">
        Daftar Admin Pabrik
      </h1>
      <p className="mt-2 text-[15px] text-jp-hijau-sekunder">
        Untuk pengelola penggilingan padi. Akun bisa dipakai setelah disetujui Admin JejakPangan.
      </p>

      {galatUmum && (
        <div role="alert" className="mt-6 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-xl text-jp-merah-tanah text-sm">
          {galatUmum}
        </div>
      )}

      <form onSubmit={kirimHp} noValidate className="mt-7 flex flex-col gap-5">
        <fieldset className="flex flex-col gap-5">
          <legend className="sr-only">Data pendaftar</legend>
          <Kolom id="name" label="Nama lengkap" ikon={User} galat={galat.name}>
            {(aria) => (
              <input id="name" type="text" autoComplete="name" value={form.name} onChange={ubah('name')} className={kelasInput(galat.name)} {...aria} />
            )}
          </Kolom>
          <Kolom id="millName" label="Nama penggilingan" ikon={Building2} galat={galat.millName}>
            {(aria) => (
              <input id="millName" type="text" autoComplete="organization" value={form.millName} onChange={ubah('millName')} className={kelasInput(galat.millName)} {...aria} />
            )}
          </Kolom>
          <Kolom id="regency" label="Kabupaten/kota" ikon={MapPin} galat={galat.regency} bantuan="Lokasi penggilingan, misalnya Kabupaten Gresik.">
            {(aria) => (
              <input id="regency" type="text" autoComplete="address-level2" value={form.regency} onChange={ubah('regency')} className={kelasInput(galat.regency)} {...aria} />
            )}
          </Kolom>
        </fieldset>

        {caraTerlihat.length > 1 && (
          <fieldset>
            <legend className="text-sm font-medium">Cara masuk nanti</legend>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-jp-hijau-muda p-1">
              {caraTerlihat.map((c) => {
                const dipilih = cara === c.id;
                return (
                  <label
                    key={c.id}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-jp-hijau-tua ${
                      dipilih ? 'bg-white font-medium text-jp-hijau-tua shadow-sm' : 'text-jp-hijau-sekunder hover:text-jp-hijau-tua'
                    }`}
                  >
                    <input
                      type="radio"
                      name="cara"
                      value={c.id}
                      checked={dipilih}
                      onChange={() => setCara(c.id)}
                      className="sr-only"
                    />
                    {c.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        {cara === 'phone_pin' && (
          <>
            <Kolom id="phone" label="Nomor HP" ikon={Phone} galat={galat.phone}>
              {(aria) => (
                <input id="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="0812 3456 7890" value={form.phone} onChange={ubah('phone', hanyaAngka(15))} className={kelasInput(galat.phone)} {...aria} />
              )}
            </Kolom>
            <Kolom id="pin" label="Buat PIN 6 digit" ikon={Lock} galat={galat.pin}>
              {(aria) => (
                <input id="pin" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={form.pin} onChange={ubah('pin', hanyaAngka(6))} className={`${kelasInput(galat.pin)} tracking-[0.3em]`} {...aria} />
              )}
            </Kolom>
            <Kolom id="pinUlang" label="Ulangi PIN" ikon={Lock} galat={galat.pinUlang}>
              {(aria) => (
                <input id="pinUlang" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={form.pinUlang} onChange={ubah('pinUlang', hanyaAngka(6))} className={`${kelasInput(galat.pinUlang)} tracking-[0.3em]`} {...aria} />
              )}
            </Kolom>
            <button
              type="submit"
              disabled={mengirim}
              className="mt-2 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-jp-hijau-tua px-6 font-medium text-jp-krem transition hover:opacity-90 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber disabled:cursor-not-allowed disabled:opacity-70"
            >
              {mengirim ? 'Mengirim...' : 'Kirim pendaftaran'}
              {!mengirim && <ArrowRight aria-hidden="true" className="size-[18px]" />}
            </button>
          </>
        )}
      </form>

      {cara === 'wallet' && (
        <div className="mt-5">
          {!dataLengkap && (
            <p className="mb-3 text-sm text-jp-hijau-sekunder">Lengkapi nama, nama penggilingan, dan kabupaten/kota dulu.</p>
          )}
          <Suspense fallback={<p className="text-sm text-jp-hijau-sekunder py-6" aria-live="polite">Menyiapkan wallet...</p>}>
            <LoginWallet daftar={dataDaftar} nonaktif={!dataLengkap} onTerdaftar={setHasil} />
          </Suspense>
        </div>
      )}

      <p className="mt-8 text-sm text-jp-hijau-sekunder">
        Sudah punya akun?{' '}
        <Link to="/login" className="inline-flex min-h-[44px] items-center font-medium text-jp-hijau-tua underline underline-offset-4 hover:no-underline">
          Masuk
        </Link>
      </p>
    </KerangkaMasuk>
  );
}
