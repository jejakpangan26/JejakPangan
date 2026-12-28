import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { ImagePlus, X } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import FarmerPicker from '../../components/pabrik/FarmerPicker';
import LokasiSawah from '../../components/LokasiSawah';
import Banner from '../../components/ui/Banner';
import { BagianForm, BilahSimpan, Isian, Lipatan } from '../../components/ui/Formulir';
import { kelasInput, kelasTombol } from '../../components/ui/kelas';
import api, { getFieldErrors } from '../../services/api';
import { todayWIB, daysAgoWIB } from '../../utils/format';
import { atributIsian, fokusGalatPertama, hitungTerisi } from '../../utils/formulir';
import { KETERANGAN_MESIN, MESIN_FALLBACK } from '../../utils/mesin';

const RETURN_TO = '/pabrik/batch/baru';

// Varietas padi (kontrak-api.md bagian 3, `routes/batches.js:24`) -- cadangan
// kalau GET /reference gagal (R2 user-flow.md).
const VARIETY_FALLBACK = ['IR64', 'Ciherang', 'Pandan Wangi', 'Rojolele', 'Mentik Wangi', 'Lainnya'];

const EMPTY_FORM = {
  // Mesin dipilih sendiri oleh Admin Pabrik; sengaja kosong (tanpa bawaan).
  millingType: '',
  riceVariety: '',
  harvestDate: '',
  weightKg: '',
  packageSizeKg: '',
  notes: '',
  millName: '',
  partnerBatchNo: '',
  isTest: false,
};

// Isian di bagian "Tambahan" (terlipat). Bagian itu dibuka otomatis bila
// salah satunya bergalat.
const ISIAN_TAMBAHAN = ['notes', 'millName', 'partnerBatchNo'];

// L08. Daftar batch baru -- `/pabrik/batch/baru` (user-flow.md bagian 3.1.D
// dan bagian 5). unitCount tidak ditampilkan -- Backend yang menentukan
// (T3, ditutup).
//
// Susunan: 1. mesin giling (pemutihan / tanpa pemutihan), 2. petani dan
// letak sawah, 3. data panen, lalu isian opsional yang terlipat. Tombol
// simpan menempel di bawah layar.
export default function BatchBaru() {
  const navigate = useNavigate();
  const location = useLocation();

  const [varieties, setVarieties] = useState(VARIETY_FALLBACK);
  const [mesin, setMesin] = useState(MESIN_FALLBACK);
  const [farmer, setFarmer] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [photos, setPhotos] = useState([]);
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitStatus, setSubmitStatus] = useState('');
  const [bukaTambahan, setBukaTambahan] = useState(false);
  const [galatFoto, setGalatFoto] = useState('');
  const formRef = useRef(null);

  useEffect(() => {
    api
      .get('/reference')
      .then((response) => {
        const list = response.data?.data?.varieties;
        if (Array.isArray(list) && list.length > 0) setVarieties(list);
        const daftarMesin = response.data?.data?.machines;
        if (Array.isArray(daftarMesin) && daftarMesin.length > 0) setMesin(daftarMesin);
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

  // Letak sawah diambil dari data petani: alamat (nama desa) dan/atau titik
  // peta. Admin Pabrik tidak mengetik koordinat lagi di sini.
  const alamatSawah = farmer?.villageName?.trim() || '';
  const farmerHasLocation = Boolean(farmer?.fieldLocation);
  const farmerHasLetak = Boolean(alamatSawah) || farmerHasLocation;

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
    setGeneralError('');
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    const accepted = ['image/jpeg', 'image/png', 'image/webp'];
    const valid = files.filter((f) => accepted.includes(f.type) && f.size <= 5 * 1024 * 1024);

    setGalatFoto('');
    if (valid.length + photos.length > 5) {
      setGalatFoto('Maksimal 5 foto kemasan.');
      e.target.value = null;
      return;
    }
    const totalSize = [...photos, ...valid].reduce((sum, p) => sum + (p.file?.size ?? p.size ?? 0), 0);
    if (totalSize > 20 * 1024 * 1024) {
      setGalatFoto('Total ukuran foto maksimal 20 MB.');
      e.target.value = null;
      return;
    }

    setPhotos((prev) => [...prev, ...valid.map((f) => ({ file: f, url: URL.createObjectURL(f) }))]);
    e.target.value = null;
  };

  const removePhoto = (index) => {
    setGalatFoto('');
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const validate = () => {
    const next = {};
    if (!form.millingType) next.millingType = 'Pilih mesin: dengan pemutihan atau tanpa pemutihan';
    if (!farmer) next.farmerId = 'Pilih petani terdaftar';
    else if (!farmerHasLetak) next.farmerId = 'Letak sawah petani ini belum diisi. Lengkapi data petani dulu.';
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
      next.packageSizeKg = 'Isi lebih dari 0, maksimal 100 kg';
    }

    if (form.notes.length > 500) next.notes = 'Maksimal 500 karakter';
    if (form.millName.length > 255) next.millName = 'Maksimal 255 karakter';
    if (form.partnerBatchNo.length > 100) next.partnerBatchNo = 'Maksimal 100 karakter';

    setErrors(next);
    return next;
  };

  // Tampilkan galat: buka bagian tambahan bila perlu, lalu gulir ke isian
  // bergalat pertama.
  const tunjukkanGalat = (galat) => {
    if (ISIAN_TAMBAHAN.some((k) => galat[k])) setBukaTambahan(true);
    fokusGalatPertama(formRef.current);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    const galat = validate();
    if (Object.keys(galat).length > 0) {
      tunjukkanGalat(galat);
      return;
    }

    const body = {
      millingType: form.millingType,
      farmerId: farmer.farmerId,
      riceVariety: form.riceVariety,
      harvestDate: form.harvestDate,
      weightKg: Number(form.weightKg),
      packageSizeKg: Number(form.packageSizeKg),
      notes: form.notes.trim() || undefined,
      millName: form.millName.trim() || undefined,
      partnerBatchNo: form.partnerBatchNo.trim() || undefined,
      isTest: form.isTest || undefined,
    };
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
        tunjukkanGalat(fieldErrors);
      } else {
        setGeneralError(err.friendlyMessage || 'Gagal mendaftarkan batch.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      setSubmitStatus('');
    }
  };

  const jumlahTambahan = hitungTerisi([form.notes, form.millName, form.partnerBatchNo, photos]);
  const sibuk = submitStatus !== '';

  return (
    <PabrikLayout
      title="Daftarkan batch"
      subjudul="Batch masuk antrean giling setelah disimpan."
      kembali={{ ke: '/pabrik/batch', label: 'Daftar batch' }}
      lebar="sempit"
    >
      {generalError && (
        <Banner nada="galat" className="mb-4">
          {generalError}
        </Banner>
      )}

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-8">
        <BagianForm nomor="1" judul="Mesin giling" keterangan="Pilih mesin yang akan menggiling batch ini. Jenis beras mengikuti mesinnya.">
          <PilihMesin
            mesin={mesin}
            value={form.millingType}
            galat={errors.millingType}
            onPilih={(millingType) => {
              setForm((prev) => ({ ...prev, millingType }));
              setErrors((prev) => ({ ...prev, millingType: '' }));
              setGeneralError('');
            }}
          />
        </BagianForm>

        <BagianForm nomor="2" judul="Petani dan sawah" keterangan="Petani harus sudah terdaftar.">
          <Isian id="batch-petani" label="Petani" galat={errors.farmerId} wajib>
            <FarmerPicker
              id="batch-petani"
              value={farmer}
              onSelect={(f) => {
                setFarmer(f);
                setErrors((prev) => ({ ...prev, farmerId: '' }));
              }}
              error={errors.farmerId}
              returnTo={RETURN_TO}
            />
          </Isian>

          {farmer && (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-medium text-jp-tinta">Letak sawah</p>
              {farmerHasLetak ? (
                <>
                  <p className="text-sm text-jp-tinta">
                    {alamatSawah || 'Nama desa belum diisi'}
                  </p>
                  {farmerHasLocation ? (
                    <LokasiSawah lat={farmer.fieldLocation.lat} lng={farmer.fieldLocation.lng} />
                  ) : (
                    <p className="text-sm text-jp-abu-teks">
                      Titik sawah belum ada.{' '}
                      <TautanLengkapi farmerId={farmer.farmerId}>Lengkapi lokasi di data petani</TautanLengkapi>
                    </p>
                  )}
                </>
              ) : (
                <Banner nada="peringatan">
                  Letak sawah petani ini belum diisi.{' '}
                  <TautanLengkapi farmerId={farmer.farmerId}>Lengkapi lokasi di data petani</TautanLengkapi>
                </Banner>
              )}
            </div>
          )}
        </BagianForm>

        <BagianForm nomor="3" judul="Data panen">
          <Isian id="batch-varietas" label="Varietas" galat={errors.riceVariety} wajib>
            <select
              {...atributIsian('batch-varietas', errors.riceVariety)}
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
          </Isian>

          <Isian
            id="batch-panen"
            label="Tanggal panen"
            galat={errors.harvestDate}
            wajib
            petunjuk="Paling lama 30 hari yang lalu."
          >
            <input
              {...atributIsian('batch-panen', errors.harvestDate)}
              type="date"
              value={form.harvestDate}
              max={todayWIB()}
              min={daysAgoWIB(30)}
              onChange={handleChange('harvestDate')}
              className={inputClass(errors.harvestDate)}
            />
          </Isian>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
            <Isian id="batch-berat" label="Berat batch (kg)" galat={errors.weightKg} wajib>
              <input
                {...atributIsian('batch-berat', errors.weightKg)}
                type="number"
                step="any"
                inputMode="decimal"
                value={form.weightKg}
                onChange={handleChange('weightKg')}
                placeholder="1 - 5000"
                className={inputClass(errors.weightKg)}
              />
            </Isian>
            <Isian id="batch-kemasan" label="Ukuran kemasan (kg)" galat={errors.packageSizeKg} wajib>
              <input
                {...atributIsian('batch-kemasan', errors.packageSizeKg)}
                type="number"
                step="any"
                inputMode="decimal"
                value={form.packageSizeKg}
                onChange={handleChange('packageSizeKg')}
                placeholder="maks. 100"
                className={inputClass(errors.packageSizeKg)}
              />
            </Isian>
          </div>
        </BagianForm>

        <Lipatan
          id="batch-tambahan"
          judul="Tambahan"
          ringkasan={
            jumlahTambahan > 0
              ? `${jumlahTambahan} dari 4 terisi`
              : 'Catatan, nama penggilingan, nomor batch mitra, foto kemasan'
          }
          terbuka={bukaTambahan}
          onUbah={setBukaTambahan}
        >
          <Isian id="batch-catatan" label="Catatan" galat={errors.notes} opsional>
            <textarea
              {...atributIsian('batch-catatan', errors.notes)}
              rows={3}
              maxLength={500}
              value={form.notes}
              onChange={handleChange('notes')}
              className={`${inputClass(errors.notes)} min-h-0 resize-y py-2.5`}
            />
          </Isian>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
            <Isian id="batch-penggilingan" label="Nama penggilingan" galat={errors.millName} opsional>
              <input
                {...atributIsian('batch-penggilingan', errors.millName)}
                type="text"
                maxLength={255}
                value={form.millName}
                onChange={handleChange('millName')}
                className={inputClass(errors.millName)}
              />
            </Isian>
            <Isian id="batch-nomor-mitra" label="Nomor batch internal mitra" galat={errors.partnerBatchNo} opsional>
              <input
                {...atributIsian('batch-nomor-mitra', errors.partnerBatchNo)}
                type="text"
                maxLength={100}
                value={form.partnerBatchNo}
                onChange={handleChange('partnerBatchNo')}
                className={inputClass(errors.partnerBatchNo)}
              />
            </Isian>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium text-jp-tinta">
              Foto kemasan <span className="font-normal text-jp-abu-teks">(opsional)</span>
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {photos.map((p, i) => (
                <div key={p.url} className="relative aspect-square">
                  <img src={p.url} alt={`Foto kemasan ${i + 1}`} className="size-full rounded-md border border-jp-hijau-garis object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(i)}
                    aria-label={`Hapus foto ${i + 1}`}
                    className="absolute -right-2 -top-2 flex size-8 items-center justify-center rounded-full border-2 border-jp-putih bg-jp-merah-tanah text-jp-krem"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </div>
              ))}
              {photos.length < 5 && (
                <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed border-jp-hijau-garis bg-jp-krem px-2 text-center transition-colors hover:border-jp-hijau-sekunder focus-within:border-jp-amber">
                  <ImagePlus aria-hidden="true" className="size-6 text-jp-hijau-tua" />
                  <span className="text-xs font-medium text-jp-hijau-tua">Tambah foto</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={handleFileChange}
                  />
                </label>
              )}
            </div>
            {galatFoto ? (
              <p role="alert" className="text-xs font-medium text-jp-merah-tanah">{galatFoto}</p>
            ) : (
              <p className="text-xs text-jp-abu-teks">Maks. 5 foto, JPG/PNG/WEBP, 5 MB per file.</p>
            )}
          </div>
        </Lipatan>

        <label className="flex cursor-pointer items-start gap-3 border-t border-jp-hijau-garis pt-4">
          <input
            type="checkbox"
            checked={form.isTest}
            onChange={(e) => setForm((prev) => ({ ...prev, isTest: e.target.checked }))}
            className="mt-0.5 size-5 shrink-0 accent-jp-hijau-tua"
          />
          <span>
            <span className="block font-medium text-jp-tinta">Batch uji</span>
            <span className="block text-sm text-jp-abu-teks">Tidak dicatat ke blockchain dan tidak masuk laporan.</span>
          </span>
        </label>

        <BilahSimpan>
          <button type="submit" disabled={sibuk} className={kelasTombol({ penuh: true, className: 'sm:w-auto sm:min-w-[220px]' })}>
            {submitStatus === 'saving' && 'Menyimpan batch...'}
            {submitStatus === 'uploading' && 'Mengunggah foto...'}
            {submitStatus === '' && 'Daftarkan batch'}
          </button>
        </BilahSimpan>
      </form>
    </PabrikLayout>
  );
}

// Dua pilihan (radio). Tidak ada yang terpilih di awal: Admin Pabrik
// wajib memilih sendiri supaya batch tidak masuk mesin yang salah.
function PilihMesin({ mesin, value, galat, onPilih }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" data-galat={galat ? 'ya' : undefined}>
      <legend className="mb-1.5 text-sm font-medium text-jp-tinta">
        Mesin
        <span aria-hidden="true" className="ml-0.5 text-jp-merah-tanah">
          *
        </span>
      </legend>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {mesin.map((m) => {
          const dipilih = value === m.millingType;
          return (
            <label
              key={m.id}
              className={`flex cursor-pointer items-start gap-3 rounded-md border-2 px-4 py-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-jp-amber ${
                dipilih
                  ? 'border-jp-hijau-tua bg-jp-hijau-muda'
                  : galat
                    ? 'border-jp-merah-tanah bg-jp-putih'
                    : 'border-jp-hijau-garis bg-jp-putih hover:border-jp-hijau-nonaktif'
              }`}
            >
              <input
                type="radio"
                name="batch-mesin"
                value={m.millingType}
                checked={dipilih}
                onChange={() => onPilih(m.millingType)}
                aria-describedby={galat ? 'batch-mesin-galat' : undefined}
                aria-invalid={galat ? 'true' : undefined}
                className="mt-1 size-4 shrink-0 accent-jp-hijau-tua"
              />
              <span className="min-w-0">
                <span className="block font-heading font-bold text-jp-tinta">{m.label}</span>
                <span className="block text-sm font-medium text-jp-hijau-tua">{m.millingTypeLabel}</span>
                <span className="mt-1 block text-xs text-jp-abu-teks">{KETERANGAN_MESIN[m.millingType]}</span>
              </span>
            </label>
          );
        })}
      </div>
      {galat && (
        <p id="batch-mesin-galat" role="alert" className="text-xs font-medium text-jp-merah-tanah">
          {galat}
        </p>
      )}
    </fieldset>
  );
}

function TautanLengkapi({ farmerId, children }) {
  return (
    <Link
      to={`/pabrik/petani/${encodeURIComponent(farmerId)}`}
      state={{ returnTo: RETURN_TO }}
      className="font-medium text-jp-hijau-tua underline underline-offset-2"
    >
      {children}
    </Link>
  );
}

// Kelas isian bersama layar internal (components/ui/kelas.js).
const inputClass = kelasInput;
