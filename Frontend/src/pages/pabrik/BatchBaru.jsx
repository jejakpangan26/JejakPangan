import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { UploadCloud, X } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import FarmerPicker from '../../components/pabrik/FarmerPicker';
import LokasiSawah from '../../components/LokasiSawah';
import api, { getFieldErrors } from '../../services/api';
import { todayWIB, daysAgoWIB } from '../../utils/format';

const RETURN_TO = '/pabrik/batch/baru';

// Varietas padi (kontrak-api.md bagian 3, `routes/batches.js:24`) -- cadangan
// kalau GET /reference gagal (R2 user-flow.md).
const VARIETY_FALLBACK = ['IR64', 'Ciherang', 'Pandan Wangi', 'Rojolele', 'Mentik Wangi', 'Lainnya'];

const EMPTY_FORM = {
  riceVariety: '',
  harvestDate: '',
  weightKg: '',
  packageSizeKg: '',
  locationLat: '',
  locationLng: '',
  notes: '',
  millName: '',
  partnerBatchNo: '',
};

// L08. Daftar batch baru -- `/pabrik/batch/baru` (user-flow.md bagian 3.1.D
// dan bagian 5). unitCount tidak ditampilkan -- Backend yang menentukan
// (T3, ditutup).
export default function BatchBaru() {
  const navigate = useNavigate();
  const location = useLocation();

  const [varieties, setVarieties] = useState(VARIETY_FALLBACK);
  const [farmer, setFarmer] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photos, setPhotos] = useState([]);
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitStatus, setSubmitStatus] = useState('');

  useEffect(() => {
    api
      .get('/reference')
      .then((response) => {
        const list = response.data?.data?.varieties;
        if (Array.isArray(list) && list.length > 0) setVarieties(list);
      })
      .catch(() => {
        // Cadangan hardcode sudah dipakai sebagai state awal.
      });
  }, []);

  // Kembali dari L11 (daftar petani baru) lewat FarmerPicker -> ambil detail
  // petani yang baru dibuat dan pilih otomatis.
  useEffect(() => {
    const selectedFarmerId = location.state?.selectedFarmerId;
    if (!selectedFarmerId) return;
    api
      .get(`/farmers/${selectedFarmerId}`)
      .then((response) => {
        if (response.data?.data) setFarmer(response.data.data);
      })
      .catch(() => {});
    // Bersihkan state supaya tidak terpakai ulang kalau layar ini dibuka lagi.
    navigate(location.pathname, { replace: true, state: {} });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state?.selectedFarmerId]);

  const farmerHasLocation = Boolean(farmer?.fieldLocation);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setGeneralError('');
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    const accepted = ['image/jpeg', 'image/png', 'image/webp'];
    const valid = files.filter((f) => accepted.includes(f.type) && f.size <= 5 * 1024 * 1024);

    if (valid.length + photos.length > 5) {
      setGeneralError('Maksimal 5 foto kemasan.');
      e.target.value = null;
      return;
    }
    const totalSize = [...photos, ...valid].reduce((sum, p) => sum + (p.file?.size ?? p.size ?? 0), 0);
    if (totalSize > 20 * 1024 * 1024) {
      setGeneralError('Total ukuran foto maksimal 20 MB.');
      e.target.value = null;
      return;
    }

    setPhotos((prev) => [...prev, ...valid.map((f) => ({ file: f, url: URL.createObjectURL(f) }))]);
    e.target.value = null;
  };

  const removePhoto = (index) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const validate = () => {
    const next = {};
    if (!farmer) next.farmerId = 'Pilih petani terdaftar';
    if (!form.riceVariety) next.riceVariety = 'Pilih varietas';

    if (!form.harvestDate) {
      next.harvestDate = 'Tanggal panen wajib diisi';
    } else if (form.harvestDate > todayWIB()) {
      next.harvestDate = 'Tidak boleh tanggal di masa depan';
    } else if (form.harvestDate < daysAgoWIB(30)) {
      next.harvestDate = 'Maksimal 30 hari yang lalu';
    }

    const weight = Number(form.weightKg);
    if (!form.weightKg || Number.isNaN(weight) || weight < 1 || weight > 5000) {
      next.weightKg = 'Isi antara 1 dan 5000 kg';
    }

    const pkg = Number(form.packageSizeKg);
    if (!form.packageSizeKg || Number.isNaN(pkg) || pkg <= 0 || pkg > 100) {
      next.packageSizeKg = 'Isi antara 0 (tidak termasuk) dan 100 kg';
    }

    if (!farmerHasLocation) {
      const hasLat = form.locationLat !== '';
      const hasLng = form.locationLng !== '';
      if (!hasLat || !hasLng) {
        next.locationLat = 'Wajib diisi -- petani belum punya lokasi sawah tersimpan';
        next.locationLng = 'Wajib diisi -- petani belum punya lokasi sawah tersimpan';
      }
    }

    if (form.notes.length > 500) next.notes = 'Maksimal 500 karakter';
    if (form.millName.length > 255) next.millName = 'Maksimal 255 karakter';
    if (form.partnerBatchNo.length > 100) next.partnerBatchNo = 'Maksimal 100 karakter';

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    if (!validate()) return;

    const body = {
      farmerId: farmer.farmerId,
      riceVariety: form.riceVariety,
      harvestDate: form.harvestDate,
      weightKg: Number(form.weightKg),
      packageSizeKg: Number(form.packageSizeKg),
      notes: form.notes.trim() || undefined,
      millName: form.millName.trim() || undefined,
      partnerBatchNo: form.partnerBatchNo.trim() || undefined,
    };
    if (!farmerHasLocation) {
      body.locationLat = Number(form.locationLat);
      body.locationLng = Number(form.locationLng);
    }

    setSubmitStatus('saving');
    try {
      const response = await api.post('/batches', body);
      const batch = response.data?.data;

      // URL unggah foto memakai tokenId yang sudah diubah menjadi bilangan
      // bulat positif: angka tidak bisa membawa "../" atau "?" yang
      // membelokkan request ke endpoint lain. Endpoint menerima tokenId
      // maupun UUID sebagai referensi batch.
      const tokenId = Number.parseInt(batch?.tokenId, 10);
      if (photos.length > 0 && Number.isSafeInteger(tokenId) && tokenId > 0) {
        setSubmitStatus('uploading');
        const fd = new FormData();
        photos.forEach((p) => fd.append('photos', p.file));
        try {
          await api.post(`/batches/${tokenId}/photos`, fd);
        } catch {
          // Batch sudah terbentuk -- unggah ulang bisa dilakukan dari L09
          // selama availableActions masih memuat uploadPhotos (user-flow.md
          // L08 state "unggah foto gagal sebagian").
        }
      }

      navigate(`/pabrik/batch/${batch.batchId}`, {
        state: { justCreated: true, started: batch.started },
      });
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors);
      } else {
        setGeneralError(err.friendlyMessage || 'Gagal mendaftarkan batch.');
      }
      setSubmitStatus('');
    }
  };

  return (
    <PabrikLayout title="Daftarkan Batch">
      {generalError && (
        <div className="mb-4 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          {generalError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <Field label="Petani" error={errors.farmerId} required>
          <FarmerPicker value={farmer} onSelect={setFarmer} error={errors.farmerId} returnTo={RETURN_TO} />
        </Field>

        <Field label="Varietas" error={errors.riceVariety} required>
          <select
            value={form.riceVariety}
            onChange={handleChange('riceVariety')}
            className={inputClass(errors.riceVariety)}
          >
            <option value="" disabled>
              Pilih varietas
            </option>
            {varieties.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Tanggal panen" error={errors.harvestDate} required>
          <input
            type="date"
            value={form.harvestDate}
            max={todayWIB()}
            min={daysAgoWIB(30)}
            onChange={handleChange('harvestDate')}
            className={inputClass(errors.harvestDate)}
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Berat batch (kg)" error={errors.weightKg} required>
            <input
              type="number"
              step="any"
              value={form.weightKg}
              onChange={handleChange('weightKg')}
              placeholder="1 - 5000"
              className={inputClass(errors.weightKg)}
            />
          </Field>
          <Field label="Ukuran kemasan (kg)" error={errors.packageSizeKg} required>
            <input
              type="number"
              step="any"
              value={form.packageSizeKg}
              onChange={handleChange('packageSizeKg')}
              placeholder="maks. 100"
              className={inputClass(errors.packageSizeKg)}
            />
          </Field>
        </div>

        {farmerHasLocation ? (
          <LokasiSawah
            lat={farmer.fieldLocation.lat}
            lng={farmer.fieldLocation.lng}
            caption="Lokasi sawah dari data petani. Titik ditunjuk di peta, bukan hasil ukur GPS"
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Lintang sawah" error={errors.locationLat} required={Boolean(farmer)}>
              <input
                type="number"
                step="any"
                value={form.locationLat}
                onChange={handleChange('locationLat')}
                placeholder="-7.123"
                className={inputClass(errors.locationLat)}
              />
            </Field>
            <Field label="Bujur sawah" error={errors.locationLng} required={Boolean(farmer)}>
              <input
                type="number"
                step="any"
                value={form.locationLng}
                onChange={handleChange('locationLng')}
                placeholder="112.456"
                className={inputClass(errors.locationLng)}
              />
            </Field>
            {farmer && (
              <p className="col-span-full text-xs text-jp-hijau-sekunder -mt-2">
                Petani ini belum punya lokasi sawah tersimpan, jadi koordinat diisi manual.
              </p>
            )}
          </div>
        )}

        <Field label="Catatan (opsional)" error={errors.notes}>
          <textarea
            rows={3}
            maxLength={500}
            value={form.notes}
            onChange={handleChange('notes')}
            className={`${inputClass(errors.notes)} min-h-0 py-2.5 resize-y`}
          />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Nama penggilingan (opsional)" error={errors.millName}>
            <input
              type="text"
              maxLength={255}
              value={form.millName}
              onChange={handleChange('millName')}
              className={inputClass(errors.millName)}
            />
          </Field>
          <Field label="Nomor batch internal mitra (opsional)" error={errors.partnerBatchNo}>
            <input
              type="text"
              maxLength={100}
              value={form.partnerBatchNo}
              onChange={handleChange('partnerBatchNo')}
              className={inputClass(errors.partnerBatchNo)}
            />
          </Field>
        </div>

        <Field label="Foto kemasan (opsional)">
          <label className="cursor-pointer flex flex-col items-center justify-center py-8 px-4 border-2 border-dashed border-jp-hijau-garis rounded-xl bg-jp-hijau-muda hover:opacity-90 transition-opacity">
            <UploadCloud className="w-6 h-6 text-jp-hijau-tua mb-2" />
            <span className="text-sm font-medium text-jp-hijau-tua">Pilih foto kemasan</span>
            <span className="text-xs text-jp-hijau-sekunder mt-1">
              Maks. 5 foto, JPG/PNG/WEBP, 5 MB per file
            </span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />
          </label>
          {photos.length > 0 && (
            <div className="grid grid-cols-5 gap-2 mt-3">
              {photos.map((p, i) => (
                <div key={p.url} className="relative aspect-square">
                  <img src={p.url} alt="" className="w-full h-full object-cover rounded-lg border border-jp-hijau-garis" />
                  <button
                    type="button"
                    onClick={() => removePhoto(i)}
                    className="absolute -top-1.5 -right-1.5 bg-jp-merah-tanah text-jp-krem rounded-full p-1"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Field>

        <button
          type="submit"
          disabled={submitStatus !== ''}
          className="w-full min-h-[44px] bg-jp-hijau-tua text-jp-krem font-medium rounded-lg hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {submitStatus === 'saving' && 'Menyimpan batch...'}
          {submitStatus === 'uploading' && 'Mengunggah foto...'}
          {submitStatus === '' && 'Daftarkan Batch'}
        </button>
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
