import { useCallback, useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff, CheckCircle2, AlertTriangle } from 'lucide-react';
import ErrorState from '../../components/ErrorState';
import api from '../../services/api';
import { formatDateTime, formatNumber } from '../../utils/format';

const POLL_MS = 30_000;

// L14. Monitoring IoT -- `/dashboard/iot` (user-flow.md bagian 3.4 dan 5),
// `[#1]`: polling 30 detik sampai Pertanyaan #1 dijawab.
//
// Batch aktif untuk grafik/log dipilih dari `GET /batches?status=milling`
// (bukan `activeBatches` pada respons `GET /iot/status`, yang bentuknya
// tidak dirinci penuh di kontrak-api.md -- field itu diakhiri "..." di
// bagian 2.6, jadi bentuknya tidak pasti). `GET /batches` dengan filter
// status sudah terdokumentasi lengkap, jadi dipakai sebagai sumber daftar
// batch yang sedang digiling.
//
// "Test Koneksi Gateway": TIDAK dibangun -- tidak ada endpoint ping di
// kontrak-api.md, dan cakupannya belum diputuskan Fasa (T12,
// user-flow.md bagian 8.1). Dicatat di status.md, bukan ditebak di sini.
export default function MonitoringIot() {
  const [iotStatus, setIotStatus] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(() => {
    api
      .get('/iot/status')
      .then((response) => {
        setIotStatus(response.data?.data ?? null);
        setError(null);
        setStale(false);
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat status IoT.');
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

  if (error && !iotStatus) {
    return <ErrorState message={error} onRetry={load} />;
  }

  const devices = iotStatus?.devices ?? [];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-hijau-tua">
        Monitoring IoT
      </h1>

      {stale && (
        <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
          Data tidak terbarui -- koneksi bermasalah. Menampilkan data terakhir.
        </div>
      )}

      <div>
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">
          Perangkat ({devices.length})
        </h2>
        {devices.length === 0 && (
          <p className="text-sm text-jp-hijau-sekunder p-4 rounded-xl border border-dashed border-jp-hijau-garis">
            Belum ada perangkat terdaftar.
          </p>
        )}
        {devices.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {devices.map((d) => (
              <div
                key={d.deviceId}
                className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {d.online ? (
                    <Wifi className="w-5 h-5 text-jp-hijau-tua shrink-0" />
                  ) : (
                    <WifiOff className="w-5 h-5 text-jp-merah-tanah shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-jp-hijau-tua truncate">{d.label || d.deviceId}</p>
                    <p className="text-xs text-jp-hijau-sekunder">
                      {d.online ? 'Online' : d.lastSeenAt ? `Terakhir ${formatDateTime(d.lastSeenAt)}` : 'Belum pernah terlihat'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {iotStatus?.orphanReadings24h > 0 && (
          <p className="text-xs text-jp-hijau-sekunder mt-2">
            {iotStatus.orphanReadings24h} pembacaan sensor tanpa batch aktif dalam 24 jam terakhir.
          </p>
        )}
      </div>

      <ReadingsSection />

      <AlertsSection />
    </div>
  );
}

function ReadingsSection() {
  const [activeBatches, setActiveBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [metricDefs, setMetricDefs] = useState([]);
  const [metricKey, setMetricKey] = useState('');
  const [readings, setReadings] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    api
      .get('/batches', { params: { status: 'milling', limit: 20 } })
      .then((response) => {
        const items = response.data?.data?.items ?? [];
        setActiveBatches(items);
        if (items.length > 0) setSelectedBatchId(items[0].batchId);
      })
      .catch(() => {})
      .finally(() => setLoading(false));

    api
      .get('/metrics/definitions')
      .then((response) => {
        const defs = (response.data?.data ?? []).filter((m) => m.isActive);
        setMetricDefs(defs);
        if (defs.length > 0) setMetricKey(defs[0].key);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    if (!selectedBatchId) return;
    setError(null);
    Promise.all([
      api.get(`/iot/readings/${selectedBatchId}`, { params: { limit: 100 } }),
      api.get(`/iot/results/${selectedBatchId}`).catch(() => null),
    ])
      .then(([readingsRes, resultsRes]) => {
        setReadings(readingsRes.data?.data?.items ?? []);
        if (resultsRes) setResults(resultsRes.data?.data ?? []);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat pembacaan sensor.'));
  }, [selectedBatchId]);

  useEffect(() => {
    if (!selectedBatchId) return undefined;
    const timer = setTimeout(load, 0);
    function schedule() {
      timerRef.current = setTimeout(() => {
        if (!document.hidden) load();
        schedule();
      }, POLL_MS);
    }
    schedule();
    return () => {
      clearTimeout(timer);
      clearTimeout(timerRef.current);
    };
  }, [selectedBatchId, load]);

  const metricDef = metricDefs.find((m) => m.key === metricKey);
  const points = readings
    .map((r) => ({
      value: r.metrics?.[metricKey],
      isAnomaly: r.isAnomaly,
      at: r.recordedAt,
    }))
    .filter((p) => typeof p.value === 'number')
    .reverse();

  return (
    <div>
      <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">
        Pembacaan batch aktif
      </h2>

      {loading && (
        <div className="flex justify-center py-6">
          <div className="w-6 h-6 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && activeBatches.length === 0 && (
        <p className="text-sm text-jp-hijau-sekunder p-4 rounded-xl border border-dashed border-jp-hijau-garis">
          Tidak ada batch yang sedang digiling.
        </p>
      )}

      {!loading && activeBatches.length > 0 && (
        <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="flex-1 min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm"
            >
              {activeBatches.map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  #{b.tokenId} -- {b.riceVariety}
                </option>
              ))}
            </select>
            <select
              value={metricKey}
              onChange={(e) => setMetricKey(e.target.value)}
              className="flex-1 min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm"
            >
              {metricDefs.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label} ({m.unit})
                </option>
              ))}
            </select>
          </div>

          {error && <p className="text-jp-merah-tanah text-xs">{error}</p>}

          {points.length === 0 ? (
            <p className="text-sm text-jp-hijau-sekunder py-6 text-center">
              Belum ada pembacaan untuk metrik ini.
            </p>
          ) : (
            <MiniLineChart points={points} unit={metricDef?.unit} />
          )}

          <div className="max-h-56 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b border-jp-hijau-garis">
                  <th className="py-1.5 pr-2 font-medium text-jp-hijau-sekunder">Waktu</th>
                  <th className="py-1.5 pr-2 font-medium text-jp-hijau-sekunder">Nilai</th>
                  <th className="py-1.5 font-medium text-jp-hijau-sekunder">Status</th>
                </tr>
              </thead>
              <tbody>
                {readings.slice(0, 20).map((r) => (
                  <tr
                    key={r.id}
                    className={`border-b border-jp-hijau-garis last:border-0 ${r.isAnomaly ? 'bg-jp-amber-muda' : ''}`}
                  >
                    <td className="py-1.5 pr-2 text-jp-hijau-tua">{formatDateTime(r.recordedAt)}</td>
                    <td className="py-1.5 pr-2 text-jp-hijau-tua">
                      {typeof r.metrics?.[metricKey] === 'number' ? formatNumber(r.metrics[metricKey]) : '-'}
                    </td>
                    <td className="py-1.5 text-jp-hijau-tua">{r.isAnomaly ? 'Anomali' : 'Normal'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {results.length > 0 && (
            <div>
              <p className="text-xs font-medium text-jp-hijau-sekunder uppercase tracking-wide mb-1.5">
                Hasil pemeriksaan ({results.length})
              </p>
              <ul className="flex flex-col gap-1">
                {results.slice(0, 5).map((res) => (
                  <li key={res.id} className="text-xs text-jp-hijau-tua">
                    {formatDateTime(res.recordedAt)} -- {res.accepted ? 'Diterima' : 'Ditolak'}
                    {res.grainCount !== undefined && res.grainCount !== null && ` · ${res.grainCount} butir`}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Grafik SVG sederhana tanpa library (tidak ada chart library terpasang di
// Frontend/package.json -- menambah dependency baru untuk satu grafik garis
// dianggap tidak sepadan). Warna seri dari R13: seri 1 Hijau tua, titik
// anomali Amber, grid Hijau garis.
function MiniLineChart({ points, unit }) {
  const width = 600;
  const height = 160;
  const padding = 24;

  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const coords = points.map((p, i) => {
    const x = padding + (i / Math.max(points.length - 1, 1)) * (width - padding * 2);
    const y = height - padding - ((p.value - min) / range) * (height - padding * 2);
    return { x, y, isAnomaly: p.isAnomaly };
  });

  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40" role="img" aria-label="Grafik pembacaan sensor">
      {[0, 0.5, 1].map((f) => (
        <line
          key={f}
          x1={padding}
          x2={width - padding}
          y1={padding + f * (height - padding * 2)}
          y2={padding + f * (height - padding * 2)}
          stroke="var(--color-jp-hijau-garis)"
          strokeWidth="1"
        />
      ))}
      <path d={path} fill="none" stroke="var(--color-jp-hijau-tua)" strokeWidth="2" />
      {coords.map((c, i) => (
        <circle
          key={i}
          cx={c.x}
          cy={c.y}
          r={c.isAnomaly ? 3.5 : 2}
          fill={c.isAnomaly ? 'var(--color-jp-amber)' : 'var(--color-jp-hijau-tua)'}
        />
      ))}
      <text x={padding} y={14} fontSize="10" fill="var(--color-jp-hijau-sekunder)">
        {formatNumber(max)} {unit}
      </text>
      <text x={padding} y={height - 6} fontSize="10" fill="var(--color-jp-hijau-sekunder)">
        {formatNumber(min)} {unit}
      </text>
    </svg>
  );
}

function AlertsSection() {
  const [items, setItems] = useState(null);
  const [onlyUnack, setOnlyUnack] = useState(true);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [ackingId, setAckingId] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get('/alerts', { params: { page: 1, limit: 20, unacknowledged: onlyUnack || undefined } })
      .then((response) => setItems(response.data?.data?.items ?? []))
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat alert.'))
      .finally(() => setLoading(false));
  }, [onlyUnack]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleAck = async (id) => {
    setAckingId(id);
    try {
      await api.post(`/alerts/${id}/acknowledge`);
      setItems((prev) =>
        onlyUnack
          ? prev.filter((a) => a.id !== id)
          : prev.map((a) => (a.id === id ? { ...a, acknowledgedAt: new Date().toISOString() } : a))
      );
    } catch {
      // Pesan galat per-baris tidak ditampilkan terpisah -- cukup biarkan
      // tombol kembali aktif, operator bisa coba lagi.
    } finally {
      setAckingId(null);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide">Alert</h2>
        <label className="flex items-center gap-1.5 text-xs text-jp-hijau-tua">
          <input
            type="checkbox"
            checked={onlyUnack}
            onChange={(e) => setOnlyUnack(e.target.checked)}
            className="w-4 h-4 accent-jp-hijau-tua"
          />
          Hanya belum ditandai
        </label>
      </div>

      {loading && (
        <div className="flex justify-center py-6">
          <div className="w-6 h-6 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && items && items.length === 0 && (
        <p className="text-sm text-jp-hijau-sekunder p-4 rounded-xl border border-dashed border-jp-hijau-garis">
          Tidak ada alert{onlyUnack ? ' yang belum ditandai' : ''}.
        </p>
      )}

      {!loading && !error && items && items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((a) => (
            <li
              key={a.id}
              className={`rounded-xl border p-3 flex items-start justify-between gap-3 ${
                a.acknowledgedAt ? 'border-jp-hijau-garis bg-jp-krem' : 'border-jp-amber bg-jp-amber-muda'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-jp-hijau-tua shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm text-jp-hijau-tua">{a.message}</p>
                  <p className="text-xs text-jp-hijau-sekunder">
                    {a.tokenId ? `#${a.tokenId} · ` : ''}
                    {formatDateTime(a.createdAt)}
                  </p>
                </div>
              </div>
              {a.acknowledgedAt ? (
                <span className="inline-flex items-center gap-1 text-xs text-jp-hijau-sekunder shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ditandai
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => handleAck(a.id)}
                  disabled={ackingId === a.id}
                  className="shrink-0 min-h-[36px] px-3 rounded-lg bg-jp-hijau-tua text-jp-krem text-xs font-medium disabled:opacity-70"
                >
                  {ackingId === a.id ? 'Memproses...' : 'Tandai'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
