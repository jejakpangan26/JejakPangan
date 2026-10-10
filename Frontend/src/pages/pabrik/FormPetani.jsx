import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, Ban, RotateCcw } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import ErrorState from '../../components/ErrorState';
import api, { getFieldErrors } from '../../services/api';
import { formatDateTime } from '../../utils/format';

// Leaflet cukup besar; dimuat hanya saat form petani dibuka.
const PemilihTitik = lazy(() => import('../../components/pabrik/PemilihTitik'));

const EMPTY_FORM = {
  farmerName: '',
  contact: '',
  consentRecorded: false,
  regionCode: '',
};

// Pencarian nama desa dari titik: tunggu titik "diam" sebentar, batalkan
// permintaan yang sudah basi, dan beri batas waktu. Backend sendiri
// mengantre ke Nominatim maksimal 1 permintaan per detik untuk semua
// pengguna (Backend/src/services/wilayah.js:26-43), jadi FE tidak perlu
// dan tidak boleh memanggil tiap geseran.
const JEDA_CARI_MS = 600;
const BATAS_LAMBAT_MS = 4000;
const BATAS_TUNGGU_MS = 10000;
const MAKS_DESA = 100;

// L11. Form petani -- `/pabrik/petani/baru` dan `/pabrik/petani/:farmerId`
// (user-flow.md bagian 3.1.C dan bagian 5). Teks pernyataan persetujuan
// masih placeholder -- cakupannya belum dikonfirmasi Hans (T4).
export default function FormPetani() {
  const { farmerId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isEdit = Boolean(farmerId);

  const [form, setForm] = useState(EMPTY_FORM);
  const [titik, setTitik] = useState(null);
  // asal: 'auto' (dari peta), 'manual' (diketik atau data tersimpan), null (kosong)
  const [desa, setDesa] = useState({ nilai: '', asal: null });
  const [wilayah, setWilayah] = useState({ status: 'idle', data: null, lambat: false });
  const [consentTimestamp, setConsentTimestamp] = useState(null);
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingActive, setTogglingActive] = useState(false);

  const cari = useRef({ timer: null, lambat: null, abort: null, id: 0, cache: new Map() });

  useEffect(() => {
    const c = cari.current;
    return () => {
      clearTimeout(c.timer);
      clearTimeout(c.lambat);
      c.abort?.abort();
    };
  }, []);

  const terapkanPetani = (f) => {
    setForm({
      farmerName: f.farmerName ?? '',
      contact: f.contact ?? '',
      consentRecorded: Boolean(f.consentRecorded),
      regionCode: f.regionCode ?? '',
    });
    setTitik(f.fieldLocation ? { lat: f.fieldLocation.lat, lng: f.fieldLocation.lng } : null);
    setDesa({ nilai: f.villageName ?? '', asal: f.villageName ? 'manual' : null });
    setWilayah({ status: 'idle', data: null, lambat: false });
    setConsentTimestamp(f.consentTimestamp ?? null);
    setIsActive(f.isActive !== false);
  };

  const loadFarmer = () => {
    setLoading(true);
    setLoadError(null);
    api
      .get(`/farmers/${farmerId}`)
      .then((response) => {
        const f = response.data?.data;
        if (f) terapkanPetani(f);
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
    setNotice('');
  };

  const handleDesaChange = (e) => {
    const nilai = e.target.value;
    setDesa({ nilai, asal: nilai.trim() ? 'manual' : null });
    setErrors((prev) => ({ ...prev, villageName: '' }));
    setNotice('');
  };

  const batalkanCari = () => {
    const c = cari.current;
    clearTimeout(c.timer);
    clearTimeout(c.lambat);
    c.abort?.abort();
    c.id += 1;
  };

  const terapkanWilayah = (data) => {
    const desaBaru = (data?.kelDesa ?? '').trim().slice(0, MAKS_DESA);
    if (!desaBaru) {
      setWilayah({ status: 'kosong', data, lambat: false });
      return;
    }
    setWilayah({ status: 'ada', data, lambat: false });
    // Nama yang diketik atau tersimpan tidak ditimpa diam-diam; ditawarkan
    // lewat tombol "Pakai".
    setDesa((prev) => (prev.asal === 'manual' ? prev : { nilai: desaBaru, asal: 'auto' }));
  };

  const jalankanCari = (pt) => {
    batalkanCari();
    const c = cari.current;
    const id = c.id;
    setWilayah({ status: 'memuat', data: null, lambat: false });

    c.timer = setTimeout(async () => {
      c.lambat = setTimeout(() => {
        if (c.id === id) setWilayah((p) => (p.status === 'memuat' ? { ...p, lambat: true } : p));
      }, BATAS_LAMBAT_MS);

      const kunci = `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`;
      let data = c.cache.get(kunci);
      try {
        if (!data) {
          const ctrl = new AbortController();
          c.abort = ctrl;
          const res = await api.get('/geo/wilayah', {
            params: { lat: pt.lat, lng: pt.lng },
            signal: ctrl.signal,
            timeout: BATAS_TUNGGU_MS,
          });
          data = res.data?.data ?? null;
          // Hasil tanpa nama desa bisa berarti kegagalan sementara di
          // Backend (Backend juga tidak menyimpannya), jadi tidak disimpan.
          if (c.id === id && data?.kelDesa) c.cache.set(kunci, data);
        }
      } catch {
        if (c.id === id) {
          clearTimeout(c.lambat);
          setWilayah({ status: 'gagal', data: null, lambat: false });
        }
        return;
      }
      if (c.id !== id) return;
      clearTimeout(c.lambat);
      terapkanWilayah(data);
    }, JEDA_CARI_MS);
  };

  const handleTitik = (pt) => {
    setTitik(pt);
    setNotice('');
    // Nama dari titik sebelumnya tidak lagi berlaku untuk titik baru.
    setDesa((prev) => (prev.asal === 'auto' ? { nilai: '', asal: null } : prev));
    jalankanCari(pt);
  };

  const hapusTitik = () => {
    batalkanCari();
    setTitik(null);
    setWilayah({ status: 'idle', data: null, lambat: false });
    setDesa((prev) => (prev.asal === 'auto' ? { nilai: '', asal: null } : prev));
    setNotice('');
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
    if (desa.nilai.length > MAKS_DESA) {
      next.villageName = `Maksimal ${MAKS_DESA} karakter`;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    setNotice('');
    if (!validate()) return;

    // Kolom yang dikosongkan dikirim `null`, bukan `undefined`: key
    // `undefined` hilang saat JSON diserialisasi sehingga PATCH tidak
    // mengubahnya, dan string kosong ditolak (kontak) atau tersimpan
    // sebagai '' (desa, kode wilayah). Lokasi harus berbentuk
    // `fieldLocation:{lat,lng}` (Backend/src/routes/farmers.js:15-28);
    // `null` menghapusnya.
    const body = {
      farmerName: form.farmerName.trim(),
      contact: form.contact.trim() || null,
      consentRecorded: form.consentRecorded,
      regionCode: form.regionCode.trim() || null,
      villageName: desa.nilai.trim() || null,
      fieldLocation: titik ? { lat: titik.lat, lng: titik.lng } : null,
    };

    setSaving(true);
    try {
      const returnTo = location.state?.returnTo;
      if (isEdit) {
        const response = await api.patch(`/farmers/${farmerId}`, body);
        if (returnTo) {
          navigate(returnTo, { state: { selectedFarmerId: farmerId } });
        } else {
          // Rute tidak berubah, jadi halaman tidak dimuat ulang sendiri:
          // tampilkan apa yang benar-benar tersimpan di server.
          if (response.data?.data) terapkanPetani(response.data.data);
          setNotice('Perubahan tersimpan.');
        }
      } else {
        const response = await api.post('/farmers', body);
        const savedFarmerId = response.data?.data?.farmerId;
        if (returnTo) {
          navigate(returnTo, { state: { selectedFarmerId: savedFarmerId } });
        } else {
          navigate(`/pabrik/petani/${savedFarmerId}`);
        }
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

  const saranDesa =
    wilayah.status === 'ada' && desa.asal === 'manual'
      ? (wilayah.data?.kelDesa ?? '').trim().slice(0, MAKS_DESA)
      : '';
  const tampilkanSaran = saranDesa && saranDesa !== desa.nilai.trim();
  const konteksWilayah = [wilayah.data?.kecamatan, wilayah.data?.kabKota].filter(Boolean).join(', ');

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

      {notice && (
        <div
          role="status"
          className="mb-4 p-3 bg-jp-hijau-muda border border-jp-hijau-garis rounded-lg text-jp-hijau-tua text-sm"
        >
          {notice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {isEdit && <p className="text-xs text-jp-hijau-sekunder -mt-1">{farmerId}</p>}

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

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-jp-hijau-tua">Lokasi sawah (opsional)</h2>
            {titik && (
              <button
                type="button"
                onClick={hapusTitik}
                className="min-h-[44px] px-3 text-sm text-jp-merah-tanah underline"
              >
                Hapus titik
              </button>
            )}
          </div>
          <Suspense
            fallback={
              <div className="h-64 sm:h-72 w-full rounded-lg border border-jp-hijau-garis bg-jp-hijau-muda flex items-center justify-center text-sm text-jp-hijau-sekunder">
                Memuat peta...
              </div>
            }
          >
            <PemilihTitik value={titik} onChange={handleTitik} />
          </Suspense>
          <p className="text-xs text-jp-hijau-sekunder">
            {titik
              ? `Titik ditunjuk di peta (${titik.lat}, ${titik.lng}). Bukan hasil ukur GPS di sawah. Ketuk peta atau seret penanda untuk menggesernya.`
              : 'Ketuk peta untuk menunjuk titik sawah bersama petani. Boleh dikosongkan. Dipakai sebagai lokasi bawaan saat mendaftarkan batch.'}
          </p>
          <StatusWilayah
            wilayah={wilayah}
            konteks={konteksWilayah}
            onUlang={() => titik && jalankanCari(titik)}
          />
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Nama desa (opsional)" error={errors.villageName}>
            <input
              type="text"
              maxLength={MAKS_DESA}
              value={desa.nilai}
              onChange={handleDesaChange}
              className={inputClass(errors.villageName)}
            />
            {desa.asal === 'auto' && (
              <p className="text-xs text-jp-hijau-sekunder">
                Terisi dari peta (perkiraan). Ubah bila tidak sesuai.
              </p>
            )}
            {tampilkanSaran && (
              <p className="text-xs text-jp-hijau-sekunder">
                Dari peta: {saranDesa}{' '}
                <button
                  type="button"
                  onClick={() => setDesa({ nilai: saranDesa, asal: 'auto' })}
                  className="min-h-[44px] px-2 text-jp-hijau-tua underline font-medium"
                >
                  Pakai
                </button>
              </p>
            )}
          </Field>
          <Field label="Kode wilayah (opsional)" error={errors.regionCode}>
            <input
              type="text"
              maxLength={20}
              value={form.regionCode}
              onChange={handleChange('regionCode')}
              className={inputClass(errors.regionCode)}
            />
            <p className="text-xs text-jp-hijau-sekunder">Diisi manual. Tidak terisi otomatis dari peta.</p>
          </Field>
        </div>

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

// Keadaan pencarian nama desa. Bukan galat: kolom nama desa tetap bisa
// diketik dan penyimpanan tidak terhalang.
function StatusWilayah({ wilayah, konteks, onUlang }) {
  const { status, lambat } = wilayah;
  if (status === 'idle') return null;

  const info = 'bg-jp-hijau-muda border-jp-hijau-garis';
  const perhatian = 'bg-jp-amber-muda border-jp-amber';
  let kelas = info;
  let isi;

  if (status === 'memuat') {
    kelas = lambat ? perhatian : info;
    isi = lambat
      ? 'Pencarian nama desa agak lama. Anda bisa langsung mengetik nama desa di bawah.'
      : 'Mencari nama desa dari titik...';
  } else if (status === 'ada') {
    isi = `Nama desa dari peta (perkiraan OpenStreetMap)${konteks ? `: ${konteks}` : ''}. Periksa dan ubah bila perlu.`;
  } else if (status === 'kosong') {
    kelas = perhatian;
    isi = 'Nama desa untuk titik ini tidak ditemukan di peta. Ketik sendiri nama desanya.';
  } else {
    kelas = perhatian;
    isi = 'Nama desa belum bisa dicari sekarang. Ketik sendiri nama desanya; lokasi tetap bisa disimpan.';
  }

  return (
    <div
      role="status"
      className={`flex items-center justify-between gap-3 p-3 rounded-lg border text-sm text-jp-hijau-tua ${kelas}`}
    >
      <span>{isi}</span>
      {status === 'gagal' && (
        <button
          type="button"
          onClick={onUlang}
          className="min-h-[44px] px-3 shrink-0 rounded-lg border border-jp-hijau-tua text-jp-hijau-tua font-medium"
        >
          Coba lagi
        </button>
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
