import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react';
import useAuthStore from '../../store/useAuthStore';
import { keluar } from '../../services/sesi';
import StatusPill from '../../components/pabrik/StatusPill';
import ErrorState from '../../components/ErrorState';
import SimulatedBadge from '../../components/SimulatedBadge';
import api from '../../services/api';
import DialogKonfirmasi from '../../components/ui/DialogKonfirmasi';
import { formatDate, formatWeight } from '../../utils/format';
import { labelJenis } from '../../utils/mesin';

// Tab per status (user-flow.md L05: "tab per status"). GET /batches sudah
// dibatasi server untuk role distributor ke on_chain_minted/distributed/
// rejected sumber distributor (T5, ditutup) -- tab di sini cuma memecah
// tampilan, bukan filter kepemilikan. "Semua" memanggil tanpa parameter
// status sama sekali.
const TABS = [
  { value: '', label: 'Semua' },
  { value: 'on_chain_minted', label: 'Tercatat' },
  { value: 'distributed', label: 'Diterima' },
  { value: 'rejected', label: 'Ditolak' },
];

// L05. Daftar batch distributor -- `/distributor` (usulan, status: diusulkan
// belum disetujui -- user-flow.md L05 dan T5). Jalur cadangan bila QR tidak
// terbaca; setiap baris mengarah ke L03/L04 (/v/:kode) untuk
// menindaklanjuti. T5: semua distributor melihat batch yang sama, tidak
// difilter per akun -- tidak ada kolom kepemilikan di kontrak.
export default function DaftarBatch() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    api
      .get('/batches', { params: { page, limit: 20, status: status || undefined } })
      .then((response) => {
        const data = response.data?.data ?? {};
        setItems(data.items ?? []);
        setMeta(data.meta ?? null);
      })
      .catch((err) => {
        if (err.response?.status === 403) {
          setForbidden(true);
        } else {
          setError(err.friendlyMessage || 'Gagal memuat daftar batch.');
        }
      })
      .finally(() => setLoading(false));
  }, [page, status]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  // Keluar selalu dikonfirmasi dulu (keputusan Hans, 22 Desember 2026).
  const [tanyaKeluar, setTanyaKeluar] = useState(false);
  const handleLogout = () => {
    keluar();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-jp-krem">
      <header className="sticky top-0 z-30 bg-jp-krem border-b border-jp-hijau-garis">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-['Stack_Sans_Headline'] font-bold text-lg text-jp-hijau-tua truncate">
              Daftar Batch
            </p>
            {user?.name && <p className="text-xs text-jp-hijau-sekunder truncate">{user.name}</p>}
          </div>
          <button
            type="button"
            onClick={() => setTanyaKeluar(true)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-jp-hijau-sekunder hover:bg-jp-hijau-muda transition-colors"
            aria-label="Keluar"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <DialogKonfirmasi
        terbuka={tanyaKeluar}
        judul="Yakin ingin keluar?"
        onYa={handleLogout}
        onBatal={() => setTanyaKeluar(false)}
      >
        Sesi Anda diakhiri. Untuk masuk lagi, Anda perlu memasukkan nomor HP dan PIN.
      </DialogKonfirmasi>

      <main className="max-w-2xl mx-auto px-4 py-5 flex flex-col gap-4">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatus(tab.value);
                setPage(1);
              }}
              className={`shrink-0 min-h-[40px] px-4 rounded-lg text-sm font-medium transition-colors ${
                status === tab.value
                  ? 'bg-jp-hijau-tua text-jp-krem'
                  : 'border border-jp-hijau-garis text-jp-hijau-tua hover:bg-jp-hijau-muda'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {forbidden && (
          <ErrorState message="Akun Anda tidak berhak melihat daftar batch ini." onRetry={load} />
        )}

        {!forbidden && loading && (
          <div className="flex justify-center py-10">
            <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {!forbidden && !loading && error && <ErrorState message={error} onRetry={load} />}

        {!forbidden && !loading && !error && items && items.length === 0 && (
          <p className="text-center text-jp-hijau-sekunder py-10">Belum ada batch di kelompok ini.</p>
        )}

        {!forbidden && !loading && !error && items && items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {items.map((batch) => (
              <li key={batch.batchId}>
                <Link
                  to={batch.qr?.code ? `/v/${batch.qr.code}` : `/verify/${batch.tokenId}`}
                  className="block rounded-xl border border-jp-hijau-garis bg-jp-krem p-4 hover:bg-jp-hijau-muda transition-colors"
                >
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <p className="font-medium text-jp-hijau-tua">#{batch.tokenId}</p>
                    <StatusPill status={batch.status} label={batch.statusLabel} />
                    {batch.chain?.simulated && <SimulatedBadge />}
                  </div>
                  <p className="text-sm text-jp-hijau-sekunder">
                    {labelJenis(batch)} · {batch.riceVariety} · {formatDate(batch.harvestDate)} · {formatWeight(batch.weightKg)}
                  </p>
                  {batch.rejection && (
                    <p className="text-xs text-jp-merah-tanah mt-1">{batch.rejection.sourceLabel}</p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}

        {!forbidden && !loading && !error && meta && (meta.hasNext || meta.hasPrev) && (
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={!meta.hasPrev}
              onClick={() => setPage((p) => p - 1)}
              className="min-h-[44px] px-4 flex items-center gap-1 rounded-lg border border-jp-hijau-garis text-jp-hijau-tua text-sm disabled:opacity-40 disabled:cursor-not-allowed"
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
              className="min-h-[44px] px-4 flex items-center gap-1 rounded-lg border border-jp-hijau-garis text-jp-hijau-tua text-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Berikutnya <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
