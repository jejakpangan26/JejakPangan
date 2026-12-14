import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import {
  ArrowLeft,
  UploadCloud,
  Printer,
  Download,
  RefreshCw,
  Ban,
  CheckCircle2,
} from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import StatusPill from '../../components/pabrik/StatusPill';
import ErrorState from '../../components/ErrorState';
import SimulatedBadge from '../../components/SimulatedBadge';
import api, { getFieldErrors } from '../../services/api';
import { formatDate, formatDateTime, formatWeight, formatNumber } from '../../utils/format';
import { getQualityClassLabel, QUALITY_PARAM_FALLBACK, paramDefsUntuk } from '../../utils/qualityClass';

const POLL_MS = 10_000;
const POLLING_STATUSES = ['queued', 'milling', 'iot_complete'];
// Default `IOT_RESULT_TIMEOUT_SEC` (kontrak-api.md bagian 4 item 6 dan
// bagian 9, T2) -- nilai sesungguhnya tidak diekspos lewat API mana pun,
// jadi dipakai default dokumen. Cuma memengaruhi hitung mundur kosmetik;
// status sungguhan tetap dari polling GET /batches/:id.
const IOT_RESULT_TIMEOUT_SEC = 300;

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

// L09. Detail batch -- `/pabrik/batch/:batchId` (user-flow.md bagian 3.1.F/G
// dan bagian 5). `[#1]`: polling, bukan realtime, sampai Pertanyaan #1
// dijawab.
export default function DetailBatch() {
  const { batchId } = useParams();
  const location = useLocation();

  const [batch, setBatch] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [qualityParamDefs, setQualityParamDefs] = useState(QUALITY_PARAM_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(() => {
    Promise.all([
      api.get(`/batches/${batchId}`),
      api.get(`/batches/${batchId}/photos`).catch(() => null),
    ])
      .then(([batchRes, photosRes]) => {
        setBatch(batchRes.data?.data ?? null);
        if (photosRes) setPhotos(photosRes.data?.data ?? []);
        setError(null);
        setStale(false);
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat detail batch.');
        setStale(true);
      })
      .finally(() => setLoading(false));
  }, [batchId]);

  useEffect(() => {
    api
      .get('/reference')
      .then((response) => {
        const list = response.data?.data?.qualityParams;
        if (Array.isArray(list) && list.length > 0) setQualityParamDefs(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // setLoading(true) dan load() dipanggil lewat setTimeout (bukan langsung
    // di badan effect) supaya tidak melanggar react-hooks/set-state-in-effect.
    const timer = setTimeout(() => {
      setLoading(true);
      load();
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId]);

  useEffect(() => {
    if (!batch || !POLLING_STATUSES.includes(batch.status)) return undefined;

    function schedule() {
      timerRef.current = setTimeout(() => {
        if (!document.hidden) load();
        schedule();
      }, POLL_MS);
    }
    schedule();

    function onVisibilityChange() {
      if (!document.hidden) load();
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch?.status, load]);

  if (loading) {
    return (
      <PabrikLayout title="Detail Batch">
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      </PabrikLayout>
    );
  }

  if (error && !batch) {
    return (
      <PabrikLayout title="Detail Batch">
        <ErrorState message={error} onRetry={load} />
      </PabrikLayout>
    );
  }

  if (!batch) return null;

  const actions = batch.availableActions ?? [];
  const justCreated = location.state?.justCreated;

  return (
    <PabrikLayout title={`Batch #${batch.tokenId}`}>
      <Link to="/pabrik/batch" className="inline-flex items-center gap-1.5 text-sm text-jp-hijau-tua underline mb-4">
        <ArrowLeft className="w-4 h-4" /> Kembali ke daftar batch
      </Link>

      {justCreated && (
        <div className="mb-4 p-3 bg-jp-hijau-muda border border-jp-hijau-garis rounded-lg text-jp-hijau-tua text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          Batch berhasil didaftarkan. {location.state?.started ? 'Langsung digiling.' : 'Masuk antrean.'}
        </div>
      )}

      {stale && (
        <div className="mb-4 p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
          Data tidak terbarui -- koneksi bermasalah. Menampilkan data terakhir.
        </div>
      )}

      <div className="flex flex-col gap-4">
        <Section>
          <div className="flex items-center gap-2 flex-wrap mb-3">
            <h1 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-hijau-tua">
              #{batch.tokenId}
            </h1>
            <StatusPill status={batch.status} label={batch.statusLabel} />
            {batch.chain?.simulated && <SimulatedBadge />}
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
              value={batch.farmer ? `${batch.farmer.farmerName ?? '(nama tersembunyi)'}` : '-'}
            />
            <InfoRow label="Desa" value={batch.farmer?.villageName ?? '-'} />
            {batch.notes && <InfoRow label="Catatan" value={batch.notes} full />}
            {batch.millName && <InfoRow label="Nama penggilingan" value={batch.millName} />}
            {batch.partnerBatchNo && <InfoRow label="Nomor batch mitra" value={batch.partnerBatchNo} />}
          </dl>
        </Section>

        {batch.status === 'milling' && batch.timestamps?.finishRequestedAt && (
          <FinishCountdown finishRequestedAt={batch.timestamps.finishRequestedAt} />
        )}

        <QualitySection
          batch={batch}
          actions={actions}
          paramDefs={qualityParamDefs}
          onSaved={load}
        />

        <PhotosSection batchId={batch.batchId} photos={photos} actions={actions} onUploaded={load} />

        <BlockchainSection batch={batch} actions={actions} onCommitted={load} />

        {actions.includes('printQr') && batch.qr && <QrSection batch={batch} />}

        <HistorySection history={batch.history} />

        <ActionsFooter batch={batch} actions={actions} onChanged={load} />
      </div>
    </PabrikLayout>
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

function FinishCountdown({ finishRequestedAt }) {
  // `now` tidak diseed dari Date.now() saat render (impure) -- diisi null
  // dulu, lalu lewat setInterval (async, bukan sinkron di badan effect).
  const [now, setNow] = useState(null);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const deadline = new Date(finishRequestedAt).getTime() + IOT_RESULT_TIMEOUT_SEC * 1000;
  const remainingMs = now === null ? null : Math.max(0, deadline - now);
  const minutes = remainingMs === null ? null : Math.floor(remainingMs / 60000);
  const seconds = remainingMs === null ? null : Math.floor((remainingMs % 60000) / 1000);

  return (
    <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
      Menunggu hasil akhir IoT. Batch akan difinalisasi otomatis
      {remainingMs === null
        ? '...'
        : remainingMs > 0
          ? ` dalam maks. ${minutes}:${String(seconds).padStart(2, '0')}`
          : ' sebentar lagi'}
      . Tidak perlu menekan apa pun lagi.
    </div>
  );
}

function QualitySection({ batch, actions, paramDefs, onSaved }) {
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
      // field berawalan "metrics.") dulu disimpan diam-diam, sehingga tombol
      // terlihat tidak berbuat apa-apa. Sekarang dipetakan ke kolomnya atau
      // ditampilkan sebagai pesan umum.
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
    <Section>
      <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Mutu</h2>
      <p className="text-jp-hijau-tua mb-3">
        Kelas mutu: <span className="font-medium">{getQualityClassLabel(batch.quality?.qualityClass)}</span>
        {batch.quality?.iotDataFlag === false && batch.quality?.qualityClass === null && (
          <span className="block text-xs text-jp-hijau-sekunder mt-0.5">
            Difinalisasi tanpa data IoT lengkap (timeout).
          </span>
        )}
      </p>

      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm mb-3">
        {tampil.map((p) => (
          <div key={p.key}>
            <dt className="text-xs text-jp-hijau-sekunder">{p.label}</dt>
            <dd className="text-jp-hijau-tua">
              {params[p.key] !== undefined && params[p.key] !== null
                ? `${formatNumber(params[p.key], p.decimals ?? 2)} ${p.unit}`
                : '-'}
              {sources[p.key] && (
                <span className="text-xs text-jp-hijau-sekunder"> ({sources[p.key]})</span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {canInput && (
        <form onSubmit={handleSubmit} className="border-t border-jp-hijau-garis pt-3 mt-1">
          <p className="text-sm font-medium text-jp-hijau-tua mb-2">Isi parameter yang belum masuk</p>
          {generalError && (
            <div className="mb-3 p-2.5 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-xs">
              {generalError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {paramDefs
              .filter((p) => missingKeys.includes(p.key))
              .map((p) => (
                <div key={p.key} className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-jp-hijau-tua">
                    {p.label} ({p.unit})
                  </label>
                  <input
                    type="number"
                    step={p.decimals === 0 ? 1 : 'any'}
                    min={p.decimals === 0 ? 1 : undefined}
                    inputMode={p.decimals === 0 ? 'numeric' : 'decimal'}
                    value={values[p.key] ?? ''}
                    onChange={handleChange(p.key)}
                    className={`min-h-[40px] px-3 rounded-lg border bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none ${
                      errors[p.key]
                        ? 'border-jp-merah-tanah'
                        : 'border-jp-hijau-garis focus:border-jp-amber'
                    }`}
                  />
                  {errors[p.key] && <p className="text-jp-merah-tanah text-xs">{errors[p.key]}</p>}
                </div>
              ))}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="mt-3 min-h-[40px] px-4 rounded-lg bg-jp-amber text-jp-hijau-tua font-medium text-sm hover:opacity-90 disabled:opacity-70 transition-all"
          >
            {saving ? 'Menyimpan...' : 'Simpan parameter'}
          </button>
        </form>
      )}
    </Section>
  );
}

function PhotosSection({ batchId, photos, actions, onUploaded }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = null;
    if (files.length === 0) return;

    setError('');
    setUploading(true);
    const fd = new FormData();
    files.forEach((f) => fd.append('photos', f));
    try {
      await api.post(`/batches/${batchId}/photos`, fd);
      onUploaded();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
    }
  };

  if (photos.length === 0 && !actions.includes('uploadPhotos')) return null;

  return (
    <Section>
      <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Foto kemasan</h2>
      {photos.length > 0 && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 mb-3">
          {photos.map((p) => (
            <a key={p.cid} href={p.url} target="_blank" rel="noreferrer" className="block aspect-square">
              <img src={p.url} alt="" className="w-full h-full object-cover rounded-lg border border-jp-hijau-garis" />
            </a>
          ))}
        </div>
      )}
      {actions.includes('uploadPhotos') && (
        <>
          {error && <p className="text-jp-merah-tanah text-xs mb-2">{error}</p>}
          <label className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-jp-hijau-garis text-jp-hijau-tua text-sm font-medium cursor-pointer hover:bg-jp-hijau-muda transition-colors">
            <UploadCloud className="w-4 h-4" />
            {uploading ? 'Mengunggah...' : 'Tambah foto'}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={uploading}
              onChange={handleFiles}
            />
          </label>
        </>
      )}
    </Section>
  );
}

function BlockchainSection({ batch, actions, onCommitted }) {
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState('');

  const lastCommitFailed = (batch.history ?? [])
    .filter((h) => h.eventType === 'commit_failed')
    .slice(-1)[0];

  const handleCommit = async () => {
    setError('');
    setCommitting(true);
    try {
      await api.post(`/batches/${batch.batchId}/commit`);
      onCommitted();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal mencatat ke blockchain.');
    } finally {
      setCommitting(false);
    }
  };

  return (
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

      {(batch.chain?.lastCommitError || lastCommitFailed) && (
        <div className="mt-2 p-2.5 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-xs">
          Percobaan terakhir gagal: {batch.chain?.lastCommitError || lastCommitFailed?.payload?.message || 'Lihat riwayat.'}
        </div>
      )}

      {actions.includes('commit') && (
        <div className="mt-3">
          {error && <p className="text-jp-merah-tanah text-xs mb-2">{error}</p>}
          <button
            type="button"
            onClick={handleCommit}
            disabled={committing}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg bg-jp-amber text-jp-hijau-tua font-medium text-sm hover:opacity-90 disabled:opacity-70 transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${committing ? 'animate-spin' : ''}`} />
            {committing ? 'Mencoba...' : 'Coba lagi pencatatan blockchain'}
          </button>
        </div>
      )}
    </Section>
  );
}

function QrSection({ batch }) {
  return (
    <Section>
      <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">QR & Label</h2>
      <div className="flex flex-col items-center gap-3">
        <img
          src={batch.qr.pngUrl}
          alt={`QR batch #${batch.tokenId}`}
          className="w-40 h-40 border border-jp-hijau-garis rounded-lg bg-jp-krem p-2"
        />
        <div className="flex gap-2">
          <a
            href={`${batch.qr.pngUrl}&download=true&sizeCm=5`}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg border border-jp-hijau-tua text-jp-hijau-tua text-sm font-medium hover:bg-jp-hijau-muda transition-colors"
          >
            <Download className="w-4 h-4" /> Unduh PNG
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-jp-hijau-tua text-jp-krem text-sm font-medium hover:opacity-90 transition-all"
          >
            <Printer className="w-4 h-4" /> Cetak label
          </button>
        </div>
      </div>
    </Section>
  );
}

function HistorySection({ history }) {
  if (!history || history.length === 0) return null;
  return (
    <Section>
      <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-3">Riwayat</h2>
      <ol className="flex flex-col gap-3">
        {[...history].reverse().map((event) => (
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
    </Section>
  );
}

function ActionsFooter({ batch, actions, onChanged }) {
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canCancel = actions.includes('cancel');
  const canFinish = actions.includes('finishMilling');

  if (!canCancel && !canFinish) return null;

  const handleFinish = async () => {
    setError('');
    setBusy(true);
    try {
      await api.post(`/batches/${batch.batchId}/milling/finish`);
      onChanged();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal memproses "Giling Selesai".');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (e) => {
    e.preventDefault();
    if (reason.trim().length < 3 || reason.trim().length > 500) {
      setReasonError('Alasan harus 3 sampai 500 karakter');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await api.post(`/batches/${batch.batchId}/cancel`, { reason: reason.trim() });
      setShowCancelDialog(false);
      setReason('');
      onChanged();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal membatalkan batch.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section>
      {error && (
        <div className="mb-3 p-2.5 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm">
          {error}
        </div>
      )}

      {!showCancelDialog && (
        <div className="flex flex-col sm:flex-row gap-2">
          {canFinish && (
            <button
              type="button"
              onClick={handleFinish}
              disabled={busy}
              className="flex-1 min-h-[44px] rounded-lg bg-jp-hijau-tua text-jp-krem font-medium text-sm hover:opacity-90 disabled:opacity-70 transition-all"
            >
              {busy ? 'Memproses...' : 'Giling Selesai'}
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              onClick={() => setShowCancelDialog(true)}
              disabled={busy}
              className="flex-1 min-h-[44px] rounded-lg bg-jp-merah-tanah text-jp-krem font-medium text-sm hover:opacity-90 disabled:opacity-70 transition-all inline-flex items-center justify-center gap-2"
            >
              <Ban className="w-4 h-4" /> Batalkan batch
            </button>
          )}
        </div>
      )}

      {showCancelDialog && (
        <form onSubmit={handleCancel} className="flex flex-col gap-2">
          <label htmlFor="batal-alasan" className="text-sm font-medium text-jp-hijau-tua">Alasan pembatalan</label>
          <textarea
            id="batal-alasan"
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError('');
            }}
            maxLength={500}
            placeholder="Minimal 3 karakter"
            className={`w-full px-4 py-2.5 rounded-lg border bg-jp-krem text-jp-hijau-tua focus:outline-none ${
              reasonError ? 'border-jp-merah-tanah' : 'border-jp-hijau-garis focus:border-jp-amber'
            }`}
          />
          {reasonError && <p className="text-jp-merah-tanah text-xs">{reasonError}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCancelDialog(false);
                setReason('');
                setReasonError('');
              }}
              className="flex-1 min-h-[44px] rounded-lg border border-jp-hijau-garis text-jp-hijau-tua font-medium text-sm"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 min-h-[44px] rounded-lg bg-jp-merah-tanah text-jp-krem font-medium text-sm disabled:opacity-70"
            >
              {busy ? 'Memproses...' : 'Konfirmasi pembatalan'}
            </button>
          </div>
        </form>
      )}
    </Section>
  );
}

function shorten(hash) {
  if (!hash || hash.length < 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}
