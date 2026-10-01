import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, ChevronLeft, ChevronRight, CheckCircle2, CircleDashed } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import ErrorState from '../../components/ErrorState';
import api from '../../services/api';

// L10. Daftar petani -- `/pabrik/petani`. Endpoint: GET /farmers
// (user-flow.md bagian 3.1.C dan bagian 5).
export default function DaftarPetani() {
  const [q, setQ] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get('/farmers', {
        params: {
          q: q || undefined,
          includeInactive: includeInactive || undefined,
          page,
          limit: 20,
        },
      })
      .then((response) => {
        const data = response.data?.data ?? {};
        setItems(data.items ?? []);
        setMeta(data.meta ?? null);
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat daftar petani.');
      })
      .finally(() => setLoading(false));
  }, [q, includeInactive, page]);

  useEffect(() => {
    // Debounce pencarian -- setiap ketikan tidak langsung memanggil API.
    const timer = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, includeInactive, page]);

  // Reset ke halaman 1 dipicu langsung dari handler perubahan filter
  // (bukan effect terpisah yang mereset state berdasarkan state lain --
  // react-hooks/set-state-in-effect).
  const handleQChange = (e) => {
    setQ(e.target.value);
    setPage(1);
  };
  const handleIncludeInactiveChange = (e) => {
    setIncludeInactive(e.target.checked);
    setPage(1);
  };

  return (
    <PabrikLayout title="Daftar Petani">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-hijau-tua">
            Petani terdaftar
          </h1>
          <Link
            to="/pabrik/petani/baru"
            className="min-h-[44px] px-4 flex items-center gap-1.5 rounded-lg bg-jp-hijau-tua text-jp-krem font-medium text-sm hover:opacity-90 active:scale-[0.98] transition-all shrink-0"
          >
            <Plus className="w-4 h-4" /> Tambah
          </Link>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-jp-hijau-sekunder absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={handleQChange}
              placeholder="Cari nama, ID petani, atau desa"
              className="w-full min-h-[44px] pl-9 pr-4 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber transition-colors"
            />
          </div>
          <label className="flex items-center gap-2 px-3 min-h-[44px] rounded-lg border border-jp-hijau-garis text-sm text-jp-hijau-tua cursor-pointer">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={handleIncludeInactiveChange}
              className="w-4 h-4 accent-jp-hijau-tua"
            />
            Tampilkan nonaktif
          </label>
        </div>

        {loading && (
          <div className="flex justify-center py-10">
            <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {!loading && error && <ErrorState message={error} onRetry={load} />}

        {!loading && !error && items && items.length === 0 && (
          <p className="text-center text-jp-hijau-sekunder py-10">
            {q ? 'Tidak ada petani yang cocok dengan pencarian.' : 'Belum ada petani terdaftar.'}
          </p>
        )}

        {!loading && !error && items && items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {items.map((farmer) => (
              <li key={farmer.farmerId}>
                <Link
                  to={`/pabrik/petani/${farmer.farmerId}`}
                  className={`block rounded-xl border border-jp-hijau-garis bg-jp-krem px-4 py-3 hover:bg-jp-hijau-muda transition-colors ${
                    !farmer.isActive ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-jp-hijau-tua truncate">{farmer.farmerName}</p>
                      <p className="text-xs text-jp-hijau-sekunder">{farmer.farmerId}</p>
                      {(farmer.villageName || farmer.regionCode) && (
                        <p className="text-xs text-jp-hijau-sekunder mt-0.5">
                          {[farmer.villageName, farmer.regionCode].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {farmer.consentRecorded ? (
                        <span className="inline-flex items-center gap-1 text-xs text-jp-hijau-tua">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Setuju
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-jp-hijau-sekunder">
                          <CircleDashed className="w-3.5 h-3.5" /> Belum setuju
                        </span>
                      )}
                      {!farmer.isActive && (
                        <span className="text-xs text-jp-merah-tanah">Nonaktif</span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {!loading && !error && meta && (meta.hasNext || meta.hasPrev) && (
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
      </div>
    </PabrikLayout>
  );
}
