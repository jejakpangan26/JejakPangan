import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, FileDown } from 'lucide-react';
import StatusPill from '../../components/pabrik/StatusPill';
import ErrorState from '../../components/ErrorState';
import SimulatedBadge from '../../components/SimulatedBadge';
import api from '../../services/api';
import { formatDate, formatDateTime, formatWeight, formatNumber } from '../../utils/format';
import { getQualityClassLabel, QUALITY_PARAM_FALLBACK } from '../../utils/qualityClass';

const EVENT_LABEL = {
  created: 'Batch dibuat',
  queued: 'Masuk antrean',
  milling_started: 'Mulai digiling',
  milling_finish_requested: '"Giling Selesai" ditekan',
  iot_result: 'Hasil sensor diterima',
  quality_input: 'Parameter mutu diisi manual',
  graded: 'Kelas mutu ditentukan',
  milling_finished: 'Giling selesai',
  metadata_pinned: 'Metadata disimpan ke IPFS',
  hashed: 'Data di-hash',
  committed: 'Tercatat di blockchain',
  commit_failed: 'Pencatatan blockchain gagal',
  handoff: 'Serah terima ke distributor',
  rejected: 'Batch ditolak',
  cancelled: 'Batch dibatalkan',
};

// L13 (detail) -- `/dashboard/batch/:batchId`, usulan (user-flow.md bagian
// 5 menyebut "Detail memakai komponen L09 dalam mode baca", tapi tidak ada
// route detail terdaftar untuk admin sebelum sesi ini -- ditambahkan di
// App.jsx). File terpisah dari pabrik/DetailBatch.jsx (bukan reuse
// internal-nya, komponen di sana tidak diekspor) supaya modul tetap
// terpisah, sama seperti L05 yang hanya reuse StatusPill/ErrorState lintas
// modul, bukan seluruh halaman.
//
// Admin Sistem hanya baca di sini (T13, keputusan.md bagian 4) -- tidak ada
// tombol aksi (batalkan, Giling Selesai, isi mutu, coba lagi commit, unggah
// foto) sama sekali, walau availableActions dari API bisa saja memuatnya
// (backend mengizinkan role admin pada endpoint yang sama). Aksi yang
// tersedia di sini hanya baca: buka explorer, unduh JSON batch (dirakit
// FE dari respons GET /batches/:id -- tidak ada endpoint unduh CSV per
// batch, kontrak-api.md bagian 2.5 / user-flow.md L13).
export default function DetailBatchAdmin() {
  const { batchId } = useParams();

  const [batch, setBatch] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.get(`/batches/${batchId}`),
      api.get(`/batches/${batchId}/photos`).catch(() => null),
    ])
      .then(([batchRes, photosRes]) => {
        setBatch(batchRes.data?.data ?? null);
        if (photosRes) setPhotos(photosRes.data?.data ?? []);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat detail batch.'))
      .finally(() => setLoading(false));
  }, [batchId]);

  useEffect(() => {
    // Dipanggil lewat setTimeout (bukan langsung di badan effect) supaya
    // tidak melanggar react-hooks/set-state-in-effect -- load() men-set
    // state secara sinkron di awal fungsinya. Pola sama dengan
    // pabrik/DetailBatch.jsx (Chat 4).
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(batch, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jejakpangan-batch-${batch.tokenId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !batch) {
    return <ErrorState message={error} onRetry={load} />;
  }

  if (!batch) return null;

  const params = batch.quality?.params ?? {};
  const sources = batch.quality?.sources ?? {};

  return (
    <div className="flex flex-col gap-4">
      <Link to="/dashboard/batch" className="inline-flex items-center gap-1.5 text-sm text-jp-hijau-tua underline">
        <ArrowLeft className="w-4 h-4" /> Kembali ke manajemen batch
      </Link>

      <Section>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-hijau-tua">
              #{batch.tokenId}
            </h1>
            <StatusPill status={batch.status} label={batch.statusLabel} />
            {batch.chain?.simulated && <SimulatedBadge />}
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-jp-hijau-tua text-jp-hijau-tua text-sm font-medium hover:bg-jp-hijau-muda transition-colors"
          >
            <FileDown className="w-4 h-4" /> Unduh JSON
          </button>
        </div>

        {batch.rejection && (
          <div className="mb-3 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
            <p className="font-medium">{batch.rejection.sourceLabel}</p>
            {batch.rejection.reason && <p className="mt-0.5">{batch.rejection.reason}</p>}
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <InfoRow label="Varietas" value={batch.riceVariety} />
          <InfoRow label="Tanggal panen" value={formatDate(batch.harvestDate)} />
          <InfoRow label="Berat input" value={formatWeight(batch.weightKg)} />
          <InfoRow label="Berat hasil IoT" value={formatWeight(batch.iotWeightKg)} />
          <InfoRow label="Ukuran kemasan" value={batch.packageSizeKg ? `${batch.packageSizeKg} kg` : '-'} />
          <InfoRow label="Jumlah kemasan" value={batch.unitCount ?? '-'} />
          <InfoRow
            label="Petani"
            value={batch.farmer ? `${batch.farmer.farmerName ?? '(nama tersembunyi)'} (${batch.farmerId ?? '-'})` : batch.farmerId ?? '-'}
          />
          <InfoRow label="Desa" value={batch.farmer?.villageName ?? '-'} />
          {batch.notes && <InfoRow label="Catatan" value={batch.notes} full />}
          {batch.millName && <InfoRow label="Nama penggilingan" value={batch.millName} />}
          {batch.partnerBatchNo && <InfoRow label="Nomor batch mitra" value={batch.partnerBatchNo} />}
        </dl>
      </Section>

      <Section>
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Mutu</h2>
        <p className="text-jp-hijau-tua mb-3">
          Kelas mutu: <span className="font-medium">{getQualityClassLabel(batch.quality?.qualityClass)}</span>
        </p>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm">
          {QUALITY_PARAM_FALLBACK.map((p) => (
            <div key={p.key}>
              <dt className="text-xs text-jp-hijau-sekunder">{p.label}</dt>
              <dd className="text-jp-hijau-tua">
                {params[p.key] !== undefined && params[p.key] !== null
                  ? `${formatNumber(params[p.key], p.decimals)} ${p.unit}`
                  : '-'}
                {sources[p.key] && <span className="text-xs text-jp-hijau-sekunder"> ({sources[p.key]})</span>}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      {photos.length > 0 && (
        <Section>
          <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Foto kemasan</h2>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {photos.map((p) => (
              <a key={p.cid} href={p.url} target="_blank" rel="noreferrer" className="block aspect-square">
                <img src={p.url} alt="" className="w-full h-full object-cover rounded-lg border border-jp-hijau-garis" />
              </a>
            ))}
          </div>
        </Section>
      )}

      <Section>
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Blockchain</h2>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm mb-1">
          <InfoRow label="Jaringan" value={batch.chain?.network} />
          <InfoRow label="Hash transaksi" value={batch.chain?.txHash ? shorten(batch.chain.txHash) : '-'} />
        </dl>
        {batch.chain?.explorerUrl && (
          <a
            href={batch.chain.explorerUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-block text-sm text-jp-hijau-tua underline"
          >
            Lihat di explorer
          </a>
        )}
      </Section>

      <Section>
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Riwayat</h2>
        {!batch.history || batch.history.length === 0 ? (
          <p className="text-sm text-jp-hijau-sekunder">Belum ada riwayat.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {[...batch.history].reverse().map((event, i) => (
              <li key={i} className="flex gap-3">
                <div className="w-2 h-2 mt-1.5 rounded-full bg-jp-hijau-tua shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm text-jp-hijau-tua">{EVENT_LABEL[event.eventType] ?? event.eventType}</p>
                  <p className="text-xs text-jp-hijau-sekunder">
                    {formatDateTime(event.createdAt)}
                    {event.actorName ? ` · ${event.actorName}` : ''}
                  </p>
                  {event.explorerUrl && (
                    <a href={event.explorerUrl} target="_blank" rel="noreferrer" className="text-xs text-jp-hijau-tua underline">
                      Lihat transaksi
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
}

function Section({ children }) {
  return <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4">{children}</div>;
}

function InfoRow({ label, value, full }) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <dt className="text-xs text-jp-hijau-sekunder">{label}</dt>
      <dd className="text-jp-hijau-tua">{value || '-'}</dd>
    </div>
  );
}

function shorten(hash) {
  if (!hash || hash.length < 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}
