import { useCallback, useEffect, useState } from 'react';
import { Plus, X, Ban, RotateCcw, ChevronLeft, ChevronRight, Wallet, Phone } from 'lucide-react';
import api, { getFieldErrors } from '../../services/api';
import useAuthStore from '../../store/useAuthStore';
import { formatDateTime } from '../../utils/format';

const ROLE_LABEL = {
  admin: 'Admin Sistem',
  mill_operator: 'Admin Pabrik',
  distributor: 'Distributor',
};

const ROLE_OPTIONS = Object.entries(ROLE_LABEL);

// L15. Pengguna -- `/dashboard/pengguna` (user-flow.md bagian 3.4 dan 5).
// Field tambah akun berbeda per role (instruksi sesi poin 4): mill_operator
// butuh walletAddress, distributor/admin butuh phone+pin -- mengikuti
// keputusan.md bagian 3 (Admin Pabrik wallet-only), bukan opsi "salah
// satu" yang sebenarnya diizinkan backend (kontrak-api.md bagian 2.5).
export default function Pengguna() {
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const [panel, setPanel] = useState(null); // null | 'add' | { user }

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get('/users', { params: { page, limit: 20, role: roleFilter || undefined } })
      .then((response) => {
        const data = response.data?.data ?? {};
        setItems(data.items ?? []);
        setMeta(data.meta ?? null);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat daftar pengguna.'))
      .finally(() => setLoading(false));
  }, [page, roleFilter]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleSaved = () => {
    setPanel(null);
    load();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-hijau-tua">Pengguna</h1>
        <button
          type="button"
          onClick={() => setPanel('add')}
          className="min-h-[44px] px-4 flex items-center gap-1.5 rounded-lg bg-jp-hijau-tua text-jp-krem font-medium text-sm hover:opacity-90 active:scale-[0.98] transition-all shrink-0"
        >
          <Plus className="w-4 h-4" /> Tambah akun
        </button>
      </div>

      {panel && (
        <UserPanel
          mode={panel === 'add' ? 'add' : 'edit'}
          user={panel === 'add' ? null : panel.user}
          currentUserId={currentUserId}
          onClose={() => setPanel(null)}
          onSaved={handleSaved}
        />
      )}

      <div className="flex gap-2">
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm"
        >
          <option value="">Semua role</option>
          {ROLE_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && error && (
        <div className="p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          {error}
        </div>
      )}

      {!loading && !error && items && items.length === 0 && (
        <p className="text-center text-jp-hijau-sekunder py-10">Belum ada pengguna untuk filter ini.</p>
      )}

      {!loading && !error && items && items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => setPanel({ user: u })}
                className={`w-full text-left rounded-xl border border-jp-hijau-garis bg-jp-krem p-3.5 hover:bg-jp-hijau-muda transition-colors ${
                  !u.isActive ? 'opacity-60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-jp-hijau-tua truncate">{u.name}</p>
                    <p className="text-xs text-jp-hijau-sekunder flex items-center gap-1.5 flex-wrap">
                      <span className="inline-block px-1.5 py-0.5 rounded bg-jp-hijau-muda text-jp-hijau-tua">
                        {ROLE_LABEL[u.role] ?? u.role}
                      </span>
                      {u.phone && (
                        <span className="inline-flex items-center gap-0.5">
                          <Phone className="w-3 h-3" /> {u.phone}
                        </span>
                      )}
                      {u.walletAddress && (
                        <span className="inline-flex items-center gap-0.5">
                          <Wallet className="w-3 h-3" /> {shorten(u.walletAddress)}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    {!u.isActive && <p className="text-xs text-jp-merah-tanah">Nonaktif</p>}
                    <p className="text-xs text-jp-hijau-sekunder">
                      {u.lastLoginAt ? `Masuk ${formatDateTime(u.lastLoginAt)}` : 'Belum pernah masuk'}
                    </p>
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!loading && !error && meta && (meta.hasNext || meta.hasPrev) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={!meta.hasPrev}
            onClick={() => setPage((p) => p - 1)}
            className="min-h-[44px] px-4 flex items-center gap-1 rounded-lg border border-jp-hijau-garis text-jp-hijau-tua text-sm disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" /> Sebelumnya
          </button>
          <span className="text-sm text-jp-hijau-sekunder">
            Halaman {meta.page} dari {meta.totalPages}
          </span>
          <button
            type="button"
            disabled={!meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[44px] px-4 flex items-center gap-1 rounded-lg border border-jp-hijau-garis text-jp-hijau-tua text-sm disabled:opacity-40"
          >
            Berikutnya <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

const EMPTY_ADD_FORM = { name: '', role: 'mill_operator', walletAddress: '', phone: '', pin: '' };

function UserPanel({ mode, user, currentUserId, onClose, onSaved }) {
  const isAdd = mode === 'add';
  const isSelf = !isAdd && user?.id === currentUserId;

  const [addForm, setAddForm] = useState(EMPTY_ADD_FORM);
  const [editForm, setEditForm] = useState({ name: user?.name ?? '', walletAddress: '', pin: '' });
  const [isActive, setIsActive] = useState(user?.isActive !== false);
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);

  const [logins, setLogins] = useState(null);
  const [loginsError, setLoginsError] = useState('');

  useEffect(() => {
    if (isAdd || !user) return;
    api
      .get(`/users/${user.id}/logins`, { params: { page: 1, limit: 10 } })
      .then((response) => setLogins(response.data?.data?.items ?? []))
      .catch((err) => setLoginsError(err.friendlyMessage || 'Gagal memuat log masuk.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdd, user?.id]);

  const handleAddChange = (field) => (e) => {
    const value = e.target.value;
    setAddForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setGeneralError('');
  };

  const validateAdd = () => {
    const next = {};
    if (!addForm.name.trim()) next.name = 'Nama tidak boleh kosong';
    if (addForm.role === 'mill_operator') {
      if (!/^0x[0-9a-fA-F]{40}$/.test(addForm.walletAddress.trim())) {
        next.walletAddress = 'Alamat wallet tidak valid (contoh: 0x diikuti 40 karakter heksadesimal)';
      }
    } else {
      if (!/^0\d{8,14}$/.test(addForm.phone.trim())) {
        next.phone = 'Format nomor tidak valid (contoh: 081234567890)';
      }
      if (!/^\d{6}$/.test(addForm.pin)) {
        next.pin = 'PIN harus 6 digit angka';
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    if (!validateAdd()) return;

    const body =
      addForm.role === 'mill_operator'
        ? { name: addForm.name.trim(), role: addForm.role, walletAddress: addForm.walletAddress.trim() }
        : {
            name: addForm.name.trim(),
            role: addForm.role,
            phone: addForm.phone.trim(),
            pin: addForm.pin,
          };

    setSaving(true);
    try {
      await api.post('/users', body);
      setAddForm(EMPTY_ADD_FORM);
      onSaved();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
      } else {
        setGeneralError(err.friendlyMessage || 'Gagal membuat akun.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');

    const body = {};
    if (editForm.name.trim() && editForm.name.trim() !== user.name) body.name = editForm.name.trim();
    if (user.role === 'mill_operator' && editForm.walletAddress.trim()) {
      if (!/^0x[0-9a-fA-F]{40}$/.test(editForm.walletAddress.trim())) {
        setErrors({ walletAddress: 'Alamat wallet tidak valid' });
        return;
      }
      body.walletAddress = editForm.walletAddress.trim();
    }
    if (user.role !== 'mill_operator' && editForm.pin) {
      if (!/^\d{6}$/.test(editForm.pin)) {
        setErrors({ pin: 'PIN harus 6 digit angka' });
        return;
      }
      body.pin = editForm.pin;
    }

    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await api.patch(`/users/${user.id}`, body);
      onSaved();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
      } else {
        setGeneralError(err.friendlyMessage || 'Gagal menyimpan perubahan.');
      }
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
      onSaved();
    } catch (err) {
      setGeneralError(err.friendlyMessage || 'Gagal mengubah status akun.');
    } finally {
      setTogglingActive(false);
    }
  };

  return (
    <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-['Stack_Sans_Headline'] font-bold text-jp-hijau-tua">
          {isAdd ? 'Tambah akun' : `${user.name}`}
        </h2>
        <button type="button" onClick={onClose} aria-label="Tutup" className="text-jp-hijau-sekunder">
          <X className="w-5 h-5" />
        </button>
      </div>

      {generalError && (
        <div className="mb-3 p-2.5 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          {generalError}
        </div>
      )}

      {isAdd ? (
        <form onSubmit={handleAddSubmit} className="flex flex-col gap-3">
          <Field label="Nama" error={errors.name} required>
            <input
              type="text"
              value={addForm.name}
              onChange={handleAddChange('name')}
              className={inputClass(errors.name)}
            />
          </Field>

          <Field label="Role" required>
            <select
              value={addForm.role}
              onChange={handleAddChange('role')}
              className={inputClass()}
            >
              {ROLE_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>

          {addForm.role === 'mill_operator' ? (
            <Field label="Alamat wallet" error={errors.walletAddress} required>
              <input
                type="text"
                value={addForm.walletAddress}
                onChange={handleAddChange('walletAddress')}
                placeholder="0x..."
                className={inputClass(errors.walletAddress)}
              />
            </Field>
          ) : (
            <>
              <Field label="Nomor HP" error={errors.phone} required>
                <input
                  type="tel"
                  value={addForm.phone}
                  onChange={handleAddChange('phone')}
                  placeholder="08xxxxxxxxxx"
                  className={inputClass(errors.phone)}
                />
              </Field>
              <Field label="PIN (6 digit)" error={errors.pin} required>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={addForm.pin}
                  onChange={handleAddChange('pin')}
                  className={inputClass(errors.pin)}
                />
              </Field>
            </>
          )}

          <button
            type="submit"
            disabled={saving}
            className="mt-1 w-full min-h-[44px] rounded-lg bg-jp-hijau-tua text-jp-krem font-medium disabled:opacity-70"
          >
            {saving ? 'Menyimpan...' : 'Buat akun'}
          </button>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-xs text-jp-hijau-sekunder -mt-2">
            {ROLE_LABEL[user.role] ?? user.role} · {user.id}
          </p>

          {!isActive && (
            <div className="p-2.5 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
              Akun ini nonaktif.
            </div>
          )}

          <form onSubmit={handleEditSubmit} className="flex flex-col gap-3">
            <Field label="Nama" error={errors.name}>
              <input
                type="text"
                value={editForm.name}
                onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                className={inputClass(errors.name)}
              />
            </Field>

            {user.role === 'mill_operator' ? (
              <Field label="Ganti alamat wallet (opsional)" error={errors.walletAddress}>
                <input
                  type="text"
                  value={editForm.walletAddress}
                  onChange={(e) => setEditForm((p) => ({ ...p, walletAddress: e.target.value }))}
                  placeholder={shorten(user.walletAddress) || '0x...'}
                  className={inputClass(errors.walletAddress)}
                />
              </Field>
            ) : (
              <Field label="Atur ulang PIN (opsional, 6 digit)" error={errors.pin}>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={editForm.pin}
                  onChange={(e) => setEditForm((p) => ({ ...p, pin: e.target.value }))}
                  className={inputClass(errors.pin)}
                />
              </Field>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] rounded-lg bg-jp-hijau-tua text-jp-krem font-medium disabled:opacity-70"
            >
              {saving ? 'Menyimpan...' : 'Simpan perubahan'}
            </button>
          </form>

          {isSelf ? (
            <p className="text-xs text-jp-hijau-sekunder">Tidak bisa menonaktifkan akun sendiri.</p>
          ) : (
            <button
              type="button"
              onClick={toggleActive}
              disabled={togglingActive}
              className={`w-full min-h-[44px] rounded-lg font-medium border transition-all disabled:opacity-70 flex items-center justify-center gap-2 ${
                isActive
                  ? 'border-jp-merah-tanah text-jp-merah-tanah hover:bg-jp-merah-muda'
                  : 'border-jp-hijau-tua text-jp-hijau-tua hover:bg-jp-hijau-muda'
              }`}
            >
              {isActive ? (
                <>
                  <Ban className="w-4 h-4" /> Nonaktifkan akun
                </>
              ) : (
                <>
                  <RotateCcw className="w-4 h-4" /> Aktifkan kembali
                </>
              )}
            </button>
          )}

          <div>
            <p className="text-xs font-medium text-jp-hijau-sekunder uppercase tracking-wide mb-1.5">
              Log masuk terakhir
            </p>
            {loginsError && <p className="text-xs text-jp-merah-tanah">{loginsError}</p>}
            {logins === null && !loginsError && (
              <p className="text-xs text-jp-hijau-sekunder">Memuat...</p>
            )}
            {logins && logins.length === 0 && (
              <p className="text-xs text-jp-hijau-sekunder">Belum pernah mencoba masuk.</p>
            )}
            {logins && logins.length > 0 && (
              <ul className="flex flex-col gap-1">
                {logins.map((l, i) => (
                  <li key={i} className="text-xs text-jp-hijau-tua flex items-center justify-between gap-2">
                    <span>
                      {formatDateTime(l.createdAt)} · {l.method}
                    </span>
                    <span className={l.success ? 'text-jp-hijau-sekunder' : 'text-jp-merah-tanah'}>
                      {l.success ? 'Berhasil' : 'Gagal'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, error, required, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-medium text-jp-hijau-tua">
        {label} {required && <span className="text-jp-merah-tanah">*</span>}
      </label>
      {children}
      {error && <p className="text-jp-merah-tanah text-xs mt-0.5">{error}</p>}
    </div>
  );
}

function inputClass(error) {
  return `w-full min-h-[44px] px-4 rounded-lg border focus:outline-none transition-colors bg-jp-krem text-jp-hijau-tua ${
    error
      ? 'border-jp-merah-tanah focus:border-jp-merah-tanah focus:ring-1 focus:ring-jp-merah-tanah'
      : 'border-jp-hijau-garis focus:border-jp-amber focus:ring-1 focus:ring-jp-amber'
  }`;
}

function shorten(address) {
  if (!address || address.length < 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
