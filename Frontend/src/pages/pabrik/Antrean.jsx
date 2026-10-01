import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Wifi, WifiOff, Bell, ChevronRight } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import StatusPill from '../../components/pabrik/StatusPill';
import ErrorState from '../../components/ErrorState';
import SimulatedBadge from '../../components/SimulatedBadge';
import api from '../../services/api';
import { formatDateTime, formatWeight } from '../../utils/format';

const POLL_MS = 10_000;

// L06. Antrean giling -- `/pabrik` (user-flow.md bagian 3.1.E dan bagian 5,
// `[#1]`: mekanisme realtime belum dijawab, dipakai polling sampai
// Pertanyaan #1 dijawab). `GET /iot/status` dipanggil di interval yang sama
// hanya untuk hitungan alert belum ditandai (`unacknowledgedAlerts`) --
// GET /alerts tidak dipanggil terpisah karena tidak ada UI acknowledge di
// layar ini (itu L14). Gateway online/lastSeenAt dibaca dari `device` pada
// respons GET /milling/queue sendiri, jadi tidak perlu panggilan tambahan
// untuk itu.
export default function Antrean() {
  const [queue, setQueue] = useState(null);
  const [unacknowledgedAlerts, setUnacknowledgedAlerts] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(() => {
    Promise.all([api.get('/milling/queue'), api.get('/iot/status').catch(() => null)])
      .then(([queueRes, iotRes]) => {
        setQueue(queueRes.data?.data ?? null);
        if (iotRes) setUnacknowledgedAlerts(iotRes.data?.data?.unacknowledgedAlerts ?? null);
        setError(null);
        setStale(false);
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat antrean.');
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
      <PabrikLayout title="Antrean Giling">
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      </PabrikLayout>
    );
  }

  if (error && !queue) {
    return (
      <PabrikLayout title="Antrean Giling">
        <ErrorState message={error} onRetry={load} />
      </PabrikLayout>
    );
  }

  const { device, active, queued } = queue ?? {};

  return (
    <PabrikLayout title="Antrean Giling">
      <div className="flex flex-col gap-4">
        {stale && (
          <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
            Data tidak terbarui -- koneksi bermasalah. Menampilkan data terakhir.
          </div>
        )}

        <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {device?.online ? (
              <Wifi className="w-5 h-5 text-jp-hijau-tua" />
            ) : (
              <WifiOff className="w-5 h-5 text-jp-merah-tanah" />
            )}
            <div>
              <p className="text-sm font-medium text-jp-hijau-tua">
                {device?.online ? 'Gateway online' : 'Gateway offline'}
              </p>
              {!device?.online && device?.lastSeenAt && (
                <p className="text-xs text-jp-hijau-sekunder">
                  Terakhir terlihat {formatDateTime(device.lastSeenAt)}
                </p>
              )}
            </div>
          </div>
          {unacknowledgedAlerts !== null && unacknowledgedAlerts > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-jp-merah-tanah">
              <Bell className="w-4 h-4" /> {unacknowledgedAlerts} alert
            </span>
          )}
        </div>

        <div>
          <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">
            Sedang digiling
          </h2>
          {!active && (
            <p className="text-jp-hijau-sekunder text-sm p-4 rounded-xl border border-dashed border-jp-hijau-garis">
              Tidak ada batch yang sedang digiling.
            </p>
          )}
          {active && (
            <Link
              to={`/pabrik/batch/${active.batchId}`}
              className="block rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 hover:bg-jp-hijau-muda transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-medium text-jp-hijau-tua">#{active.tokenId}</p>
                    <StatusPill status={active.status} />
                    {active.chain?.simulated && <SimulatedBadge />}
                  </div>
                  <p className="text-sm text-jp-hijau-sekunder">
                    {active.riceVariety} · {formatWeight(active.weightKg)}
                  </p>
                  <p className="text-xs text-jp-hijau-sekunder mt-1">
                    {active.readingsCount ?? 0} pembacaan sensor
                    {active.lastReadingAt ? ` · terakhir ${formatDateTime(active.lastReadingAt)}` : ''}
                  </p>
                  {active.instruction && (
                    <p className="text-sm text-jp-hijau-tua mt-2 bg-jp-amber-muda rounded-md px-2.5 py-1.5 inline-block">
                      {active.instruction}
                    </p>
                  )}
                </div>
                <ChevronRight className="w-5 h-5 text-jp-hijau-sekunder shrink-0" />
              </div>
            </Link>
          )}
        </div>

        <div>
          <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">
            Antrean ({queued?.length ?? 0})
          </h2>
          {(!queued || queued.length === 0) && (
            <p className="text-jp-hijau-sekunder text-sm p-4 rounded-xl border border-dashed border-jp-hijau-garis">
              Tidak ada batch di antrean.
            </p>
          )}
          {queued && queued.length > 0 && (
            <ul className="flex flex-col gap-2">
              {queued.map((batch) => (
                <li key={batch.batchId}>
                  <Link
                    to={`/pabrik/batch/${batch.batchId}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-jp-hijau-garis bg-jp-krem p-3.5 hover:bg-jp-hijau-muda transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 shrink-0 rounded-full bg-jp-hijau-muda text-jp-hijau-tua text-xs font-bold flex items-center justify-center">
                        {batch.queuePosition ?? '-'}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-jp-hijau-tua">#{batch.tokenId}</p>
                        <p className="text-xs text-jp-hijau-sekunder">
                          {batch.riceVariety} · {formatWeight(batch.weightKg)}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-jp-hijau-sekunder shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </PabrikLayout>
  );
}
