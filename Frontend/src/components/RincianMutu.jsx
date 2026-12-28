import { formatNumber } from '../utils/format';
import {
  bandingkanStandar,
  batasTingkat,
  getQualityClassLabel,
  parameterKurang,
  TINGKAT_MUTU,
  tingkatKelas,
} from '../utils/qualityClass';
import { dinilaiSni, labelJenis } from '../utils/mesin';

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

// Isi kartu Mutu, dipakai halaman detail batch operator (BagianMutu) dan Admin
// ITS (DetailBatchAdmin). `penjelasan`: tulis juga daftar parameter yang belum
// memenuhi SNI, pengganti rincian yang dulu ada di banner penolakan.
export default function RincianMutu({ batch, paramDefs, penjelasan = false }) {
  const params = batch.quality?.params ?? {};
  const sources = batch.quality?.sources ?? {};
  const kelas = batch.quality?.qualityClass;
  const sni = dinilaiSni(batch);
  const kurang = penjelasan && sni ? parameterKurang(paramDefs, params) : [];

  return (
    <>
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
        {kelas === 'BelowStandard' && (
          <span className="w-full text-xs text-jp-abu-teks">
            Batch ini diuji sebelum lima tingkat mutu berlaku, jadi hasil penilaian lamanya tidak diubah.
          </span>
        )}
        {batch.quality?.iotDataFlag === false && kelas === null && (
          <span className="w-full text-xs text-jp-abu-teks">Difinalisasi tanpa data IoT lengkap (timeout).</span>
        )}
      </div>

      {kurang.length > 0 && (
        <div className="mb-4 text-sm text-jp-tinta">
          <p className="font-medium">Belum memenuhi SNI 6128:2020:</p>
          <ul className="mt-1 list-disc pl-5 tabular-nums">
            {kurang.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </div>
      )}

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
    </>
  );
}
