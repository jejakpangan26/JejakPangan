import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, ChevronLeft, ChevronRight, ChevronDown, Plus, SlidersHorizontal, PackageSearch } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import StatusPill from '../../components/pabrik/StatusPill';
import SimulatedBadge from '../../components/SimulatedBadge';
import Kartu from '../../components/ui/Kartu';
import Tombol from '../../components/ui/Tombol';
import { Pemuat, Kosong, Galat } from '../../components/ui/Keadaan';
import { kelasInput } from '../../components/ui/kelas';
import api from '../../services/api';
import { useModeChain, perluPenandaSimulasi } from '../../services/modeChain';
import { formatDate, formatWeight } from '../../utils/format';
import { nomorBatch } from '../../utils/nomorBatch';
import { getQualityClassLabel } from '../../utils/qualityClass';
import { kelasDaftar, jenisBatch, LABEL_PENDEK } from '../../utils/mesin';

const VARIETY_FALLBACK = ['IR64', 'Ciherang', 'Pandan Wangi', 'Rojolele', 'Mentik Wangi', 'Lainnya'];

// Chip filter status. Label pendek supaya muat sebaris di HP; nilai sama
// dengan enum status Backend (utils/batchStatus.js). Label lengkap tetap
// tampil di pill status tiap batch.
const CHIP_STATUS = [
  { value: '', label: 'Semua' },
  { value: 'queued', label: 'Antre' },
  { value: 'milling', label: 'Digiling' },
  { value: 'iot_complete', label: 'Menunggu dicatat' },
  { value: 'on_chain_minted', label: 'Tercatat' },
  { value: 'distributed', label: 'Di distributor' },
  { value: 'rejected', label: 'Ditolak' },
  { value: 'burned', label: 'Di-burn' },
  { value: 'draft', label: 'Draf' },
];

const EMPTY_FILTERS = {
  status: '',
  riceVariety: '',
  farmerId: '',
  dariTanggal: '',
  sampaiTanggal: '',
  q: '',
};

// Kolom tabel desktop. Dipakai bersama oleh baris judul dan baris data.
const KOLOM = 'md:grid md:grid-cols-[88px_minmax(0,1.6fr)_minmax(0,1fr)_110px_90px_minmax(0,1.2fr)_20px] md:items-center md:gap-4';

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
  const mode = useModeChain();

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
          status: filters.status || undefined,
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
      subjudul={meta?.total != null ? `${meta.total} batch${adaFilter ? ' cocok dengan filter' : ''}` : undefined}
      aksi={
        <Tombol ke="/pabrik/batch/baru">
          <Plus aria-hidden="true" className="size-4" /> Batch baru
        </Tombol>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search aria-hidden="true" className="absolute left-4 top-1/2 size-4 -translate-y-1/2 text-jp-abu-teks" />
            <label htmlFor="pabrik-cari-batch" className="sr-only">
              Cari batch
            </label>
            <input
              id="pabrik-cari-batch"
              type="search"
              value={filters.q}
              onChange={updateFilter('q')}
              placeholder="Cari nomor batch mitra atau catatan"
              className={`${kelasInput()} pl-10`}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-controls="pabrik-filter-lanjutan"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-jp-hijau-garis bg-jp-putih px-4 text-sm font-medium text-jp-hijau-tua transition-colors hover:border-jp-hijau-tua"
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Filter lain
            {jumlahFilterLanjutan > 0 && (
              <span className="rounded-full bg-jp-hijau-tua px-2 py-0.5 text-xs text-jp-krem">{jumlahFilterLanjutan}</span>
            )}
            <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div
          role="group"
          aria-label="Saring menurut status"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
        >
          {CHIP_STATUS.map((chip) => {
            const aktif = filters.status === chip.value;
            return (
              <button
                key={chip.value || 'semua'}
                type="button"
                aria-pressed={aktif}
                onClick={() => setFilter('status', chip.value)}
                className={`min-h-[36px] shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${
                  aktif
                    ? 'border-jp-hijau-tua bg-jp-hijau-tua text-jp-krem'
                    : 'border-jp-hijau-garis bg-jp-putih text-jp-tinta hover:border-jp-hijau-tua'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {showFilters && (
          <Kartu id="pabrik-filter-lanjutan" padding="p-4" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          </Kartu>
        )}

        {adaFilter && (
          <button
            type="button"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              setPage(1);
            }}
            className="self-start text-sm font-medium text-jp-hijau-sekunder underline underline-offset-4 hover:text-jp-hijau-tua"
          >
            Hapus semua filter
          </button>
        )}

        {loading && <Pemuat teks="Memuat batch..." />}

        {!loading && error && <Galat pesan={error} onUlang={load} />}

        {!loading && !error && items && items.length === 0 && (
          <Kosong ikon={PackageSearch} judul={adaFilter ? 'Tidak ada batch yang cocok' : 'Belum ada batch'}>
            {adaFilter ? 'Coba ubah atau hapus filter.' : 'Batch yang didaftarkan akan muncul di sini.'}
          </Kosong>
        )}

        {!loading && !error && items && items.length > 0 && (
          <Kartu padding="p-0" className="overflow-hidden">
            <div
              aria-hidden="true"
              className={`hidden border-b border-jp-hijau-garis/70 bg-jp-krem/60 px-5 py-3 text-xs font-medium uppercase tracking-wide text-jp-abu-teks ${KOLOM}`}
            >
              <span>Batch</span>
              <span>Status</span>
              <span>Varietas</span>
              <span>Panen</span>
              <span className="text-right">Berat</span>
              <span>Mutu / keterangan</span>
              <span />
            </div>
            <ul className="divide-y divide-jp-hijau-garis/70">
              {items.map((batch) => (
                <li key={batch.batchId}>
                  <BarisBatch batch={batch} tandaiSimulasi={perluPenandaSimulasi(batch, mode)} />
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

// Satu baris: kartu bertumpuk di HP, baris tabel di desktop (md ke atas).
function BarisBatch({ batch, tandaiSimulasi }) {
  const mutu = kelasDaftar(batch, getQualityClassLabel);
  return (
    <Link
      to={`/pabrik/batch/${batch.batchId}`}
      className={`group block px-5 py-4 transition-colors hover:bg-jp-krem focus-visible:bg-jp-krem focus-visible:outline-none ${KOLOM}`}
    >
      <div className="flex items-center justify-between gap-3 md:block">
        <p className="font-heading text-lg font-bold text-jp-tinta md:text-base">{nomorBatch(batch)}</p>
        <ChevronRight aria-hidden="true" className="size-5 text-jp-hijau-sekunder md:hidden" />
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-2 md:mt-0">
        <StatusPill status={batch.status} label={batch.statusLabel} />
        {tandaiSimulasi && <SimulatedBadge />}
      </div>

      <p className="mt-2 text-sm text-jp-abu-teks md:mt-0 md:truncate md:text-jp-tinta">
        {batch.riceVariety} · {LABEL_PENDEK[jenisBatch(batch)]}
        <span className="md:hidden">
          {' · '}
          {formatDate(batch.harvestDate)} · {formatWeight(batch.weightKg)}
        </span>
      </p>
      <p className="hidden text-sm text-jp-tinta md:block">{formatDate(batch.harvestDate)}</p>
      <p className="hidden text-right text-sm tabular-nums text-jp-tinta md:block">{formatWeight(batch.weightKg)}</p>

      <div className="mt-1 text-sm md:mt-0 md:min-w-0">
        {mutu && <p className="text-jp-abu-teks md:truncate">Mutu: {mutu}</p>}
        {batch.rejection && (
          <p className="text-jp-merah-tanah md:truncate" title={batch.rejection.sourceLabel}>
            {batch.rejection.sourceLabel}
          </p>
        )}
        {!mutu && !batch.rejection && <p className="hidden text-jp-abu-teks md:block">-</p>}
      </div>

      <ChevronRight
        aria-hidden="true"
        className="hidden size-5 text-jp-hijau-sekunder transition-transform group-hover:translate-x-0.5 md:block"
      />
    </Link>
  );
}
