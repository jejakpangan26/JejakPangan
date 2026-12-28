import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Plus } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import StatusBatch from '../../components/pabrik/StatusBatch';
import KotakCari from '../../components/ui/KotakCari';
import NavigasiHalaman from '../../components/ui/NavigasiHalaman';
import TabSaring from '../../components/ui/TabSaring';
import Tombol from '../../components/ui/Tombol';
import { Pemuat, Kosong, Galat } from '../../components/ui/Keadaan';
import { kelasInput, kelasTombol } from '../../components/ui/kelas';
import api from '../../services/api';
import { formatDate, formatWeight } from '../../utils/format';
import { paramSaring, SARING_STATUS } from '../../utils/batchStatus';
import { nomorBatch } from '../../utils/nomorBatch';
import { getQualityClassLabel } from '../../utils/qualityClass';
import { kelasDaftar, jenisBatch, LABEL_PENDEK } from '../../utils/mesin';

const VARIETY_FALLBACK = ['IR64', 'Ciherang', 'Pandan Wangi', 'Rojolele', 'Mentik Wangi', 'Lainnya'];

const EMPTY_FILTERS = {
  status: '',
  riceVariety: '',
  farmerId: '',
  dariTanggal: '',
  sampaiTanggal: '',
  q: '',
};

// Kolom tabel desktop. Dipakai bersama oleh baris judul dan baris data.
const KOLOM = 'md:grid md:grid-cols-[4rem_minmax(0,1.7fr)_minmax(0,1.3fr)_7rem_6rem_minmax(0,1.2fr)] md:items-baseline md:gap-4';

// L07. Daftar batch pabrik -- `/pabrik/batch` (user-flow.md bagian 5).
// Nama petani tidak tersedia di daftar -- `GET /batches` selalu mengembalikan
// `farmer: null` per elemen (kontrak-api.md bagian 3), hanya terisi di
// layar detail (L09).
export default function DaftarBatch() {
  const [varieties, setVarieties] = useState(VARIETY_FALLBACK);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/reference')
      .then((response) => {
        const list = response.data?.data?.varieties;
        if (Array.isArray(list) && list.length > 0) setVarieties(list);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get('/batches', {
        params: {
          page,
          limit: 20,
          ...paramSaring(filters.status),
          riceVariety: filters.riceVariety || undefined,
          farmerId: filters.farmerId || undefined,
          dariTanggal: filters.dariTanggal || undefined,
          sampaiTanggal: filters.sampaiTanggal || undefined,
          q: filters.q || undefined,
        },
      })
      .then((response) => {
        const data = response.data?.data ?? {};
        setItems(data.items ?? []);
        setMeta(data.meta ?? null);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat daftar batch.'))
      .finally(() => setLoading(false));
  }, [page, filters]);

  useEffect(() => {
    const timer = setTimeout(load, filters.q ? 350 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const setFilter = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  };
  const updateFilter = (field) => (e) => setFilter(field, e.target.value);

  const jumlahFilterLanjutan = ['riceVariety', 'farmerId', 'dariTanggal', 'sampaiTanggal'].filter(
    (k) => filters[k]
  ).length;
  const adaFilter = Object.values(filters).some(Boolean);

  return (
    <PabrikLayout
      title="Daftar batch"
      subjudul={meta?.total != null ? `${meta.total} batch${adaFilter ? ' cocok dengan saringan' : ''}` : undefined}
      aksi={
        <Tombol ke="/pabrik/batch/baru">
          <Plus aria-hidden="true" className="size-4" /> Batch baru
        </Tombol>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <KotakCari label="Cari batch" value={filters.q} onChange={updateFilter('q')} placeholder="Cari nomor batch mitra atau catatan" className="flex-1" />
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-controls="pabrik-filter-lanjutan"
            className={kelasTombol({ varian: 'kedua', ukuran: 'kecil' })}
          >
            Filter lain{jumlahFilterLanjutan > 0 && ` (${jumlahFilterLanjutan})`}
            <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {showFilters && (
          <div id="pabrik-filter-lanjutan" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="pabrik-filter-varietas" className="text-xs font-medium text-jp-abu-teks">Varietas</label>
              <select id="pabrik-filter-varietas" value={filters.riceVariety} onChange={updateFilter('riceVariety')} className={kelasInput()}>
                <option value="">Semua varietas</option>
                {varieties.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="pabrik-filter-petani" className="text-xs font-medium text-jp-abu-teks">ID petani</label>
              <input
                id="pabrik-filter-petani"
                type="text"
                value={filters.farmerId}
                onChange={updateFilter('farmerId')}
                placeholder="PTN-XXXXXXXX"
                className={kelasInput()}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="pabrik-filter-dari" className="text-xs font-medium text-jp-abu-teks">Panen dari</label>
              <input id="pabrik-filter-dari" type="date" value={filters.dariTanggal} onChange={updateFilter('dariTanggal')} className={kelasInput()} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="pabrik-filter-sampai" className="text-xs font-medium text-jp-abu-teks">Panen sampai</label>
              <input id="pabrik-filter-sampai" type="date" value={filters.sampaiTanggal} onChange={updateFilter('sampaiTanggal')} className={kelasInput()} />
            </div>
          </div>
        )}

        <TabSaring label="Saring menurut status" pilihan={SARING_STATUS} nilai={filters.status} onPilih={(v) => setFilter('status', v)} />

        {adaFilter && (
          <button
            type="button"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              setPage(1);
            }}
            className="self-start text-sm text-jp-hijau-tua underline underline-offset-4"
          >
            Hapus semua saringan
          </button>
        )}

        {loading && !items && <Pemuat teks="Memuat batch..." />}

        {!loading && error && <Galat pesan={error} onUlang={load} />}

        {!loading && !error && items && items.length === 0 && (
          <Kosong judul={adaFilter ? 'Tidak ada batch yang cocok' : 'Belum ada batch'}>
            {adaFilter ? 'Ubah atau hapus saringan.' : 'Batch yang didaftarkan akan muncul di sini.'}
          </Kosong>
        )}

        {!error && items && items.length > 0 && (
          // Saat memuat ulang, daftar lama tetap tampil samar (tanpa lompatan tata letak).
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <div aria-hidden="true" className={`hidden border-b border-jp-hijau-garis pb-2.5 text-xs font-medium text-jp-abu-teks ${KOLOM}`}>
              <span>Batch</span>
              <span>Status</span>
              <span>Beras</span>
              <span>Panen</span>
              <span className="text-right">Berat</span>
              <span>Mutu</span>
            </div>
            <ul className="divide-y divide-jp-hijau-garis border-b border-jp-hijau-garis">
              {items.map((batch) => (
                <li key={batch.batchId}>
                  <BarisBatch batch={batch} />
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

// Satu baris: bertumpuk di HP, baris tabel di desktop (md ke atas).
function BarisBatch({ batch }) {
  const mutu = kelasDaftar(batch, getQualityClassLabel);
  return (
    <Link
      to={`/pabrik/batch/${batch.batchId}`}
      className={`block py-3 text-sm text-jp-tinta transition-colors hover:bg-jp-putih focus-visible:outline-2 focus-visible:outline-jp-amber ${KOLOM}`}
    >
      <p className="font-bold text-jp-hijau-tua underline-offset-4 md:underline">
        <span className="md:hidden">Batch </span>
        {nomorBatch(batch)}
      </p>

      <div className="mt-0.5 md:mt-0">
        <StatusBatch batch={batch} />
      </div>

      <p className="mt-1 text-jp-abu-teks md:mt-0 md:text-jp-tinta">
        {batch.riceVariety}
        <span className="md:hidden">
          , {LABEL_PENDEK[jenisBatch(batch)]}, {formatWeight(batch.weightKg)}, panen {formatDate(batch.harvestDate)}
        </span>
        <span className="hidden text-xs text-jp-abu-teks md:block">{LABEL_PENDEK[jenisBatch(batch)]}</span>
      </p>
      <p className="hidden tabular-nums md:block">{formatDate(batch.harvestDate)}</p>
      <p className="hidden text-right tabular-nums md:block">{formatWeight(batch.weightKg)}</p>

      <div className="text-jp-abu-teks md:min-w-0 md:text-jp-tinta">
        {mutu && (
          <p>
            <span className="md:hidden">Mutu: </span>
            {mutu}
          </p>
        )}
        {batch.rejection && <p className="text-jp-merah-tanah">{batch.rejection.sourceLabel}</p>}
        {!mutu && !batch.rejection && <p className="hidden text-jp-abu-teks md:block">-</p>}
      </div>
    </Link>
  );
}
