import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Info, XCircle } from 'lucide-react';
import { formatDateTime } from '../../utils/format';
import { LABEL_TINGKAT, hitungPerTingkat, jenisMasalah, masalahAktif, relatif, rincianMasalah } from '../../utils/iotMonitor';
import { KOTAK, TEKS, TITIK } from '../../utils/nadaKelas';

// Daftar masalah/alert berkelompok (Laporan QA, QA-02): alert sejenis digabung
// jadi satu kartu yang bisa dilipat, dengan tingkat Kritis/Peringatan/Info.
// Dipindah dari pages/dashboard/MonitoringIot.jsx supaya dipakai juga layar
// alert Admin Pabrik (pages/pabrik/Alert.jsx); tampilan di Monitoring IoT
// tidak berubah.
//
// labelBatch(masalah): teks batch di keterangan tiap kejadian. Bawaannya ID
// token global; Admin Pabrik memakai nomor batch miliknya (utils/nomorBatch).

const NADA_TINGKAT = { bermasalah: 'merah', perhatian: 'kuning', info: 'biru' };

const labelBatchBawaan = (m) => (m.tokenId ? `Batch #${m.tokenId}` : null);

// Ringkasan jumlah per tingkat di atas daftar.
export function RingkasTingkat({ daftar }) {
  const perTingkat = hitungPerTingkat(daftar);
  return (
    <ul className="mb-3 flex flex-wrap gap-2" aria-label="Ringkasan menurut tingkat">
      {['bermasalah', 'perhatian', 'info'].map((t) => (
        <li
          key={t}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
            perTingkat[t] ? `${KOTAK[NADA_TINGKAT[t]]} ${TEKS[NADA_TINGKAT[t]]}` : 'border-jp-hijau-garis text-jp-hijau-sekunder'
          }`}
        >
          <span aria-hidden="true" className={`size-2 rounded-full ${perTingkat[t] ? TITIK[NADA_TINGKAT[t]] : 'bg-jp-hijau-nonaktif'}`} />
          {perTingkat[t]} {LABEL_TINGKAT[t]}
        </li>
      ))}
    </ul>
  );
}

export function IkonTingkat({ nada, className }) {
  if (nada === 'merah') return <XCircle aria-hidden="true" className={`${className} text-jp-merah-tanah`} />;
  if (nada === 'biru') return <Info aria-hidden="true" className={`${className} text-jp-biru`} />;
  if (nada === 'abu') return <CheckCircle2 aria-hidden="true" className={`${className} text-jp-hijau-sekunder`} />;
  return <AlertTriangle aria-hidden="true" className={`${className} text-jp-hijau-tua`} />;
}

export function GrupMasalah({ grup, defs, now, onTandai, onTandaiBanyak, ackId, labelBatch = labelBatchBawaan }) {
  const [buka, setBuka] = useState(false);
  const { jenis, item } = grup;
  const belum = item.filter((m) => (m.source === 'alert' ? !m.acknowledgedAt : masalahAktif(m, now)));
  const nada = belum.length === 0 ? 'abu' : NADA_TINGKAT[grup.tingkat];
  const alertBelum = belum.filter((m) => m.source === 'alert' && m.alertId).map((m) => m.alertId);
  const bertumpuk = item.length > 1 && !buka;
  const idIsi = `grup-${grup.kunci.replace(/[^a-z0-9]/gi, '-')}`;

  return (
    <li className={`relative ${bertumpuk ? 'mb-2' : ''}`}>
      {bertumpuk && (
        <>
          <span aria-hidden="true" className={`absolute inset-x-4 -bottom-2 h-full rounded-xl border opacity-50 ${KOTAK[nada]}`} />
          <span aria-hidden="true" className={`absolute inset-x-2 -bottom-1 h-full rounded-xl border opacity-75 ${KOTAK[nada]}`} />
        </>
      )}
      <div className={`relative rounded-xl border ${KOTAK[nada]}`}>
        <button
          type="button"
          aria-expanded={buka}
          aria-controls={idIsi}
          onClick={() => setBuka((v) => !v)}
          className="flex w-full min-h-[56px] items-center gap-3 p-3 text-left"
        >
          <IkonTingkat nada={nada} className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-jp-hijau-tua">
              {jenis.judul}
              {item.length > 1 && <span className="ml-1.5 font-normal text-jp-hijau-sekunder">· {item.length}×</span>}
            </span>
            <span className="block text-xs text-jp-hijau-sekunder">
              {LABEL_TINGKAT[grup.tingkat]} · terakhir {relatif(grup.terbaru, now)}
              {belum.length < item.length ? ` · ${item.length - belum.length} sudah ditangani` : ''}
            </span>
          </span>
          <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-jp-hijau-sekunder transition-transform ${buka ? 'rotate-180' : ''}`} />
        </button>

        {buka && (
          <div id={idIsi} className="flex flex-col gap-3 border-t border-jp-hijau-garis px-3 pb-3 pt-3">
            <p className="text-sm text-jp-hijau-tua">
              <span className="font-medium">Artinya: </span>
              {jenis.arti}
            </p>
            <p className="text-sm text-jp-hijau-tua">
              <span className="font-medium">Yang perlu dilakukan: </span>
              {jenis.tindakan}
            </p>
            {alertBelum.length > 1 && (
              <button
                type="button"
                onClick={() => onTandaiBanyak(alertBelum)}
                disabled={ackId !== null}
                className="self-start min-h-[44px] px-3 rounded-lg bg-jp-hijau-tua text-jp-krem text-xs font-medium disabled:opacity-70"
              >
                {ackId === 'banyak' ? 'Memproses...' : `Tandai semua sudah ditangani (${alertBelum.length})`}
              </button>
            )}
            <ul className="flex flex-col gap-2">
              {item.map((m) => (
                <KartuMasalah key={m.id} masalah={m} defs={defs} now={now} onTandai={onTandai} ackId={ackId} labelBatch={labelBatch} ringkas />
              ))}
            </ul>
          </div>
        )}
      </div>
    </li>
  );
}

export function KartuMasalah({ masalah: m, defs, now, onTandai, ackId, tampilkanAlat = true, ringkas = false, labelBatch = labelBatchBawaan }) {
  const [mentah, setMentah] = useState(false);
  const jenis = jenisMasalah(m);
  const selesai = m.source === 'alert' ? Boolean(m.acknowledgedAt) : !masalahAktif(m, now);
  const nada = selesai ? 'abu' : NADA_TINGKAT[jenis.tingkat];
  const rincian = rincianMasalah(m, defs);
  const keterangan = [
    `${relatif(m.at, now)} (${formatDateTime(m.at)})`,
    tampilkanAlat && m.deviceId ? `Alat ${m.deviceId}` : null,
    labelBatch(m),
    m.fromDevice ? null : 'Data & batch',
  ].filter(Boolean);

  return (
    <li className={`rounded-xl border p-3 ${ringkas ? 'bg-jp-putih border-jp-hijau-garis' : KOTAK[nada]}`}>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {!ringkas && <IkonTingkat nada={nada} className="w-5 h-5 shrink-0 mt-0.5" />}
          <div className="min-w-0 flex flex-col gap-1">
            {!ringkas && <p className="text-sm font-bold text-jp-hijau-tua">{jenis.judul}</p>}
            <p className="text-xs text-jp-hijau-sekunder">{keterangan.join(' · ')}</p>
            {rincian.length > 0 && (
              <ul className="list-disc pl-4 text-sm text-jp-hijau-tua">
                {rincian.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            {!ringkas && (
              <>
                <p className="text-sm text-jp-hijau-tua">
                  <span className="font-medium">Artinya: </span>
                  {jenis.arti}
                </p>
                <p className="text-sm text-jp-hijau-tua">
                  <span className="font-medium">Yang perlu dilakukan: </span>
                  {jenis.tindakan}
                </p>
              </>
            )}
            {m.payload && (
              <div>
                <button type="button" onClick={() => setMentah((v) => !v)} className="min-h-[32px] text-xs text-jp-hijau-tua underline">
                  {mentah ? 'Sembunyikan' : 'Lihat'} data mentah dari alat
                </button>
                {mentah && (
                  <pre className="mt-1 p-2 rounded-lg bg-jp-krem border border-jp-hijau-garis text-xs text-jp-hijau-tua whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
                    {m.payload}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
        {m.source === 'alert' &&
          (m.acknowledgedAt ? (
            <span className="inline-flex items-center gap-1 text-xs text-jp-hijau-sekunder shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Sudah ditangani
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onTandai(m.alertId)}
              disabled={ackId === m.alertId}
              className={`shrink-0 min-h-[44px] px-3 rounded-lg text-xs font-medium disabled:opacity-70 ${
                ringkas
                  ? 'border border-jp-hijau-tua text-jp-hijau-tua bg-jp-putih hover:bg-jp-hijau-muda'
                  : 'bg-jp-hijau-tua text-jp-krem'
              }`}
            >
              {ackId === m.alertId ? 'Memproses...' : 'Tandai sudah ditangani'}
            </button>
          ))}
      </div>
    </li>
  );
}
