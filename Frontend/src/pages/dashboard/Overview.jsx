import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Cpu, Bell, Search, ChevronLeft, ChevronRight, FileDown, X } from 'lucide-react';
import StatusPill from '../../components/pabrik/StatusPill';
import SimulatedBadge from '../../components/SimulatedBadge';
import ErrorState from '../../components/ErrorState';
import api from '../../services/api';
import { formatDate } from '../../utils/format';
import { STATUS_LABEL } from '../../utils/batchStatus';
import { ringkasSemua } from '../../utils/iotMonitor';

const POLL_MS = 30_000;

// 7 status v1.2 persis urutan `GET /reports/summary` (`batch.byStatus`,
// kontrak-api.md bagian 2.5) -- kunci camelCase di respons dipetakan ke
// status snake_case dipakai utils/batchStatus.js. Semua 7 SELALU dirender,
// termasuk yang bernilai 0 (instruksi sesi poin 1) -- bukan daftar
// kondisional.
const SUMMARY_STATUS_KEYS = [
  ['draft', 'draft'],
  ['queued', 'queued'],
  ['milling', 'milling'],
  ['iotComplete', 'iot_complete'],
  ['onChainMinted', 'on_chain_minted'],
  ['distributed', 'distributed'],
  ['rejected', 'rejected'],
];

const REJECTED_BY_LABEL = {
  quality: 'Mutu',
  distributor: 'Distributor',
  cancelled: 'Dibatalkan',
};

// L12. Ringkasan admin -- `/dashboard` (user-flow.md bagian 3.4 dan 5),
// `[#1]`: polling 30 detik sampai Pertanyaan #1 dijawab.
export default function Overview() {
  const [summary, setSummary] = useState(null);
  const [iotStatus, setIotStatus] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(() => {
    Promise.all([api.get('/reports/summary'), api.get('/iot/monitor').catch(() => null)])
      .then(([summaryRes, iotRes]) => {
        setSummary(summaryRes.data?.data ?? null);
        if (iotRes) setIotStatus(iotRes.data?.data ?? null);
        setError(null);
        setStale(false);
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat ringkasan.');
        setStale(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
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
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !summary) {
    return <ErrorState message={error} onRetry={load} />;
  }

  const batch = summary?.batch ?? { total: 0, byStatus: {}, rejectedBy: {} };
  const scan = summary?.scan ?? {};
  const alerts = summary?.alerts ?? {};
  // Ringkasan yang sama dengan halaman Monitoring Alat IoT (utils/iotMonitor.js).
  const alatIot = ringkasSemua(iotStatus?.devices ?? [], iotStatus?.problems ?? []);
  const adaMasalahAlat = alatIot.bermasalah + alatIot.perluDicek > 0;

  const scanPct =
    scan.yesterday ? Math.round(((scan.today - scan.yesterday) / scan.yesterday) * 100) : null;

  return (
    <div className="flex flex-col gap-5">
      {stale && (
        <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
          Data tidak terbarui -- koneksi bermasalah. Menampilkan data terakhir.
        </div>
      )}

      <div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <SummaryCard label="Total batch" value={batch.total ?? 0} big />
          <SummaryCard
            label="Pemindaian hari ini"
            value={scan.today ?? 0}
            sub={
              scanPct === null
                ? scan.yesterday === 0
                  ? 'Tidak ada data kemarin'
                  : undefined
                : `${scanPct >= 0 ? '+' : ''}${scanPct}% dari kemarin`
            }
          />
          <SummaryCard label="Terverifikasi" value={scan.verified ?? 0} sub={`${scan.batchesScanned ?? 0} batch dipindai`} />
          <Link to="/dashboard/iot" className="block">
            <SummaryCard
              label="Alert belum ditandai"
              value={alerts.unacknowledged ?? 0}
              tone={alerts.unacknowledged > 0 ? 'warn' : undefined}
              icon={alerts.unacknowledged > 0 ? Bell : undefined}
            />
          </Link>
        </div>
      </div>

      <div>
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">
          Batch per status
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SUMMARY_STATUS_KEYS.map(([summaryKey, status]) => (
            <div
              key={status}
              className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-3 flex items-center justify-between gap-2"
            >
              <StatusPill status={status} label={STATUS_LABEL[status]} />
              <span className="text-lg font-bold text-jp-hijau-tua shrink-0">
                {batch.byStatus?.[summaryKey] ?? 0}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">
          Rincian penolakan
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(REJECTED_BY_LABEL).map(([key, label]) => (
            <div key={key} className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-3 text-center">
              <p className="text-lg font-bold text-jp-merah-tanah">{batch.rejectedBy?.[key] ?? 0}</p>
              <p className="text-xs text-jp-hijau-sekunder">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {adaMasalahAlat ? (
            <AlertTriangle className={`w-5 h-5 ${alatIot.bermasalah ? 'text-jp-merah-tanah' : 'text-jp-hijau-tua'}`} />
          ) : (
            <Cpu className="w-5 h-5 text-jp-hijau-tua" />
          )}
          <div>
            <p className="text-sm font-medium text-jp-hijau-tua">
              Alat IoT: {alatIot.total} alat
              {adaMasalahAlat
                ? ` · ${alatIot.bermasalah} bermasalah · ${alatIot.perluDicek} perlu dicek`
                : alatIot.total
                  ? ' · tidak ada masalah'
                  : ''}
            </p>
            <p className="text-xs text-jp-hijau-sekunder">{alatIot.aktifHariIni} alat mengirim data hari ini</p>
          </div>
        </div>
        <Link to="/dashboard/iot" className="text-sm text-jp-hijau-tua underline shrink-0">
          Detail
        </Link>
      </div>

      <RecentBatchesTable />

      <ExportSection />
    </div>
  );
}

function SummaryCard({ label, value, sub, big, tone, icon: Icon }) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        tone === 'warn' ? 'border-jp-amber bg-jp-amber-muda' : 'border-jp-hijau-garis bg-jp-krem'
      }`}
    >
      <div className="flex items-center gap-1.5">
        {Icon && <Icon className="w-4 h-4 text-jp-hijau-tua" />}
        <p className={`font-bold text-jp-hijau-tua ${big ? 'text-3xl' : 'text-2xl'}`}>{value}</p>
      </div>
      <p className="text-xs text-jp-hijau-sekunder mt-0.5">{label}</p>
      {sub && <p className="text-[11px] text-jp-hijau-sekunder mt-0.5">{sub}</p>}
    </div>
  );
}

function RecentBatchesTable() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get('/batches', {
        params: { page, limit: 10, status: status || undefined, q: q || undefined },
      })
      .then((response) => {
        const data = response.data?.data ?? {};
        setItems(data.items ?? []);
        setMeta(data.meta ?? null);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat batch terbaru.'))
      .finally(() => setLoading(false));
  }, [page, status, q]);

  useEffect(() => {
    const timer = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide">Batch terbaru</h2>
        <Link to="/dashboard/batch" className="text-sm text-jp-hijau-tua underline shrink-0">
          Lihat semua
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-jp-hijau-sekunder absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Cari catatan atau nomor batch mitra"
            className="w-full min-h-[40px] pl-9 pr-4 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm"
        >
          <option value="">Semua status</option>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="flex justify-center py-8">
          <div className="w-6 h-6 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && items && items.length === 0 && (
        <p className="text-center text-jp-hijau-sekunder py-8 text-sm">Tidak ada batch yang cocok.</p>
      )}

      {!loading && !error && items && items.length > 0 && (
        <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-jp-hijau-garis text-left">
                <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Batch</th>
                <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder hidden sm:table-cell">Varietas</th>
                <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Status</th>
                <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder hidden sm:table-cell">Panen</th>
              </tr>
            </thead>
            <tbody>
              {items.map((b) => (
                <tr key={b.batchId} className="border-b border-jp-hijau-garis last:border-0 hover:bg-jp-hijau-muda">
                  <td className="px-3 py-2">
                    <Link to={`/dashboard/batch/${b.batchId}`} className="text-jp-hijau-tua underline font-medium">
                      #{b.tokenId}
                    </Link>
                    {b.chain?.simulated && <SimulatedBadge />}
                  </td>
                  <td className="px-3 py-2 text-jp-hijau-tua hidden sm:table-cell">{b.riceVariety}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={b.status} label={b.statusLabel} />
                  </td>
                  <td className="px-3 py-2 text-jp-hijau-tua hidden sm:table-cell">{formatDate(b.harvestDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && meta && (meta.hasNext || meta.hasPrev) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={!meta.hasPrev}
            onClick={() => setPage((p) => p - 1)}
            className="min-h-[40px] px-3 flex items-center gap-1 rounded-lg border border-jp-hijau-garis text-jp-hijau-tua text-sm disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" /> Sebelumnya
          </button>
          <span className="text-sm text-jp-hijau-sekunder">
            Halaman {meta.page} dari {meta.totalPages}
          </span>
          <button
            type="button"
            disabled={!meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[40px] px-3 flex items-center gap-1 rounded-lg border border-jp-hijau-garis text-jp-hijau-tua text-sm disabled:opacity-40"
          >
            Berikutnya <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

const REPORT_TYPES = [
  { value: 'monthly', label: 'Laporan Bulanan Batch', endpoint: '/reports/monthly', fileBase: 'jejakpangan-batch' },
  { value: 'rejections', label: 'Laporan Penolakan', endpoint: '/reports/rejections', fileBase: 'jejakpangan-penolakan' },
];

// Dua jenis laporan (instruksi sesi poin 1, T15/`GET /reports/rejections`
// ditutup di user-flow.md bagian 8.2). CSV dan JSON sama-sama diunduh
// sebagai file (bukan ditampilkan inline) -- konsisten dengan nama file
// yang sudah ditentukan backend untuk CSV (kontrak-api.md bagian 2.5).
function ExportSection() {
  const [open, setOpen] = useState(false);
  const [reportType, setReportType] = useState('monthly');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [format, setFormat] = useState('csv');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleExport = async (e) => {
    e.preventDefault();
    setError('');
    const report = REPORT_TYPES.find((r) => r.value === reportType);
    setBusy(true);
    try {
      const response = await api.get(report.endpoint, {
        params: { month, format },
        responseType: 'blob',
      });
      const blob = response.data;
      const extension = format === 'csv' ? 'csv' : 'json';
      const filename = `${report.fileBase}-${month}.${extension}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setOpen(false);
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal mengunduh laporan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-jp-amber text-jp-hijau-tua font-medium text-sm hover:opacity-90 transition-all"
      >
        <FileDown className="w-4 h-4" /> Export laporan
      </button>

      {open && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-jp-hijau-tua/40 p-4">
          <div className="w-full sm:max-w-sm rounded-xl bg-jp-krem border border-jp-hijau-garis p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-['Stack_Sans_Headline'] font-bold text-jp-hijau-tua">Export laporan</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="text-jp-hijau-sekunder">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExport} className="flex flex-col gap-3">
              {error && (
                <div className="p-2.5 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-xs">
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-jp-hijau-tua">Jenis laporan</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua"
                >
                  {REPORT_TYPES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-jp-hijau-tua">Bulan</label>
                <input
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  required
                  className="w-full min-h-[44px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-jp-hijau-tua">Format</label>
                <div className="flex gap-2">
                  {['csv', 'json'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormat(f)}
                      className={`flex-1 min-h-[40px] rounded-lg border text-sm font-medium uppercase transition-colors ${
                        format === f
                          ? 'bg-jp-hijau-tua text-jp-krem border-jp-hijau-tua'
                          : 'border-jp-hijau-garis text-jp-hijau-tua'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="mt-1 w-full min-h-[44px] rounded-lg bg-jp-hijau-tua text-jp-krem font-medium disabled:opacity-70"
              >
                {busy ? 'Mengunduh...' : 'Unduh'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
