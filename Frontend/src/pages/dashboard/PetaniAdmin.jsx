import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, UsersRound } from 'lucide-react';
import api from '../../services/api';
import { Pemuat, Kosong, Galat } from '../../components/ui/Keadaan';
import { formatDateTime } from '../../utils/format';

// Petani -- `/admin/petani`. Admin JejakPangan melihat data petani dari semua
// Admin Pabrik beserta operator yang mendatanya (keputusan Hans, 22 Desember
// 2026). Hanya baca: data petani dibuat dan diubah Admin Pabrik tanpa perlu
// persetujuan admin.
export default function PetaniAdmin() {
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [galat, setGalat] = useState(null);
  const [memuat, setMemuat] = useState(true);

  const muat = useCallback(() => {
    setMemuat(true);
    setGalat(null);
    api
      .get('/farmers', { params: { page, limit: 20, includeInactive: 'true', q: cari.trim() || undefined } })
      .then((r) => {
        setItems(r.data?.data?.items ?? []);
        setMeta(r.data?.data?.meta ?? null);
      })
      .catch((err) => setGalat(err.friendlyMessage || 'Gagal memuat data petani.'))
      .finally(() => setMemuat(false));
  }, [page, cari]);

  useEffect(() => {
    const t = setTimeout(muat, cari ? 350 : 0);
    return () => clearTimeout(t);
  }, [muat, cari]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-heading text-[26px] font-bold leading-tight tracking-[-0.02em] text-jp-tinta sm:text-[32px]">Petani</h1>
        <p className="text-sm text-jp-hijau-sekunder max-w-2xl">
          Petani yang didata setiap Admin Pabrik. Setiap Admin Pabrik hanya melihat petani yang ia data sendiri; di sini Anda melihat
          semuanya.
        </p>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-jp-hijau-sekunder absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input
          type="search"
          value={cari}
          onChange={(e) => {
            setCari(e.target.value);
            setPage(1);
          }}
          placeholder="Cari nama petani, ID petani, atau desa"
          aria-label="Cari petani"
          className="w-full min-h-[44px] pl-9 pr-4 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber"
        />
      </div>

      {memuat && !items && <Pemuat teks="Memuat data petani..." />}
      {!memuat && galat && <Galat pesan={galat} onUlang={muat} />}

      {!galat && items && items.length === 0 && !memuat && (
        <Kosong ikon={UsersRound} judul={cari ? `Tidak ada petani yang cocok dengan "${cari}".` : 'Belum ada petani yang didata.'}>
          {cari ? 'Periksa ejaan, atau cari dengan ID petani.' : 'Petani muncul di sini setelah Admin Pabrik mendatanya.'}
        </Kosong>
      )}

      {!galat && items && items.length > 0 && (
        <ul className={`flex flex-col gap-2 transition-opacity ${memuat ? 'opacity-60' : ''}`}>
          {items.map((f) => (
            <li key={f.farmerId} className="rounded-xl border border-jp-hijau-garis bg-white p-3 sm:p-4">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className={`font-bold ${f.isActive ? 'text-jp-hijau-tua' : 'text-jp-hijau-sekunder'}`}>{f.farmerName}</span>
                <span className="font-mono text-xs text-jp-hijau-sekunder">{f.farmerId}</span>
                {!f.isActive && <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-jp-merah-muda text-jp-merah-tanah">Nonaktif</span>}
                {!f.consentRecorded && (
                  <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-jp-amber-muda text-jp-hijau-tua">Tanpa persetujuan tampil</span>
                )}
              </div>
              <p className="mt-1 text-xs text-jp-hijau-sekunder">
                {[f.villageName, f.contact].filter(Boolean).join(' · ') || 'Letak sawah belum diisi'}
              </p>
              <p className="mt-1 text-xs text-jp-hijau-tua">
                Didata oleh{' '}
                <span className="font-medium">
                  {f.recordedBy?.name ?? 'akun yang sudah dihapus'}
                  {f.recordedBy?.millName ? ` (${f.recordedBy.millName})` : ''}
                </span>{' '}
                · {formatDateTime(f.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}

      {!galat && meta && (meta.hasNext || meta.hasPrev) && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={!meta.hasPrev}
            onClick={() => setPage((p) => p - 1)}
            className="min-h-[44px] px-3 sm:px-4 flex items-center gap-1 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua text-sm disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">Sebelumnya</span>
          </button>
          <span className="text-sm text-jp-hijau-sekunder">
            Halaman {meta.page} dari {meta.totalPages}
          </span>
          <button
            type="button"
            disabled={!meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
            className="min-h-[44px] px-3 sm:px-4 flex items-center gap-1 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua text-sm disabled:opacity-40"
          >
            <span className="hidden sm:inline">Berikutnya</span> <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
