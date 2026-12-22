import { useState } from 'react';
import Kartu, { JudulSeksi } from '../../ui/Kartu';
import Tombol from '../../ui/Tombol';
import Banner from '../../ui/Banner';
import { kelasInput } from '../../ui/kelas';
import api, { getFieldErrors } from '../../../services/api';
import { formatNumber } from '../../../utils/format';
import { getQualityClassLabel, paramDefsUntuk } from '../../../utils/qualityClass';
import { dinilaiSni, labelJenis } from '../../../utils/mesin';

// Beras tanpa pemutihan tidak diberi kelas SNI, jadi derajat sosohnya boleh
// dikosongkan (Backend/src/services/quality.js).
const OPSIONAL_TANPA_SOSOH = ['millingDegreePct'];

// Mutu batch dan input parameter manual (PATCH /batches/:id/quality).
// Logika validasi dan pemetaan galat sama seperti sebelum dipecah dari
// pages/pabrik/DetailBatch.jsx.
export default function BagianMutu({ batch, actions, paramDefs, onSaved }) {
  const sources = batch.quality?.sources ?? {};
  const params = batch.quality?.params ?? {};
  const missingKeys = paramDefs.map((p) => p.key).filter((k) => !(k in sources));
  const tampil = paramDefsUntuk(paramDefs, params);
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

  const kelas = batch.quality?.qualityClass;
  const sni = dinilaiSni(batch);

  return (
    <Kartu as="section" id="bagian-mutu" aria-labelledby="judul-mutu" className="scroll-mt-24">
      <JudulSeksi id="judul-mutu">Mutu</JudulSeksi>

      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-jp-abu-teks">Kelas mutu</span>
        <span
          className={`rounded-full px-3 py-1 font-heading text-sm font-bold ${
            kelas || !sni ? 'bg-jp-hijau-muda text-jp-hijau-tua' : 'bg-jp-abu-garis text-jp-abu-teks'
          }`}
        >
          {getQualityClassLabel(kelas, sni)}
        </span>
        <span className="text-sm text-jp-abu-teks">· {labelJenis(batch)}</span>
        {!sni && (
          <span className="w-full text-xs text-jp-abu-teks">
            Beras tanpa pemutihan tidak dinilai kelas SNI 6128 (syaratnya derajat sosoh 100%). Hasil ukur tetap dicatat.
          </span>
        )}
        {batch.quality?.iotDataFlag === false && kelas === null && (
          <span className="w-full text-xs text-jp-abu-teks">Difinalisasi tanpa data IoT lengkap (timeout).</span>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tampil.map((p) => {
          const ada = params[p.key] !== undefined && params[p.key] !== null;
          return (
            <div key={p.key} className="rounded-xl bg-jp-krem px-3 py-2.5">
              <dt className="text-xs text-jp-abu-teks">{p.label}</dt>
              <dd className={`mt-0.5 font-medium tabular-nums ${ada ? 'text-jp-tinta' : 'text-jp-abu-teks'}`}>
                {ada ? `${formatNumber(params[p.key], p.decimals ?? 2)} ${p.unit}` : '-'}
                {sources[p.key] && (
                  <span className="block text-[11px] font-normal text-jp-abu-teks">{sources[p.key]}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>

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
                    {!sni && OPSIONAL_TANPA_SOSOH.includes(p.key) && (
                      <span className="ml-1.5 font-normal text-jp-abu-teks">(opsional)</span>
                    )}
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
