import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import KotakCari from '../../components/ui/KotakCari';
import NavigasiHalaman from '../../components/ui/NavigasiHalaman';
import Tombol from '../../components/ui/Tombol';
import { Pemuat, Kosong, Galat } from '../../components/ui/Keadaan';
import api from '../../services/api';

// Kolom daftar di layar lebar, dipakai baris judul dan baris petani.
const KOLOM = 'md:grid md:grid-cols-[minmax(0,1.4fr)_10rem_minmax(0,1fr)_minmax(0,1fr)] md:items-baseline md:gap-4';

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
          <KotakCari label="Cari petani" value={q} onChange={handleQChange} placeholder="Cari nama, ID petani, atau desa" className="flex-1" />
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-jp-tinta">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={handleIncludeInactiveChange}
              className="size-4 accent-jp-hijau-tua"
            />
            Tampilkan nonaktif
          </label>
        </div>

        {loading && !items && <Pemuat teks="Memuat petani..." />}

        {!loading && error && <Galat pesan={error} onUlang={load} />}

        {!loading && !error && items && items.length === 0 && (
          <Kosong
            judul={q ? 'Tidak ada petani yang cocok' : 'Belum ada petani terdaftar'}
            aksi={
              !q && (
                <Tombol ke="/pabrik/petani/baru" varian="kedua">
                  Daftarkan petani pertama
                </Tombol>
              )
            }
          >
            {q ? 'Coba kata kunci lain.' : 'Petani perlu didaftarkan sebelum batch berasnya bisa dicatat.'}
          </Kosong>
        )}

        {!error && items && items.length > 0 && (
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <div
              aria-hidden="true"
              className={`hidden border-b border-t border-jp-hijau-garis border-t-jp-hijau-tua py-2.5 text-xs font-medium text-jp-abu-teks ${KOLOM}`}
            >
              <span>Nama</span>
              <span>ID petani</span>
              <span>Desa</span>
              <span>Nama tampil ke pembeli</span>
            </div>
            <ul className="divide-y divide-jp-hijau-garis border-b border-t border-jp-hijau-garis border-t-jp-hijau-tua md:border-t-0">
              {items.map((farmer) => (
                <li key={farmer.farmerId}>
                  <Link
                    to={`/pabrik/petani/${farmer.farmerId}`}
                    className={`block min-h-[48px] py-3 text-sm text-jp-tinta transition-colors hover:bg-jp-putih focus-visible:outline-2 focus-visible:outline-jp-amber ${KOLOM}`}
                  >
                    <span className="block min-w-0">
                      <span className={`font-bold underline-offset-4 md:underline ${farmer.isActive ? 'text-jp-hijau-tua' : 'text-jp-abu-teks'}`}>
                        {farmer.farmerName}
                      </span>
                      {!farmer.isActive && <span className="block text-xs font-medium text-jp-merah-tanah">Nonaktif</span>}
                    </span>
                    <span className="block text-jp-abu-teks">{farmer.farmerId}</span>
                    <span className="block min-w-0">{farmer.villageName || <span className="text-jp-abu-teks">Desa belum diisi</span>}</span>
                    <span className={farmer.consentRecorded ? 'hidden md:block' : 'block font-medium text-jp-amber-teks'}>
                      {farmer.consentRecorded ? 'Setuju' : 'Belum setuju'}
                      <span className="md:hidden"> namanya ditampilkan</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!loading && !error && <NavigasiHalaman meta={meta} onPindah={setPage} />}
      </div>
    </PabrikLayout>
  );
}
