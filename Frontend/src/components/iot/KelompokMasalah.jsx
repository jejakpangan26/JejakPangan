import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Info, XCircle } from 'lucide-react';
import Tombol from '../ui/Tombol';
import { formatDateTime } from '../../utils/format';
import { LABEL_TINGKAT, hitungPerTingkat, masalahAktif, relatif, rincianMasalah, sebutNamaAlat } from '../../utils/iotMonitor';

// Daftar masalah/alert berkelompok (Laporan QA, QA-02): alert sejenis digabung
// jadi satu baris yang bisa dibuka, dengan tingkat Kritis/Peringatan/Info.
// Dipakai Monitoring IoT (admin) dan layar alert Admin Pabrik.
//
// labelBatch(masalah): teks batch di keterangan tiap kejadian. Bawaannya ID
// token global; Admin Pabrik memakai nomor batch miliknya (utils/nomorBatch).
// sebutAlat: menulis nama alat di baris kelompok, untuk layar berisi banyak alat.

const NADA_TINGKAT = { bermasalah: 'merah', perhatian: 'kuning', info: 'biru' };

const labelBatchBawaan = (m) => (m.tokenId ? `Batch #${m.tokenId}` : null);

// Ringkasan jumlah per tingkat di atas daftar, mis. "1 Kritis, 2 Peringatan".
export function RingkasTingkat({ daftar }) {
  const perTingkat = hitungPerTingkat(daftar);
  const ada = ['bermasalah', 'perhatian', 'info'].filter((t) => perTingkat[t]);
  return (
    <p className="mb-2 text-sm text-jp-abu-teks">
      {ada.map((t, i) => (
        <span key={t}>
          {i > 0 && ', '}
          <span className={t === 'bermasalah' ? 'font-bold text-jp-merah-tanah' : 'font-bold text-jp-tinta'}>
            {perTingkat[t]} {LABEL_TINGKAT[t]}
          </span>
        </span>
      ))}
    </p>
  );
}

function IkonTingkat({ nada, className }) {
  if (nada === 'merah') return <XCircle aria-hidden="true" className={`${className} text-jp-merah-tanah`} />;
  if (nada === 'biru') return <Info aria-hidden="true" className={`${className} text-jp-biru`} />;
  if (nada === 'abu') return <CheckCircle2 aria-hidden="true" className={`${className} text-jp-abu-teks`} />;
  return <AlertTriangle aria-hidden="true" className={`${className} text-jp-amber-teks`} />;
}

export function DaftarGrupMasalah({ children }) {
  return <ul className="divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">{children}</ul>;
}

export function GrupMasalah({ grup, defs, now, onTandai, onTandaiBanyak, ackId, sebutAlat = false, labelBatch = labelBatchBawaan }) {
  const [buka, setBuka] = useState(false);
  const { jenis, item } = grup;
  const belum = item.filter((m) => (m.source === 'alert' ? !m.acknowledgedAt : masalahAktif(m, now)));
  const nada = belum.length === 0 ? 'abu' : NADA_TINGKAT[grup.tingkat];
  const alertBelum = belum.filter((m) => m.source === 'alert' && m.alertId).map((m) => m.alertId);
  const namaAlat = sebutAlat ? sebutNamaAlat(item) : '';
  const idIsi = `grup-${grup.kunci.replace(/[^a-z0-9]/gi, '-')}`;

  return (
    <li>
      <button
        type="button"
        aria-expanded={buka}
        aria-controls={idIsi}
        onClick={() => setBuka((v) => !v)}
        className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left hover:bg-jp-putih focus-visible:outline-2 focus-visible:outline-jp-amber"
      >
        <IkonTingkat nada={nada} className="size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-jp-tinta">
            {jenis.judul}
            {item.length > 1 && <span className="font-normal text-jp-abu-teks"> ({item.length} kali)</span>}
          </span>
          <span className="block text-sm text-jp-abu-teks">
            {LABEL_TINGKAT[grup.tingkat]}
            {namaAlat && `, ${namaAlat}`}, terakhir {relatif(grup.terbaru, now)}
            {belum.length < item.length ? `, ${item.length - belum.length} sudah ditangani` : ''}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-jp-abu-teks transition-transform ${buka ? 'rotate-180' : ''}`} />
      </button>

      {buka && (
        <div id={idIsi} className="flex flex-col gap-3 pb-4 pl-8 text-sm text-jp-tinta">
          <p className="max-w-prose">{jenis.arti}</p>
          <p className="max-w-prose">
            <span className="font-bold">Yang perlu dilakukan: </span>
            {jenis.tindakan}
          </p>
          {alertBelum.length > 1 && (
            <Tombol ukuran="kecil" onClick={() => onTandaiBanyak(alertBelum)} disabled={ackId !== null} className="self-start">
              {ackId === 'banyak' ? 'Memproses...' : `Tandai semua sudah ditangani (${alertBelum.length})`}
            </Tombol>
          )}
          <ul className="divide-y divide-jp-hijau-garis border-t border-jp-hijau-garis">
            {item.map((m) => (
              <Kejadian key={m.id} masalah={m} defs={defs} now={now} onTandai={onTandai} ackId={ackId} labelBatch={labelBatch} />
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

// Satu kejadian di dalam kelompok yang dibuka.
function Kejadian({ masalah: m, defs, now, onTandai, ackId, labelBatch }) {
  const [mentah, setMentah] = useState(false);
  const rincian = rincianMasalah(m, defs);
  const keterangan = [
    `${relatif(m.at, now)} (${formatDateTime(m.at)})`,
    m.deviceId ? `alat ${m.deviceId}` : null,
    labelBatch(m),
  ].filter(Boolean);

  return (
    <li className="flex flex-col gap-x-6 gap-y-2 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className="text-jp-abu-teks">{keterangan.join(', ')}</p>
        {rincian.map((r) => (
          <p key={r}>{r}</p>
        ))}
        {m.payload && (
          <>
            <button type="button" onClick={() => setMentah((v) => !v)} className="min-h-[44px] text-jp-hijau-tua underline underline-offset-4">
              {mentah ? 'Sembunyikan' : 'Lihat'} data mentah dari alat
            </button>
            {mentah && (
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-all rounded-md bg-jp-hijau-muda p-2 text-xs">{m.payload}</pre>
            )}
          </>
        )}
      </div>
      {m.source === 'alert' &&
        (m.acknowledgedAt ? (
          <span className="shrink-0 text-jp-abu-teks">Sudah ditangani</span>
        ) : (
          <Tombol varian="kedua" ukuran="kecil" onClick={() => onTandai(m.alertId)} disabled={ackId === m.alertId} className="shrink-0 self-start">
            {ackId === m.alertId ? 'Memproses...' : 'Tandai sudah ditangani'}
          </Tombol>
        ))}
    </li>
  );
}
