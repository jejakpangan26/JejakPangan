import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Ban, RotateCcw, Trash2 } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import PemilihTitik from '../../components/pabrik/PemilihTitik';
import Banner from '../../components/ui/Banner';
import Kartu, { JudulSeksi } from '../../components/ui/Kartu';
import { BagianForm, BilahSimpan, Isian } from '../../components/ui/Formulir';
import { kelasInput, kelasTombol } from '../../components/ui/kelas';
import { Pemuat, Galat } from '../../components/ui/Keadaan';
import api, { getFieldErrors } from '../../services/api';
import { formatDateTime } from '../../utils/format';
import { atributIsian, fokusGalatPertama } from '../../utils/formulir';

const KEMBALI = { ke: '/pabrik/petani', label: 'Daftar petani' };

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

  const formRef = useRef(null);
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
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    setNotice('');
    if (Object.keys(validate()).length > 0) {
      fokusGalatPertama(formRef.current);
      return;
    }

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
        fokusGalatPertama(formRef.current);
      } else {
        setGeneralError(err.friendlyMessage || 'Gagal menyimpan data petani.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setTogglingActive(false);
    }
  };

  if (loading) {
    return (
      <PabrikLayout
        title={isEdit ? 'Ubah petani' : 'Tambah petani'}
        subjudul={isEdit ? farmerId : undefined}
        kembali={KEMBALI}
        lebar="sempit"
      >
        <Pemuat teks="Memuat data petani..." />
      </PabrikLayout>
    );
  }

  if (loadError) {
    return (
      <PabrikLayout
        title={isEdit ? 'Ubah petani' : 'Tambah petani'}
        subjudul={isEdit ? farmerId : undefined}
        kembali={KEMBALI}
        lebar="sempit"
      >
        <Galat pesan={loadError} onUlang={loadFarmer} />
      </PabrikLayout>
    );
  }

  const saranDesa =
    wilayah.status === 'ada' && desa.asal === 'manual'
      ? (wilayah.data?.kelDesa ?? '').trim().slice(0, MAKS_DESA)
      : '';
  const tampilkanSaran = saranDesa && saranDesa !== desa.nilai.trim();

  return (
    <PabrikLayout
      title={isEdit ? 'Ubah petani' : 'Tambah petani'}
      subjudul={isEdit ? farmerId : 'Lengkapi bersama petani saat ia hadir di pabrik.'}
      kembali={KEMBALI}
      lebar="sempit"
    >
      {isEdit && !isActive && (
        <Banner nada="peringatan" className="mb-4">
          Petani ini nonaktif. Data tetap bisa dilihat dan diubah.
        </Banner>
      )}

      {generalError && (
        <Banner nada="galat" className="mb-4">
          {generalError}
        </Banner>
      )}

      {notice && (
        <Banner nada="sukses" className="mb-4">
          {notice}
        </Banner>
      )}

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <BagianForm nomor="1" judul="Identitas">
          <Isian id="petani-nama" label="Nama petani" galat={errors.farmerName} wajib>
            <input
              {...atributIsian('petani-nama', errors.farmerName)}
              type="text"
              maxLength={255}
              autoComplete="off"
              value={form.farmerName}
              onChange={handleChange('farmerName')}
              placeholder="Nama lengkap"
              className={inputClass(errors.farmerName)}
            />
          </Isian>

          <Isian id="petani-kontak" label="Nomor kontak" galat={errors.contact} opsional>
            <input
              {...atributIsian('petani-kontak', errors.contact)}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              value={form.contact}
              onChange={handleChange('contact')}
              placeholder="08xxxxxxxxxx"
              className={inputClass(errors.contact)}
            />
          </Isian>
        </BagianForm>

        <BagianForm nomor="2" judul="Lokasi sawah" keterangan="Tunjuk titik sawah di peta bersama petani.">
          <div className="flex flex-col gap-2">
            <PemilihTitik value={titik} onChange={handleTitik} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-jp-abu-teks">
                {titik
                  ? 'Ketuk peta atau seret penanda untuk menggeser titik.'
                  : 'Ketuk peta untuk menunjuk titik sawah.'}
              </p>
              {titik && (
                <button
                  type="button"
                  onClick={hapusTitik}
                  className={kelasTombol({ varian: 'polos', ukuran: 'kecil', className: 'shrink-0 text-jp-merah-tanah' })}
                >
                  <Trash2 aria-hidden="true" className="size-4" /> Hapus titik
                </button>
              )}
            </div>
            <StatusWilayah wilayah={wilayah} onUlang={() => titik && jalankanCari(titik)} />
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
            <Isian
              id="petani-desa"
              label="Alamat sawah (desa)"
              galat={errors.villageName}
              petunjuk={desa.asal === 'auto' ? 'Terisi dari peta. Ubah bila tidak sesuai.' : undefined}
            >
              <input
                {...atributIsian('petani-desa', errors.villageName)}
                type="text"
                maxLength={MAKS_DESA}
                value={desa.nilai}
                onChange={handleDesaChange}
                className={inputClass(errors.villageName)}
              />
              {tampilkanSaran && (
                <p className="text-xs text-jp-abu-teks">
                  Dari peta: {saranDesa}{' '}
                  <button
                    type="button"
                    onClick={() => setDesa({ nilai: saranDesa, asal: 'auto' })}
                    className="min-h-[44px] px-2 font-medium text-jp-hijau-tua underline"
                  >
                    Pakai
                  </button>
                </p>
              )}
            </Isian>
            <Isian id="petani-kode-wilayah" label="Kode wilayah" galat={errors.regionCode}>
              <input
                {...atributIsian('petani-kode-wilayah', errors.regionCode)}
                type="text"
                maxLength={20}
                value={form.regionCode}
                onChange={handleChange('regionCode')}
                className={inputClass(errors.regionCode)}
              />
            </Isian>
          </div>
        </BagianForm>

        <BagianForm nomor="3" judul="Persetujuan">
          <label
            htmlFor="petani-setuju"
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
              form.consentRecorded ? 'border-jp-hijau-tua bg-jp-hijau-muda' : 'border-jp-hijau-garis bg-jp-krem hover:border-jp-hijau-sekunder'
            }`}
          >
            <input
              id="petani-setuju"
              type="checkbox"
              checked={form.consentRecorded}
              onChange={handleChange('consentRecorded')}
              className="mt-0.5 size-5 shrink-0 accent-jp-hijau-tua"
            />
            {/* Centang ini hanya menentukan nama petani tampil ke publik
                (Backend/src/services/verify.js: producerName). Cakupan resmi
                teksnya masih menunggu konfirmasi Hans (T4, user-flow.md). */}
            <span className="text-sm text-jp-tinta">
              Petani setuju namanya ditampilkan kepada pembeli yang memindai kode QR di kemasan beras.
              {consentTimestamp && (
                <span className="mt-1 block text-xs text-jp-abu-teks">
                  Disetujui sejak {formatDateTime(consentTimestamp)}
                </span>
              )}
            </span>
          </label>
        </BagianForm>

        <BilahSimpan>
          <button type="submit" disabled={saving} className={kelasTombol({ penuh: true, className: 'sm:w-auto sm:min-w-[200px]' })}>
            {saving ? 'Menyimpan...' : isEdit ? 'Simpan perubahan' : 'Simpan petani'}
          </button>
        </BilahSimpan>
      </form>

      {isEdit && (
        <Kartu as="section" aria-labelledby="judul-status-petani" className="mt-8">
          <JudulSeksi
            id="judul-status-petani"
            keterangan={
              isActive
                ? 'Petani nonaktif tidak muncul saat memilih petani untuk batch baru.'
                : 'Aktifkan kembali agar petani bisa dipilih untuk batch baru.'
            }
          >
            Status petani
          </JudulSeksi>
          <button
            type="button"
            onClick={toggleActive}
            disabled={togglingActive}
            className={kelasTombol({ varian: isActive ? 'bahaya-garis' : 'kedua' })}
          >
            {isActive ? (
              <>
                <Ban aria-hidden="true" className="size-4" /> Nonaktifkan petani
              </>
            ) : (
              <>
                <RotateCcw aria-hidden="true" className="size-4" /> Aktifkan kembali
              </>
            )}
          </button>
        </Kartu>
      )}
    </PabrikLayout>
  );
}

// Keadaan pencarian nama desa. Bukan galat: kolom nama desa tetap bisa
// diketik dan penyimpanan tidak terhalang.
function StatusWilayah({ wilayah, onUlang }) {
  const { status, lambat } = wilayah;
  // Bila ketemu, nama desa langsung terisi di kolomnya; tidak perlu kotak.
  if (status === 'idle' || status === 'ada') return null;

  const info = 'bg-jp-hijau-muda border-jp-hijau-garis';
  const perhatian = 'bg-jp-amber-muda border-jp-amber';
  // Kuning bila pengguna perlu mengetik sendiri; hijau muda selama masih mencari.
  const kelas = status === 'memuat' && !lambat ? info : perhatian;
  let isi;

  if (status === 'memuat') {
    isi = lambat
      ? 'Pencarian nama desa lama. Ketik saja nama desanya.'
      : 'Mencari nama desa dari titik...';
  } else if (status === 'kosong') {
    isi = 'Nama desa tidak ditemukan. Ketik sendiri nama desanya.';
  } else {
    isi = 'Nama desa gagal dicari. Ketik sendiri nama desanya.';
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
          className={kelasTombol({ varian: 'kedua', ukuran: 'kecil', className: 'shrink-0' })}
        >
          Coba lagi
        </button>
      )}
    </div>
  );
}

// Kelas isian bersama layar internal (components/ui/kelas.js).
const inputClass = kelasInput;
