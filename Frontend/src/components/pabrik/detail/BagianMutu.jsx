import { useState } from 'react';
import Kartu, { JudulSeksi } from '../../ui/Kartu';
import Tombol from '../../ui/Tombol';
import Banner from '../../ui/Banner';
import { kelasInput } from '../../ui/kelas';
import api, { getFieldErrors } from '../../../services/api';
import { formatNumber } from '../../../utils/format';
import { bandingkanStandar, batasTingkat, getQualityClassLabel, TINGKAT_MUTU, tingkatKelas } from '../../../utils/qualityClass';
import { dinilaiSni, labelJenis } from '../../../utils/mesin';

// Hijau = Standar SNI, kuning = Cukup baik/Sedang, merah = Rendah/Sangat rendah.
// Parameter yang tidak dinilai memakai kotak abu-abu tanpa nilai batas.
const WARNA = {
  gagal: { garis: 'border-jp-merah-tanah/60', tanda: 'bg-jp-merah-muda text-jp-merah-tanah' },
  waspada: { garis: 'border-jp-amber', tanda: 'bg-jp-amber-muda text-jp-amber-teks' },
  aman: { garis: 'border-jp-alur-3/70', tanda: 'bg-jp-alur-3/20 text-jp-hijau-tua' },
};

function KotakParameter({ def, nilai, sumber, standar }) {
  const ada = nilai !== undefined && nilai !== null;
  const warna = WARNA[standar?.tingkat];
  return (
    <div
      className={`flex items-stretch justify-between gap-3 rounded-xl border p-3 ${
        standar ? `bg-white ${warna?.garis ?? 'border-jp-hijau-garis'}` : 'border-transparent bg-jp-abu-garis'
      }`}
    >
      <div className="min-w-0">
        <dt className="text-sm text-jp-abu-teks">{def.label}</dt>
        <dd className={`mt-1 text-xl font-semibold tabular-nums ${ada ? 'text-jp-tinta' : 'text-jp-abu-teks'}`}>
          {ada ? `${formatNumber(nilai, def.decimals ?? 2)} ${def.unit}` : '-'}
        </dd>
        {sumber && <dd className="mt-1 text-xs text-jp-abu-teks">{sumber}</dd>}
      </div>
      {standar && (
        <dd className="flex w-28 shrink-0 flex-col gap-1.5 text-center">
          {standar.label && (
            <span className={`rounded-md px-2 py-1 text-xs font-semibold ${warna.tanda}`}>{standar.label}</span>
          )}
          <span className="flex flex-1 flex-col justify-center rounded-md bg-jp-abu-garis px-2 py-1.5">
            <span className="text-xs text-jp-abu-teks">Nilai batas</span>
            <span className="text-sm font-semibold tabular-nums text-jp-tinta">{standar.batas}</span>
          </span>
        </dd>
      )}
    </div>
  );
}

// Empat tingkat di bawah Standar SNI adalah skala JejakPangan, bukan bagian SNI.
function BatasTingkat({ paramDefs }) {
  return (
    <details className="mt-1 text-xs text-jp-abu-teks">
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-medium text-jp-hijau-tua underline underline-offset-2">
        Lihat batas tiap tingkat
      </summary>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse tabular-nums">
          <thead>
            <tr className="border-b border-jp-hijau-garis text-left text-jp-tinta">
              <th className="py-2 pr-3 font-medium">Parameter (%)</th>
              {TINGKAT_MUTU.map((t) => (
                <th key={t.label} className="py-2 pr-3 font-medium">
                  {t.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paramDefs
              .filter((p) => batasTingkat(p))
              .map((p) => (
                <tr key={p.key} className="border-b border-jp-hijau-garis/60">
                  <th className="py-2 pr-3 text-left font-normal text-jp-tinta">{p.label}</th>
                  {batasTingkat(p).map((b, i) => (
                    <td key={TINGKAT_MUTU[i].label} className="whitespace-nowrap py-2 pr-3">
                      {b}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2">
        Tingkat di bawah Standar SNI adalah skala JejakPangan. Butir gabah dan derajat sosoh tidak diuji.
      </p>
    </details>
  );
}

// Mutu batch dan input parameter manual (PATCH /batches/:id/quality).
// Logika validasi dan pemetaan galat sama seperti sebelum dipecah dari
// pages/pabrik/DetailBatch.jsx.
export default function BagianMutu({ batch, actions, paramDefs, onSaved }) {
  const sources = batch.quality?.sources ?? {};
  const params = batch.quality?.params ?? {};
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

  const kelas = batch.quality?.qualityClass;
  const sni = dinilaiSni(batch);

  return (
    <Kartu as="section" id="bagian-mutu" aria-labelledby="judul-mutu" className="scroll-mt-24">
      <JudulSeksi id="judul-mutu">Mutu</JudulSeksi>

      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-sm text-jp-abu-teks">Tingkat mutu</span>
        <span
          className={`rounded-full px-3 py-1 font-heading text-sm font-bold ${
            WARNA[tingkatKelas(kelas)]?.tanda ?? (sni ? 'bg-jp-abu-garis text-jp-abu-teks' : 'bg-jp-hijau-muda text-jp-hijau-tua')
          }`}
        >
          {getQualityClassLabel(kelas, sni)}
        </span>
        <span className="text-sm text-jp-abu-teks">· {labelJenis(batch)}</span>
        {!sni && (
          <span className="w-full text-xs text-jp-abu-teks">
            Beras tanpa pemutihan tidak diberi kelas SNI 6128. Hasil ukur tetap dicatat.
          </span>
        )}
        {batch.quality?.iotDataFlag === false && kelas === null && (
          <span className="w-full text-xs text-jp-abu-teks">Difinalisasi tanpa data IoT lengkap (timeout).</span>
        )}
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {paramDefs.map((p) => (
          <KotakParameter
            key={p.key}
            def={p}
            nilai={params[p.key]}
            sumber={sources[p.key]}
            // Beras tanpa pemutihan tidak dinilai SNI, jadi batasnya tidak berlaku.
            standar={sni ? bandingkanStandar(p, params[p.key]) : null}
          />
        ))}
      </dl>
      {sni && (
        <p className="mt-3 text-xs text-jp-abu-teks">
          Nilai batas mengikuti SNI 6128:2020. Tingkat mutu batch mengikuti parameter yang paling rendah.
        </p>
      )}
      {sni && <BatasTingkat paramDefs={paramDefs} />}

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
