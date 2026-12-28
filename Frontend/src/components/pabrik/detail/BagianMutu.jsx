import { useState } from 'react';
import Kartu, { JudulSeksi } from '../../ui/Kartu';
import Tombol from '../../ui/Tombol';
import Banner from '../../ui/Banner';
import RincianMutu from '../../RincianMutu';
import { kelasInput } from '../../ui/kelas';
import api, { getFieldErrors } from '../../../services/api';

// Mutu batch dan input parameter manual (PATCH /batches/:id/quality).
// Logika validasi dan pemetaan galat sama seperti sebelum dipecah dari
// pages/pabrik/DetailBatch.jsx.
export default function BagianMutu({ batch, actions, paramDefs, onSaved }) {
  const sources = batch.quality?.sources ?? {};
  const missingKeys = paramDefs.map((p) => p.key).filter((k) => !(k in sources));
  const canInput = actions.includes('inputQuality') && missingKeys.length > 0;

  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleChange = (key) => (e) => {
    setValues((prev) => ({ ...prev, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
    setGeneralError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');
    const body = {};
    const nextErrors = {};
    missingKeys.forEach((key) => {
      const raw = values[key];
      if (raw === undefined || raw === '') return;
      const num = Number(raw);
      const def = paramDefs.find((p) => p.key === key);
      if (Number.isNaN(num)) {
        nextErrors[key] = 'Harus berupa angka';
      } else if (def?.decimals === 0 && (!Number.isInteger(num) || num < 1)) {
        nextErrors[key] = 'Harus bilangan bulat, minimal 1';
      } else {
        body[key] = num;
      }
    });
    if (Object.keys(body).length === 0) {
      setGeneralError('Isi minimal satu parameter.');
      return;
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      await api.patch(`/batches/${batch.batchId}/quality`, body);
      setValues({});
      onSaved();
    } catch (err) {
      // Pesan untuk kolom yang tidak ada di form (mis. "(root)" atau nama
      // field berawalan "metrics.") dipetakan ke kolomnya atau ditampilkan
      // sebagai pesan umum, supaya tombol tidak terlihat diam.
      const kolom = {};
      const lain = [];
      Object.entries(getFieldErrors(err)).forEach(([field, message]) => {
        const key = field.replace(/^metrics\./, '');
        if (missingKeys.includes(key)) kolom[key] = message;
        else lain.push(message);
      });
      setErrors(kolom);
      if (lain.length > 0 || Object.keys(kolom).length === 0) {
        setGeneralError(lain.join(' ') || err.friendlyMessage || 'Gagal menyimpan parameter mutu.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Kartu as="section" id="bagian-mutu" aria-labelledby="judul-mutu" className="scroll-mt-24">
      <JudulSeksi id="judul-mutu">Mutu</JudulSeksi>

      <RincianMutu batch={batch} paramDefs={paramDefs} />

      {canInput && (
        <form onSubmit={handleSubmit} className="mt-5 border-t border-jp-hijau-garis/70 pt-5">
          <p className="mb-3 font-medium text-jp-tinta">Isi parameter yang belum masuk</p>
          {generalError && (
            <Banner nada="galat" ringkas className="mb-3">
              {generalError}
            </Banner>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {paramDefs
              .filter((p) => missingKeys.includes(p.key))
              .map((p) => (
                <div key={p.key} className="flex flex-col gap-1.5">
                  <label htmlFor={`mutu-${p.key}`} className="text-sm font-medium text-jp-tinta">
                    {p.label} <span className="font-normal text-jp-abu-teks">({p.unit})</span>
                  </label>
                  <input
                    id={`mutu-${p.key}`}
                    type="number"
                    step={p.decimals === 0 ? 1 : 'any'}
                    min={p.decimals === 0 ? 1 : undefined}
                    inputMode={p.decimals === 0 ? 'numeric' : 'decimal'}
                    value={values[p.key] ?? ''}
                    onChange={handleChange(p.key)}
                    aria-invalid={Boolean(errors[p.key])}
                    className={kelasInput(errors[p.key])}
                  />
                  {errors[p.key] && <p className="text-xs text-jp-merah-tanah">{errors[p.key]}</p>}
                </div>
              ))}
          </div>
          <Tombol type="submit" varian="aksen" disabled={saving} className="mt-4">
            {saving ? 'Menyimpan...' : 'Simpan parameter'}
          </Tombol>
        </form>
      )}
    </Kartu>
  );
}
