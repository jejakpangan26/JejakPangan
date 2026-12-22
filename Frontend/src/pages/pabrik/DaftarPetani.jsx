import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, ChevronLeft, ChevronRight, CheckCircle2, CircleDashed, UserPlus, UsersRound } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import Kartu from '../../components/ui/Kartu';
import Tombol from '../../components/ui/Tombol';
import { Pemuat, Kosong, Galat } from '../../components/ui/Keadaan';
import { kelasInput } from '../../components/ui/kelas';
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
    <PabrikLayout
      title="Petani"
      subjudul={meta?.total != null ? `${meta.total} petani${q || includeInactive ? ' cocok' : ' terdaftar'}` : undefined}
      aksi={
        <Tombol ke="/pabrik/petani/baru">
          <Plus aria-hidden="true" className="size-4" /> Tambah petani
        </Tombol>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search aria-hidden="true" className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-jp-abu-teks" />
            <label htmlFor="pabrik-cari-petani" className="sr-only">
              Cari petani
            </label>
            <input
              id="pabrik-cari-petani"
              type="search"
              value={q}
              onChange={handleQChange}
              placeholder="Cari nama, ID petani, atau desa"
              className={`${kelasInput()} pl-10`}
            />
          </div>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-jp-hijau-garis bg-jp-putih px-4 text-sm text-jp-tinta">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={handleIncludeInactiveChange}
              className="size-4 accent-jp-hijau-tua"
            />
            Tampilkan nonaktif
          </label>
        </div>

        {loading && <Pemuat teks="Memuat petani..." />}

        {!loading && error && <Galat pesan={error} onUlang={load} />}

        {!loading && !error && items && items.length === 0 && (
          <Kosong
            ikon={UsersRound}
            judul={q ? 'Tidak ada petani yang cocok' : 'Belum ada petani terdaftar'}
            aksi={
              !q && (
                <Tombol ke="/pabrik/petani/baru" varian="kedua">
                  <UserPlus aria-hidden="true" className="size-4" /> Daftarkan petani pertama
                </Tombol>
              )
            }
          >
            {q ? 'Coba kata kunci lain.' : 'Petani perlu didaftarkan sebelum batch berasnya bisa dicatat.'}
          </Kosong>
        )}

        {!loading && !error && items && items.length > 0 && (
          <Kartu padding="p-0" className="overflow-hidden">
            <ul className="divide-y divide-jp-hijau-garis/70">
              {items.map((farmer) => (
                <li key={farmer.farmerId}>
                  <Link
                    to={`/pabrik/petani/${farmer.farmerId}`}
                    className={`flex min-h-[72px] items-center gap-4 px-5 py-3 transition-colors hover:bg-jp-krem focus-visible:bg-jp-krem focus-visible:outline-none ${
                      !farmer.isActive ? 'opacity-60' : ''
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-jp-hijau-muda font-heading text-sm font-bold text-jp-hijau-tua"
                    >
                      {inisial(farmer.farmerName)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-jp-tinta">{farmer.farmerName}</p>
                      <p className="truncate text-sm text-jp-abu-teks">
                        {[farmer.villageName, farmer.farmerId].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      {farmer.consentRecorded ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-jp-hijau-muda px-2.5 py-0.5 text-xs font-medium text-jp-hijau-tua">
                          <CheckCircle2 aria-hidden="true" className="size-3.5" /> Setuju
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-jp-abu-garis px-2.5 py-0.5 text-xs font-medium text-jp-abu-teks">
                          <CircleDashed aria-hidden="true" className="size-3.5" /> Belum setuju
                        </span>
                      )}
                      {!farmer.isActive && <span className="text-xs font-medium text-jp-merah-tanah">Nonaktif</span>}
                    </div>
                    <ChevronRight aria-hidden="true" className="hidden size-5 shrink-0 text-jp-hijau-sekunder sm:block" />
                  </Link>
                </li>
              ))}
            </ul>
          </Kartu>
        )}

        {!loading && !error && meta && (meta.hasNext || meta.hasPrev) && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <Tombol varian="kedua" ukuran="kecil" disabled={!meta.hasPrev} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft aria-hidden="true" className="size-4" /> Sebelumnya
            </Tombol>
            <span className="text-sm text-jp-abu-teks">
              Halaman {meta.page} dari {meta.totalPages}
            </span>
            <Tombol varian="kedua" ukuran="kecil" disabled={!meta.hasNext} onClick={() => setPage((p) => p + 1)}>
              Berikutnya <ChevronRight aria-hidden="true" className="size-4" />
            </Tombol>
          </div>
        )}
      </div>
    </PabrikLayout>
  );
}

function inisial(nama) {
  return (nama ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((k) => k[0]?.toUpperCase() ?? '')
    .join('') || '?';
}
