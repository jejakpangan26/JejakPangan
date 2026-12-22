import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileDown, Flame } from 'lucide-react';
import StatusPill from '../../components/pabrik/StatusPill';
import ErrorState from '../../components/ErrorState';
import SimulatedBadge from '../../components/SimulatedBadge';
import QrBatch from '../../components/QrBatch';
import api from '../../services/api';
import { formatDate, formatDateTime, formatWeight, formatNumber } from '../../utils/format';
import { keteranganOperator, penggilinganBatch } from '../../utils/nomorBatch';
import { getQualityClassLabel, QUALITY_PARAM_FALLBACK, paramDefsUntuk } from '../../utils/qualityClass';
import { dinilaiSni, labelJenis } from '../../utils/mesin';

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
  burned: 'Batch di-burn (dibatalkan permanen)',
};

// L13 (detail) -- `/admin/batch/:batchId`, usulan (user-flow.md bagian
// 5 menyebut "Detail memakai komponen L09 dalam mode baca", tapi tidak ada
// route detail terdaftar untuk admin sebelum sesi ini -- ditambahkan di
// App.jsx). File terpisah dari pabrik/DetailBatch.jsx (bukan reuse
// internal-nya, komponen di sana tidak diekspor) supaya modul tetap
// terpisah, sama seperti L05 yang hanya reuse StatusPill/ErrorState lintas
// modul, bukan seluruh halaman.
//
// Admin Sistem hanya baca di sini (keputusan FE) -- tidak ada
// tombol aksi (batalkan, Giling Selesai, isi mutu, coba lagi commit, unggah
// foto) sama sekali, walau availableActions dari API bisa saja memuatnya
// (backend mengizinkan role admin pada endpoint yang sama). Aksi yang
// tersedia di sini hanya baca: buka explorer, unduh JSON batch (dirakit
// FE dari respons GET /batches/:id -- tidak ada endpoint unduh CSV per
// batch, kontrak-api.md bagian 2.5 / user-flow.md L13).
//
// Tambahan 1 Des 2026 (permintaan Aryabima): admin bisa melihat dan mengunduh
// QR setiap batch yang tercatat, dan mem-burn batch tercatat yang belum
// diterima distributor (mis. batch uji gladi). Burn adalah satu-satunya aksi
// tulis di halaman ini dan dikunci dengan konfirmasi ketik ulang nomor batch.
export default function DetailBatchAdmin() {
  const { batchId } = useParams();

  const [batch, setBatch] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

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
      <Link to="/admin/batch" className="inline-flex items-center gap-1.5 text-sm text-jp-hijau-tua underline">
        <ArrowLeft className="w-4 h-4" /> Kembali ke manajemen batch
      </Link>

      <Section>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-heading text-[26px] font-bold leading-tight tracking-[-0.02em] text-jp-tinta sm:text-[32px]">
              #{batch.tokenId}
            </h1>
            <StatusPill status={batch.status} label={batch.statusLabel} />
            {batch.chain?.simulated && <SimulatedBadge />}
            <p className="w-full text-sm text-jp-hijau-sekunder">
              Penggilingan: <span className="font-medium text-jp-hijau-tua">{penggilinganBatch(batch) ?? 'belum diisi'}</span>
              {' · '}Operator: <span className="font-medium text-jp-hijau-tua">{keteranganOperator(batch) ?? 'tidak tercatat'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-jp-hijau-tua text-jp-hijau-tua text-sm font-medium hover:bg-jp-hijau-muda transition-colors"
          >
            <FileDown className="w-4 h-4" /> Unduh JSON
          </button>
        </div>

        {notice && (
          <div className="mb-3 flex items-start gap-2 p-3 bg-jp-hijau-muda border border-jp-hijau-garis rounded-lg text-jp-hijau-tua text-sm">
            <CheckCircle2 aria-hidden="true" className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {batch.rejection && (
          <div className="mb-3 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
            <p className="font-medium">{batch.rejection.sourceLabel}</p>
            {batch.rejection.reason && <p className="mt-0.5">{batch.rejection.reason}</p>}
          </div>
        )}

        {batch.burn && (
          <div className="mb-3 p-3 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
            <p className="font-medium">Di-burn {formatDateTime(batch.burn.burnedAt)}</p>
            {batch.burn.reason && <p className="mt-0.5">Alasan: {batch.burn.reason}</p>}
            <p className="mt-0.5">
              Token dikirim ke alamat mati, batch tidak berlaku, dan tidak muncul di daftar, ringkasan, maupun laporan.
            </p>
            {batch.burn.explorerUrl && (
              <a href={batch.burn.explorerUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block underline">
                Lihat transaksi burn
              </a>
            )}
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <InfoRow label="Jenis beras" value={labelJenis(batch)} />
          <InfoRow label="Mesin" value={batch.machine?.label ?? '-'} />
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
          Kelas mutu: <span className="font-medium">{getQualityClassLabel(batch.quality?.qualityClass, dinilaiSni(batch))}</span>
        </p>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm">
          {paramDefsUntuk(QUALITY_PARAM_FALLBACK, params).map((p) => (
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

      {batch.qr && (
        <Section>
          <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">QR & label</h2>
          <QrBatch batch={batch} />
        </Section>
      )}

      {batch.availableActions?.includes('burn') && (
        <BurnPanel
          batch={batch}
          onSelesai={(baru, pesan) => {
            if (baru) setBatch(baru);
            setNotice(pesan || `Batch #${batch.tokenId} sudah di-burn.`);
          }}
        />
      )}

      <Section>
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Riwayat</h2>
        {!batch.history || batch.history.length === 0 ? (
          <p className="text-sm text-jp-hijau-sekunder">Belum ada riwayat.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {[...batch.history].reverse().map((event) => (
              <li key={`${event.eventType}-${event.createdAt}`} className="flex gap-3">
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

// Burn: token batch dikirim ke alamat mati 0x...dEaD dan batch hilang dari
// sistem (Backend services/burn.js). Tidak bisa dibatalkan, jadi butuh alasan,
// ketik ulang nomor batch, dan centang pernyataan.
function BurnPanel({ batch, onSelesai }) {
  const [buka, setBuka] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [paham, setPaham] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState('');

  const siap = alasan.trim().length >= 3 && konfirmasi.trim() === String(batch.tokenId) && paham && !mengirim;

  const kirim = async (e) => {
    e.preventDefault();
    if (!siap) return;
    setMengirim(true);
    setGalat('');
    try {
      // Menunggu transaksi terkonfirmasi di blockchain: bisa lebih lama dari
      // batas 30 detik bawaan klien API.
      const res = await api.post(
        `/batches/${batch.batchId}/burn`,
        { reason: alasan.trim(), confirmTokenId: Number(konfirmasi.trim()) },
        { timeout: 150_000 }
      );
      onSelesai(res.data?.data ?? null, res.data?.message);
    } catch (err) {
      setGalat(err.friendlyMessage || 'Burn gagal. Coba lagi beberapa saat.');
    } finally {
      setMengirim(false);
    }
  };

  return (
    <div className="rounded-xl border border-jp-merah-tanah bg-jp-krem p-4">
      <h2 className="text-sm font-bold text-jp-merah-tanah uppercase tracking-wide mb-2">Burn batch</h2>
      <p className="text-sm text-jp-hijau-tua">
        Untuk batch yang tidak boleh beredar walau sudah tercatat, misalnya batch uji. Seluruh {batch.unitCount ?? ''} unit
        token dikirim ke alamat mati, QR-nya tidak berlaku lagi, halaman verifikasi menampilkan &quot;DIBATALKAN&quot;, dan
        batch hilang dari daftar, ringkasan, dan laporan. Catatan mint di blockchain tetap ada karena blockchain tidak bisa
        dihapus.
      </p>

      {!buka ? (
        <button
          type="button"
          onClick={() => setBuka(true)}
          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-jp-merah-tanah px-4 text-sm font-medium text-jp-merah-tanah hover:bg-jp-merah-muda"
        >
          <Flame aria-hidden="true" className="w-4 h-4" /> Burn batch ini...
        </button>
      ) : (
        <form onSubmit={kirim} className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="alasan-burn" className="block text-xs font-bold text-jp-hijau-tua mb-1">
              Alasan (hanya terlihat oleh admin)
            </label>
            <textarea
              id="alasan-burn"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="mis. Batch uji gladi, data sensor dummy"
              className="w-full px-3 py-2 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber"
            />
          </div>
          <div>
            <label htmlFor="konfirmasi-burn" className="block text-xs font-bold text-jp-hijau-tua mb-1">
              Ketik <span className="font-mono">{batch.tokenId}</span> untuk konfirmasi
            </label>
            <input
              id="konfirmasi-burn"
              inputMode="numeric"
              autoComplete="off"
              value={konfirmasi}
              onChange={(e) => setKonfirmasi(e.target.value)}
              className="w-40 min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber"
            />
          </div>
          <label className="flex items-start gap-2 text-sm text-jp-hijau-tua">
            <input type="checkbox" checked={paham} onChange={(e) => setPaham(e.target.checked)} className="mt-1" />
            Saya paham burn tidak bisa dibatalkan.
          </label>
          {galat && <p className="text-sm text-jp-merah-tanah">{galat}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!siap}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-jp-merah-tanah px-4 text-sm font-bold text-jp-krem hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Flame aria-hidden="true" className="w-4 h-4" />
              {mengirim ? 'Mencatat burn di blockchain...' : `Burn batch #${batch.tokenId}`}
            </button>
            <button
              type="button"
              disabled={mengirim}
              onClick={() => {
                setBuka(false);
                setGalat('');
              }}
              className="min-h-[40px] px-4 rounded-lg text-sm text-jp-hijau-sekunder underline disabled:opacity-50"
            >
              Batal
            </button>
          </div>
        </form>
      )}
    </div>
  );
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
