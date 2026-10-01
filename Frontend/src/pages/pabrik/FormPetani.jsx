import { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, Ban, RotateCcw } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import ErrorState from '../../components/ErrorState';
import api, { getFieldErrors } from '../../services/api';
import { formatDateTime } from '../../utils/format';

const EMPTY_FORM = {
  farmerName: '',
  contact: '',
  consentRecorded: false,
  regionCode: '',
  villageName: '',
  locationLat: '',
  locationLng: '',
};

// L11. Form petani -- `/pabrik/petani/baru` dan `/pabrik/petani/:farmerId`
// (user-flow.md bagian 3.1.C dan bagian 5). Teks pernyataan persetujuan
// masih placeholder -- cakupannya belum dikonfirmasi Hans (T4).
export default function FormPetani() {
  const { farmerId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEdit = Boolean(farmerId);

  const [form, setForm] = useState(EMPTY_FORM);
  const [consentTimestamp, setConsentTimestamp] = useState(null);
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);

  const loadFarmer = () => {
    setLoading(true);
    setLoadError(null);
    api
      .get(`/farmers/${farmerId}`)
      .then((response) => {
        const f = response.data?.data;
        if (!f) return;
        setForm({
          farmerName: f.farmerName ?? '',
          contact: f.contact ?? '',
          consentRecorded: Boolean(f.consentRecorded),
          regionCode: f.regionCode ?? '',
          villageName: f.villageName ?? '',
          locationLat: f.fieldLocation?.lat ?? '',
          locationLng: f.fieldLocation?.lng ?? '',
        });
        setConsentTimestamp(f.consentTimestamp ?? null);
        setIsActive(f.isActive !== false);
      })
      .catch((err) => {
        setLoadError(err.friendlyMessage || 'Gagal memuat data petani.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!isEdit) return undefined;
    // Dipanggil lewat setTimeout (bukan langsung di badan effect) supaya
    // tidak melanggar react-hooks/set-state-in-effect -- loadFarmer men-set
    // state secara sinkron di awal fungsinya.
    const timer = setTimeout(loadFarmer, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farmerId]);

  const handleChange = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setGeneralError('');
  };

  const validate = () => {
    const next = {};
    if (!form.farmerName.trim()) {
      next.farmerName = 'Nama petani tidak boleh kosong';
    } else if (form.farmerName.length > 255) {
      next.farmerName = 'Maksimal 255 karakter';
    }
    if (form.contact && !/^0\d{8,14}$/.test(form.contact)) {
      next.contact = 'Format nomor tidak valid (contoh: 081234567890)';
    }
    if (form.regionCode && form.regionCode.length > 20) {
      next.regionCode = 'Maksimal 20 karakter';
    }
    if (form.villageName && form.villageName.length > 100) {
      next.villageName = 'Maksimal 100 karakter';
    }
    const hasLat = form.locationLat !== '';
    const hasLng = form.locationLng !== '';
    if (hasLat !== hasLng) {
      const msg = 'Isi lintang dan bujur sekaligus, atau kosongkan keduanya';
      next.locationLat = msg;
      next.locationLng = msg;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    if (!validate()) return;

    const body = {
      farmerName: form.farmerName.trim(),
      contact: form.contact.trim() || undefined,
      consentRecorded: form.consentRecorded,
      regionCode: form.regionCode.trim() || undefined,
      villageName: form.villageName.trim() || undefined,
      locationLat: form.locationLat !== '' ? Number(form.locationLat) : undefined,
      locationLng: form.locationLng !== '' ? Number(form.locationLng) : undefined,
    };

    setSaving(true);
    try {
      let savedFarmerId = farmerId;
      if (isEdit) {
        await api.patch(`/farmers/${farmerId}`, body);
      } else {
        const response = await api.post('/farmers', body);
        savedFarmerId = response.data?.data?.farmerId;
      }

      const returnTo = location.state?.returnTo;
      if (returnTo) {
        navigate(returnTo, { state: { selectedFarmerId: savedFarmerId } });
      } else {
        navigate(`/pabrik/petani/${savedFarmerId}`);
      }
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
      } else {
        setGeneralError(err.friendlyMessage || 'Gagal menyimpan data petani.');
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async () => {
    setTogglingActive(true);
    setGeneralError('');
    try {
      await api.patch(`/farmers/${farmerId}`, { isActive: !isActive });
      setIsActive((prev) => !prev);
    } catch (err) {
      setGeneralError(err.friendlyMessage || 'Gagal mengubah status petani.');
    } finally {
      setTogglingActive(false);
    }
  };

  if (loading) {
    return (
      <PabrikLayout title={isEdit ? 'Ubah Petani' : 'Tambah Petani'}>
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      </PabrikLayout>
    );
  }

  if (loadError) {
    return (
      <PabrikLayout title={isEdit ? 'Ubah Petani' : 'Tambah Petani'}>
        <ErrorState message={loadError} onRetry={loadFarmer} />
      </PabrikLayout>
    );
  }

  return (
    <PabrikLayout title={isEdit ? 'Ubah Petani' : 'Tambah Petani'}>
      <Link
        to="/pabrik/petani"
        className="inline-flex items-center gap-1.5 text-sm text-jp-hijau-tua underline mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Kembali ke daftar petani
      </Link>

      {isEdit && !isActive && (
        <div className="mb-4 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          Petani ini nonaktif. Data tetap bisa dilihat dan diubah.
        </div>
      )}

      {generalError && (
        <div className="mb-4 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          {generalError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {isEdit && (
          <p className="text-xs text-jp-hijau-sekunder -mt-1">{farmerId}</p>
        )}

        <Field label="Nama petani" error={errors.farmerName} required>
          <input
            type="text"
            maxLength={255}
            value={form.farmerName}
            onChange={handleChange('farmerName')}
            placeholder="Nama lengkap"
            className={inputClass(errors.farmerName)}
          />
        </Field>

        <Field label="Nomor kontak (opsional)" error={errors.contact}>
          <input
            type="tel"
            value={form.contact}
            onChange={handleChange('contact')}
            placeholder="08xxxxxxxxxx"
            className={inputClass(errors.contact)}
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Nama desa (opsional)" error={errors.villageName}>
            <input
              type="text"
              maxLength={100}
              value={form.villageName}
              onChange={handleChange('villageName')}
              className={inputClass(errors.villageName)}
            />
          </Field>
          <Field label="Kode wilayah (opsional)" error={errors.regionCode}>
            <input
              type="text"
              maxLength={20}
              value={form.regionCode}
              onChange={handleChange('regionCode')}
              className={inputClass(errors.regionCode)}
            />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Lintang sawah (opsional)" error={errors.locationLat}>
            <input
              type="number"
              step="any"
              value={form.locationLat}
              onChange={handleChange('locationLat')}
              placeholder="-7.123"
              className={inputClass(errors.locationLat)}
            />
          </Field>
          <Field label="Bujur sawah (opsional)" error={errors.locationLng}>
            <input
              type="number"
              step="any"
              value={form.locationLng}
              onChange={handleChange('locationLng')}
              placeholder="112.456"
              className={inputClass(errors.locationLng)}
            />
          </Field>
        </div>
        <p className="text-xs text-jp-hijau-sekunder -mt-3">
          Dipakai sebagai lokasi sawah bawaan saat mendaftarkan batch, kalau diisi.
        </p>

        <div className="rounded-lg border border-jp-hijau-garis p-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={form.consentRecorded}
              onChange={handleChange('consentRecorded')}
              className="w-5 h-5 mt-0.5 accent-jp-hijau-tua shrink-0"
            />
            <span className="text-sm text-jp-hijau-tua">
              Petani menyetujui data hasil panen dan identitasnya digunakan dalam
              sistem penelusuran JejakPangan, termasuk untuk ditampilkan kepada
              konsumen sesuai pengaturan yang berlaku.
              <span className="block text-xs text-jp-hijau-sekunder mt-1">
                Teks pernyataan ini sementara (placeholder) -- cakupan resminya
                masih menunggu konfirmasi Hans (T4, docs/fe/user-flow.md).
              </span>
            </span>
          </label>
          {consentTimestamp && (
            <p className="text-xs text-jp-hijau-sekunder mt-2 ml-8">
              Disetujui sejak {formatDateTime(consentTimestamp)}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[44px] bg-jp-hijau-tua text-jp-krem font-medium rounded-lg hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>

        {isEdit && (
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
                <Ban className="w-4 h-4" /> Nonaktifkan petani
              </>
            ) : (
              <>
                <RotateCcw className="w-4 h-4" /> Aktifkan kembali
              </>
            )}
          </button>
        )}
      </form>
    </PabrikLayout>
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
