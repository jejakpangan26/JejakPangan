import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Ban, Plus, RotateCcw, X } from 'lucide-react';
import Banner from '../../components/ui/Banner';
import KepalaHalaman from '../../components/ui/KepalaHalaman';
import KotakCari from '../../components/ui/KotakCari';
import NavigasiHalaman from '../../components/ui/NavigasiHalaman';
import TabSaring from '../../components/ui/TabSaring';
import Tombol from '../../components/ui/Tombol';
import { Galat, Kosong, Pemuat } from '../../components/ui/Keadaan';
import { kelasInput } from '../../components/ui/kelas';
import api, { getFieldErrors } from '../../services/api';
import useAuthStore from '../../store/useAuthStore';
import { formatDateTime } from '../../utils/format';
import { relatif } from '../../utils/iotMonitor';
import { kontakMasuk, labelPeran, METODE_MASUK, PERAN, singkatWallet, STATUS_AKUN, URUTAN_PERAN } from '../../utils/pengguna';

// Kolom daftar di layar lebar, dipakai baris judul dan baris akun.
const KOLOM = 'md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_8rem] md:items-baseline md:gap-4';

// L15. Pengguna -- `/admin/pengguna` (user-flow.md bagian 3.4 dan 5).
// Admin Pabrik bisa dibuat di sini (wallet atau nomor HP + PIN) atau mendaftar
// sendiri di /daftar; pendaftaran mandiri ditinjau lewat tab "Menunggu
// persetujuan" (keputusan Hans, 22 Desember 2026).
export default function Pengguna() {
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(''); // '' | 'pending'
  const [pendingCount, setPendingCount] = useState(0);
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [roleCounts, setRoleCounts] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pesan, setPesan] = useState('');

  const [panel, setPanel] = useState(null); // null | 'add' | { user }

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get('/users', {
        params: { page, limit: 20, role: roleFilter || undefined, status: statusFilter || undefined, q: cari.trim() || undefined },
      })
      .then((response) => {
        const data = response.data?.data ?? {};
        setItems(data.items ?? []);
        setMeta(data.meta ?? null);
        if (data.roleCounts) setRoleCounts(data.roleCounts);
        setPendingCount(data.pendingCount ?? 0);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat daftar pengguna.'))
      .finally(() => setLoading(false));
  }, [page, roleFilter, statusFilter, cari]);

  useEffect(() => {
    const timer = setTimeout(load, cari ? 350 : 0);
    return () => clearTimeout(timer);
  }, [load, cari]);

  const handleSaved = (teks) => {
    setPanel(null);
    if (teks) setPesan(teks);
    load();
  };

  const total = roleCounts ? URUTAN_PERAN.reduce((n, r) => n + (roleCounts[r] ?? 0), 0) : null;
  // '__pending' = filter status, bukan peran.
  const tabs = [
    { value: '', label: 'Semua', jumlah: total },
    { value: '__pending', label: 'Menunggu persetujuan', jumlah: pendingCount },
    ...URUTAN_PERAN.map((r) => ({ value: r, label: PERAN[r].label, jumlah: roleCounts?.[r] ?? null })),
  ];
  const pilihTab = (value) => {
    setStatusFilter(value === '__pending' ? 'pending' : '');
    setRoleFilter(value === '__pending' ? '' : value);
    setPage(1);
  };
  const tabAktif = statusFilter === 'pending' ? '__pending' : roleFilter;

  return (
    <>
      <KepalaHalaman
        judul="Pengguna"
        aksi={
          <Tombol onClick={() => setPanel('add')}>
            <Plus aria-hidden="true" className="size-4" /> Tambah akun
          </Tombol>
        }
      />

      <div className="flex flex-col gap-4">
        {pesan && (
          <Banner
            nada="sukses"
            aksi={
              <button type="button" onClick={() => setPesan('')} aria-label="Tutup pesan" className="-m-3 flex size-11 items-center justify-center">
                <X aria-hidden="true" className="size-4" />
              </button>
            }
          >
            {pesan}
          </Banner>
        )}

        {pendingCount > 0 && statusFilter !== 'pending' && (
          <Banner
            nada="peringatan"
            aksi={
              <button type="button" onClick={() => pilihTab('__pending')} className="-my-3 min-h-[44px] font-bold underline underline-offset-4">
                Tinjau
              </button>
            }
          >
            {pendingCount} pendaftaran Admin Pabrik menunggu persetujuan.
          </Banner>
        )}

        <KotakCari
          label="Cari pengguna"
          value={cari}
          onChange={(e) => {
            setCari(e.target.value);
            setPage(1);
          }}
          placeholder="Cari nama, nomor HP, atau alamat wallet"
        />

        <TabSaring label="Saring menurut peran" pilihan={tabs} nilai={tabAktif} onPilih={pilihTab} />

        {loading && !items && <Pemuat teks="Memuat pengguna..." />}
        {!loading && error && <Galat pesan={error} onUlang={load} />}

        {!error && items && items.length === 0 && !loading && (
          <Kosong
            judul={
              cari
                ? `Tidak ada pengguna yang cocok dengan "${cari}".`
                : statusFilter === 'pending'
                  ? 'Tidak ada pendaftaran yang menunggu persetujuan.'
                  : 'Belum ada pengguna untuk peran ini.'
            }
          >
            {cari ? 'Periksa ejaan, atau cari dengan nomor HP/alamat wallet.' : null}
          </Kosong>
        )}

        {!error && items && items.length > 0 && (
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <div aria-hidden="true" className={`hidden border-b border-jp-hijau-garis pb-2.5 text-xs font-medium text-jp-abu-teks ${KOLOM}`}>
              <span>Nama</span>
              <span>Peran</span>
              <span>Penggilingan</span>
              <span>Cara masuk</span>
              <span>Terakhir masuk</span>
            </div>
            <ul className="divide-y divide-jp-hijau-garis border-b border-jp-hijau-garis">
              {items.map((u) => (
                <li key={u.id}>
                  <BarisPengguna user={u} sendiri={u.id === currentUserId} onBuka={() => setPanel({ user: u })} />
                </li>
              ))}
            </ul>
          </div>
        )}

        {!error && <NavigasiHalaman meta={meta} onPindah={setPage} />}
      </div>

      {panel && (
        <Laci judul={panel === 'add' ? 'Tambah akun' : panel.user.name} onClose={() => setPanel(null)}>
          {panel === 'add' ? (
            <FormTambah onSaved={handleSaved} />
          ) : STATUS_AKUN[panel.user.status] ? (
            <TinjauPendaftaran key={panel.user.id} user={panel.user} onSaved={handleSaved} />
          ) : (
            <DetailPengguna key={panel.user.id} user={panel.user} isSelf={panel.user.id === currentUserId} onSaved={handleSaved} />
          )}
        </Laci>
      )}
    </>
  );
}

// Satu akun: bertumpuk di HP, satu baris berkolom di layar lebar.
function BarisPengguna({ user: u, sendiri, onBuka }) {
  return (
    <button
      type="button"
      onClick={onBuka}
      className={`block w-full py-3 text-left text-sm text-jp-tinta transition-colors hover:bg-jp-putih focus-visible:outline-2 focus-visible:outline-jp-amber ${KOLOM}`}
    >
      <span className="block min-w-0">
        <span className={`font-bold underline-offset-4 md:underline ${u.isActive ? 'text-jp-hijau-tua' : 'text-jp-abu-teks'}`}>{u.name}</span>
        {sendiri && <span className="text-jp-abu-teks"> (Anda)</span>}
        {STATUS_AKUN[u.status] && (
          <span className={`block text-xs font-medium ${u.status === 'rejected' ? 'text-jp-merah-tanah' : 'text-jp-amber-teks'}`}>{STATUS_AKUN[u.status].label}</span>
        )}
        {!u.isActive && <span className="block text-xs font-medium text-jp-merah-tanah">Nonaktif</span>}
      </span>
      <span className="block min-w-0">{labelPeran(u.role)}</span>
      <span className={`min-w-0 ${u.millName ? 'block' : 'hidden md:block md:text-jp-abu-teks'}`}>{u.millName ? [u.millName, u.regency].filter(Boolean).join(', ') : '-'}</span>
      <span className="block min-w-0 text-jp-abu-teks">{kontakMasuk(u).teks}</span>
      <span className="block text-jp-abu-teks" title={u.lastLoginAt ? formatDateTime(u.lastLoginAt) : undefined}>
        <span className="md:hidden">{u.lastLoginAt ? 'Terakhir masuk ' : ''}</span>
        {u.lastLoginAt ? relatif(u.lastLoginAt) : 'Belum pernah masuk'}
      </span>
    </button>
  );
}

// Panel samping di layar lebar, lembar dari bawah di HP. Escape dan klik di
// luar menutup; fokus pindah ke panel saat dibuka dan kembali saat ditutup.
function Laci({ judul, onClose, children }) {
  const idJudul = useId();
  const panelRef = useRef(null);
  // onClose dari induk berubah tiap render; lewat ref supaya efek di bawah
  // hanya jalan saat laci dibuka/ditutup (fokus tidak melompat).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const sebelumnya = document.activeElement;
    const overflowLama = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    const tutup = (e) => e.key === 'Escape' && onCloseRef.current();
    document.addEventListener('keydown', tutup);
    return () => {
      document.removeEventListener('keydown', tutup);
      document.body.style.overflow = overflowLama;
      sebelumnya?.focus?.();
    };
  }, []);

  return (
    <div
      // Backdrop hanya untuk mouse; keyboard menutup lewat Escape dan tombol Tutup.
      role="presentation"
      className="fixed inset-0 z-40 flex items-end md:items-stretch md:justify-end bg-jp-hijau-tua/40"
      onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idJudul}
        tabIndex={-1}
        className="w-full md:max-w-md max-h-[92vh] md:max-h-none md:h-full overflow-y-auto bg-jp-krem focus:outline-none"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-jp-hijau-garis bg-jp-krem px-5 py-3">
          <h2 id={idJudul} className="font-heading font-bold text-lg text-jp-hijau-tua truncate">
            {judul}
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-jp-hijau-sekunder">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 pb-10">{children}</div>
      </div>
    </div>
  );
}

const EMPTY_ADD_FORM = { name: '', role: 'mill_operator', caraPabrik: 'wallet', walletAddress: '', phone: '', pin: '' };

function FormTambah({ onSaved }) {
  const [form, setForm] = useState(EMPTY_ADD_FORM);
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [saving, setSaving] = useState(false);
  const peran = PERAN[form.role];
  // Hanya Admin Pabrik yang boleh memakai wallet; peran lain nomor HP + PIN.
  const pakaiWallet = form.role === 'mill_operator' && form.caraPabrik === 'wallet';

  const ubah = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setGeneralError('');
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Nama tidak boleh kosong';
    if (pakaiWallet) {
      if (!/^0x[0-9a-fA-F]{40}$/.test(form.walletAddress.trim())) {
        next.walletAddress = 'Alamat wallet tidak valid (contoh: 0x diikuti 40 karakter heksadesimal)';
      }
    } else {
      if (!/^0\d{8,14}$/.test(form.phone.trim())) next.phone = 'Format nomor tidak valid (contoh: 081234567890)';
      if (!/^\d{6}$/.test(form.pin)) next.pin = 'PIN harus 6 digit angka';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    if (!validate()) return;

    const name = form.name.trim();
    const body = pakaiWallet
        ? { name, role: form.role, walletAddress: form.walletAddress.trim() }
        : { name, role: form.role, phone: form.phone.trim(), pin: form.pin };

    setSaving(true);
    try {
      await api.post('/users', body);
      onSaved(
        pakaiWallet
          ? `Akun ${name} dibuat. ${peran.label} ini sekarang bisa masuk dengan wallet ${singkatWallet(body.walletAddress)}.`
          : `Akun ${name} dibuat. ${peran.label} ini sekarang bisa masuk dengan nomor ${body.phone} dan PIN yang Anda buat. Sampaikan PIN-nya secara pribadi.`
      );
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
      else setGeneralError(err.friendlyMessage || 'Gagal membuat akun.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      {generalError && (
        <Banner nada="galat">{generalError}</Banner>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-jp-hijau-tua mb-1">
          1. Peran akun <span className="text-jp-merah-tanah">*</span>
        </legend>
        {URUTAN_PERAN.map((r) => {
          const p = PERAN[r];
          const dipilih = form.role === r;
          return (
            <label
              key={r}
              className={`grid grid-cols-[auto_1fr] items-start gap-x-3 rounded-md border p-3 cursor-pointer transition-colors ${
                dipilih ? 'border-jp-hijau-tua bg-jp-putih ring-1 ring-jp-hijau-tua' : 'border-jp-hijau-garis hover:border-jp-hijau-tua'
              }`}
            >
              <input type="radio" name="peran" value={r} checked={dipilih} onChange={ubah('role')} className="row-span-3 mt-1 accent-jp-hijau-tua" />
              <span className="col-start-2 text-sm font-bold text-jp-hijau-tua">{p.label}</span>
              <span className="col-start-2 text-xs text-jp-hijau-sekunder">{p.tugas}</span>
              <span className="col-start-2 mt-1 text-xs text-jp-hijau-tua">{p.caraMasuk}</span>
            </label>
          );
        })}
      </fieldset>

      <div className="flex flex-col gap-4">
        <p className="text-sm font-medium text-jp-hijau-tua">2. Data akun</p>
        <Field label="Nama" bantuan="Nama orang atau nama usaha, mis. CV Beras Makmur." error={errors.name} required>
          {(props) => <input {...props} type="text" autoComplete="off" value={form.name} onChange={ubah('name')} className={inputClass(errors.name)} />}
        </Field>

        {form.role === 'mill_operator' && (
          <fieldset>
            <legend className="text-sm font-medium text-jp-hijau-tua">Cara masuk Admin Pabrik</legend>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-md bg-jp-hijau-muda p-1">
              {[
                ['wallet', 'Wallet'],
                ['phone_pin', 'Nomor HP + PIN'],
              ].map(([nilai, label]) => (
                <label
                  key={nilai}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-center rounded px-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-jp-hijau-tua ${
                    form.caraPabrik === nilai ? 'bg-jp-putih font-bold text-jp-hijau-tua' : 'text-jp-hijau-sekunder'
                  }`}
                >
                  <input type="radio" name="caraPabrik" value={nilai} checked={form.caraPabrik === nilai} onChange={ubah('caraPabrik')} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {pakaiWallet ? (
          <Field
            label="Alamat wallet"
            bantuan="Minta Admin Pabrik menyalin alamat wallet dari MetaMask (diawali 0x, 42 karakter)."
            error={errors.walletAddress}
            required
          >
            {(props) => (
              <input {...props} type="text" autoComplete="off" spellCheck="false" value={form.walletAddress} onChange={ubah('walletAddress')} placeholder="0x..." className={`${inputClass(errors.walletAddress)} font-mono text-sm`} />
            )}
          </Field>
        ) : (
          <>
            <Field label="Nomor HP" bantuan="Dipakai untuk masuk. Contoh: 081234567890." error={errors.phone} required>
              {(props) => <input {...props} type="tel" inputMode="tel" autoComplete="off" value={form.phone} onChange={ubah('phone')} placeholder="08xxxxxxxxxx" className={inputClass(errors.phone)} />}
            </Field>
            <Field label="PIN (6 digit)" bantuan="Sampaikan PIN ini ke pemilik akun secara pribadi." error={errors.pin} required>
              {(props) => (
                <input {...props} type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={form.pin} onChange={ubah('pin')} className={inputClass(errors.pin)} />
              )}
            </Field>
          </>
        )}
      </div>

      <Tombol type="submit" penuh disabled={saving}>
        {saving ? 'Menyimpan...' : `Buat akun ${peran.label}`}
      </Tombol>
    </form>
  );
}

// Tinjau pendaftaran mandiri Admin Pabrik (PATCH /users/:id/review).
// Menunggu: setujui atau tolak dengan alasan. Ditolak: hanya dibaca;
// pendaftar boleh mendaftar ulang dengan data yang diperbaiki.
function TinjauPendaftaran({ user, onSaved }) {
  const [mode, setMode] = useState('lihat'); // lihat | tolak
  const [alasan, setAlasan] = useState('');
  const [galatAlasan, setGalatAlasan] = useState('');
  const [galat, setGalat] = useState('');
  const [mengirim, setMengirim] = useState(null); // null | 'approve' | 'reject'
  const kontak = kontakMasuk(user);
  const menunggu = user.status === 'pending';

  const kirim = async (decision) => {
    if (decision === 'reject' && alasan.trim().length < 3) {
      setGalatAlasan('Tulis alasan penolakan, minimal 3 karakter.');
      return;
    }
    setGalat('');
    setMengirim(decision);
    try {
      await api.patch(`/users/${user.id}/review`, decision === 'approve' ? { decision } : { decision, note: alasan.trim() });
      onSaved(
        decision === 'approve'
          ? `Pendaftaran ${user.name} disetujui. Akun ini sekarang bisa masuk di halaman /login.`
          : `Pendaftaran ${user.name} ditolak.`
      );
    } catch (err) {
      setGalat(err.friendlyMessage || 'Gagal menyimpan keputusan.');
    } finally {
      setMengirim(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <p className={`self-start text-sm font-bold px-2 py-1 rounded ${STATUS_AKUN[user.status].kelas}`}>{STATUS_AKUN[user.status].label}</p>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-y border-jp-hijau-garis py-4 text-sm">
        <dt className="text-jp-hijau-sekunder">Nama</dt>
        <dd className="font-medium text-jp-hijau-tua">{user.name}</dd>
        <dt className="text-jp-hijau-sekunder">Penggilingan</dt>
        <dd className="font-medium text-jp-hijau-tua">{user.millName ?? '-'}</dd>
        <dt className="text-jp-hijau-sekunder">Kab/kota</dt>
        <dd className="font-medium text-jp-hijau-tua">{user.regency ?? '-'}</dd>
        <dt className="text-jp-hijau-sekunder">Cara masuk</dt>
        <dd className="font-medium text-jp-hijau-tua break-all">{kontak.teks}</dd>
        <dt className="text-jp-hijau-sekunder">Mendaftar</dt>
        <dd className="text-jp-hijau-tua">{formatDateTime(user.createdAt)}</dd>
      </dl>

      {!menunggu && (
        <div className="p-3 rounded-md bg-jp-merah-muda text-sm text-jp-merah-tanah">
          <p className="font-medium">Ditolak {user.reviewedAt ? formatDateTime(user.reviewedAt) : ''}</p>
          {user.reviewNote && <p className="mt-1">Alasan: {user.reviewNote}</p>}
          <p className="mt-1 text-jp-hijau-tua">Pendaftar bisa mendaftar ulang dengan data yang diperbaiki.</p>
        </div>
      )}

      {menunggu && (
        <>
          <p className="text-sm text-jp-hijau-sekunder">
            Pastikan pendaftar benar pengelola penggilingan ini sebelum menyetujui. Setelah disetujui, akun bisa masuk dan mendaftarkan batch.
          </p>

          {galat && (
            <Banner nada="galat">{galat}</Banner>
          )}

          {mode === 'lihat' ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Tombol
                disabled={mengirim !== null}
                onClick={() => kirim('approve')}
                varian="utama" className="flex-1"
              >
                {mengirim === 'approve' ? 'Menyimpan...' : 'Setujui pendaftaran'}
              </Tombol>
              <Tombol
                disabled={mengirim !== null}
                onClick={() => setMode('tolak')}
                varian="bahaya-garis" className="flex-1"
              >
                Tolak
              </Tombol>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <Field label="Alasan penolakan" bantuan="Disimpan sebagai catatan peninjauan." error={galatAlasan} required>
                {(props) => (
                  <textarea
                    {...props}
                    rows={3}
                    maxLength={500}
                    value={alasan}
                    onChange={(e) => {
                      setAlasan(e.target.value);
                      setGalatAlasan('');
                    }}
                    className={`${inputClass(galatAlasan)} py-2`}
                  />
                )}
              </Field>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Tombol
                  disabled={mengirim !== null}
                  onClick={() => kirim('reject')}
                  varian="bahaya" className="flex-1"
                >
                  {mengirim === 'reject' ? 'Menyimpan...' : 'Tolak pendaftaran'}
                </Tombol>
                <Tombol
                  disabled={mengirim !== null}
                  onClick={() => {
                    setMode('lihat');
                    setGalatAlasan('');
                  }}
                  varian="kedua" className="flex-1"
                >
                  Batal
                </Tombol>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function DetailPengguna({ user, isSelf, onSaved }) {
  const [editForm, setEditForm] = useState({ name: user.name ?? '', walletAddress: '', pin: '' });
  // Akun bernomor HP bisa diatur ulang PIN-nya (semua peran). Wallet hanya
  // untuk Admin Pabrik dan selalu opsional.
  const pakaiPin = Boolean(user.phone);
  const bisaWallet = user.role === 'mill_operator';
  const [isActive, setIsActive] = useState(user.isActive !== false);
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [saving, setSaving] = useState(false);
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);
  const [logins, setLogins] = useState(null);
  const [loginsError, setLoginsError] = useState('');
  const kontak = kontakMasuk(user);

  useEffect(() => {
    api
      .get(`/users/${user.id}/logins`, { params: { page: 1, limit: 10 } })
      .then((response) => setLogins(response.data?.data?.items ?? []))
      .catch((err) => setLoginsError(err.friendlyMessage || 'Gagal memuat log masuk.'));
  }, [user.id]);

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');

    const body = {};
    if (editForm.name.trim() && editForm.name.trim() !== user.name) body.name = editForm.name.trim();
    if (bisaWallet && editForm.walletAddress.trim()) {
      if (!/^0x[0-9a-fA-F]{40}$/.test(editForm.walletAddress.trim())) {
        setErrors({ walletAddress: 'Alamat wallet tidak valid' });
        return;
      }
      body.walletAddress = editForm.walletAddress.trim();
    }
    if (pakaiPin && editForm.pin) {
      if (!/^\d{6}$/.test(editForm.pin)) {
        setErrors({ pin: 'PIN harus 6 digit angka' });
        return;
      }
      body.pin = editForm.pin;
    }

    if (Object.keys(body).length === 0) {
      setGeneralError('Belum ada yang diubah.');
      return;
    }

    setSaving(true);
    try {
      await api.patch(`/users/${user.id}`, body);
      onSaved(`Perubahan akun ${body.name ?? user.name} disimpan.`);
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
      else setGeneralError(err.friendlyMessage || 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async () => {
    setTogglingActive(true);
    setGeneralError('');
    try {
      await api.patch(`/users/${user.id}`, { isActive: !isActive });
      setIsActive((prev) => !prev);
      onSaved(isActive ? `Akun ${user.name} dinonaktifkan. Pemiliknya tidak bisa masuk lagi.` : `Akun ${user.name} aktif kembali.`);
    } catch (err) {
      setGeneralError(err.friendlyMessage || 'Gagal mengubah status akun.');
    } finally {
      setTogglingActive(false);
      setKonfirmasi(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="font-bold text-jp-tinta">{labelPeran(user.role)}</p>
        <p className={`text-sm ${isActive ? 'text-jp-abu-teks' : 'font-medium text-jp-merah-tanah'}`}>
          {isActive ? 'Akun aktif' : 'Akun nonaktif'}, dibuat {formatDateTime(user.createdAt)}
        </p>
      </div>

      {generalError && (
        <Banner nada="galat">{generalError}</Banner>
      )}

      <section className="border-y border-jp-hijau-garis py-4">
        <h3 className="text-sm font-bold text-jp-tinta">Cara masuk</h3>
        <p className="mt-1 text-sm text-jp-tinta">{kontak.metode ? METODE_MASUK[kontak.metode] : 'Belum ada cara masuk'}</p>
        <p className="mt-1 break-all font-mono text-xs text-jp-abu-teks">{user.walletAddress || user.phone || '-'}</p>
      </section>

      <form onSubmit={handleEditSubmit} className="flex flex-col gap-4" noValidate>
        <h3 className="text-sm font-bold text-jp-hijau-tua">Ubah data</h3>
        <Field label="Nama" error={errors.name}>
          {(props) => <input {...props} type="text" value={editForm.name} onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))} className={inputClass(errors.name)} />}
        </Field>

        {pakaiPin && (
          <Field label="Atur ulang PIN" bantuan="Kosongkan bila tidak diganti. Isi 6 digit bila pemilik akun lupa PIN-nya." error={errors.pin}>
            {(props) => (
              <input
                {...props}
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={editForm.pin}
                onChange={(e) => setEditForm((p) => ({ ...p, pin: e.target.value }))}
                className={inputClass(errors.pin)}
              />
            )}
          </Field>
        )}

        {bisaWallet && (
          <Field
            label={user.walletAddress ? 'Ganti alamat wallet (opsional)' : 'Tambah alamat wallet (opsional)'}
            bantuan={
              user.walletAddress
                ? 'Boleh dikosongkan. Isi hanya bila Admin Pabrik memakai wallet baru.'
                : 'Boleh dikosongkan. Isi hanya bila Admin Pabrik ingin juga masuk dengan wallet.'
            }
            error={errors.walletAddress}
          >
            {(props) => (
              <input
                {...props}
                type="text"
                spellCheck="false"
                value={editForm.walletAddress}
                onChange={(e) => setEditForm((p) => ({ ...p, walletAddress: e.target.value }))}
                placeholder={singkatWallet(user.walletAddress) || '0x...'}
                className={`${inputClass(errors.walletAddress)} font-mono text-sm`}
              />
            )}
          </Field>
        )}

        <Tombol type="submit" penuh disabled={saving}>
          {saving ? 'Menyimpan...' : 'Simpan perubahan'}
        </Tombol>
      </form>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-bold text-jp-hijau-tua">Status akun</h3>
        {isSelf ? (
          <p className="text-sm text-jp-hijau-sekunder">Ini akun Anda sendiri, jadi tidak bisa dinonaktifkan dari sini.</p>
        ) : konfirmasi ? (
          <div className={`rounded-md p-4 ${isActive ? 'bg-jp-merah-muda' : 'bg-jp-hijau-muda'}`} role="alertdialog" aria-label="Konfirmasi status akun">
            <p className="text-sm font-bold text-jp-hijau-tua">{isActive ? `Nonaktifkan akun ${user.name}?` : `Aktifkan kembali akun ${user.name}?`}</p>
            <p className="mt-1 text-sm text-jp-hijau-tua">
              {isActive
                ? 'Pemilik akun tidak bisa masuk sampai akunnya diaktifkan lagi. Data batch dan riwayatnya tetap tersimpan.'
                : 'Pemilik akun bisa masuk lagi dengan cara masuk yang sama.'}
            </p>
            <div className="mt-3 flex gap-2">
              <Tombol varian="kedua" onClick={() => setKonfirmasi(false)} className="flex-1">
                Batal
              </Tombol>
              <Tombol varian={isActive ? 'bahaya' : 'utama'} onClick={toggleActive} disabled={togglingActive} className="flex-1">
                {togglingActive ? 'Memproses...' : isActive ? 'Ya, nonaktifkan' : 'Ya, aktifkan'}
              </Tombol>
            </div>
          </div>
        ) : (
          <Tombol varian={isActive ? 'bahaya-garis' : 'kedua'} penuh onClick={() => setKonfirmasi(true)}>
            {isActive ? (
              <>
                <Ban className="w-4 h-4" aria-hidden="true" /> Nonaktifkan akun
              </>
            ) : (
              <>
                <RotateCcw className="w-4 h-4" aria-hidden="true" /> Aktifkan kembali
              </>
            )}
          </Tombol>
        )}
      </section>

      <section>
        <h3 className="text-sm font-bold text-jp-hijau-tua mb-2">Riwayat masuk (10 terakhir)</h3>
        {loginsError && <p className="text-sm text-jp-merah-tanah">{loginsError}</p>}
        {logins === null && !loginsError && <p className="text-sm text-jp-hijau-sekunder">Memuat...</p>}
        {logins && logins.length === 0 && <p className="text-sm text-jp-hijau-sekunder">Belum pernah mencoba masuk.</p>}
        {logins && logins.length > 0 && (
          <ul className="divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">
            {logins.map((l) => (
              <li key={`${l.createdAt}-${l.method}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="block text-jp-hijau-tua" title={formatDateTime(l.createdAt)}>
                    {relatif(l.createdAt)}
                  </span>
                  <span className="block text-xs text-jp-hijau-sekunder">
                    {formatDateTime(l.createdAt)} · {METODE_MASUK[l.method] ?? l.method}
                  </span>
                </span>
                <span
                  className={`shrink-0 text-sm font-medium ${l.success ? 'text-jp-hijau-tua' : 'text-jp-merah-tanah'}`}
                >
                  {l.success ? 'Berhasil' : 'Gagal'}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-jp-hijau-sekunder">Beberapa percobaan gagal berturut-turut bisa berarti PIN terlupa, atau ada orang lain yang mencoba masuk.</p>
      </section>
    </div>
  );
}

// Label, kotak isian, teks bantuan, dan galat yang terhubung lewat id/aria.
function Field({ label, bantuan, error, required, children }) {
  const id = useId();
  const idBantuan = `${id}-bantuan`;
  const idGalat = `${id}-galat`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-jp-hijau-tua">
        {label} {required && <span className="text-jp-merah-tanah">*</span>}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': [bantuan ? idBantuan : null, error ? idGalat : null].filter(Boolean).join(' ') || undefined,
      })}
      {bantuan && (
        <p id={idBantuan} className="text-xs text-jp-hijau-sekunder">
          {bantuan}
        </p>
      )}
      {error && (
        <p id={idGalat} className="text-jp-merah-tanah text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

// Kelas isian bersama layar internal (components/ui/kelas.js).
const inputClass = kelasInput;
