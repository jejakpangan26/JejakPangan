import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ChevronLeft, ChevronRight, ChevronDown, QrCode } from 'lucide-react';
import StatusPill from '../../components/pabrik/StatusPill';
import SimulatedBadge from '../../components/SimulatedBadge';
import ErrorState from '../../components/ErrorState';
import DialogQr from '../../components/DialogQr';
import api from '../../services/api';
import { formatDate, formatWeight } from '../../utils/format';
import { getQualityClassLabel } from '../../utils/qualityClass';
import { jenisBatch, kelasDaftar, LABEL_PENDEK } from '../../utils/mesin';
import { keteranganOperator, penggilinganBatch } from '../../utils/nomorBatch';
import { STATUS_LABEL } from '../../utils/batchStatus';

const VARIETY_FALLBACK = ['IR64', 'Ciherang', 'Pandan Wangi', 'Rojolele', 'Mentik Wangi', 'Lainnya'];

const EMPTY_FILTERS = {
  status: '',
  riceVariety: '',
  farmerId: '',
  dariTanggal: '',
  sampaiTanggal: '',
  q: '',
};

// L13. Manajemen batch admin -- `/admin/batch` (user-flow.md bagian 3.4
// dan 5). Data dan filter sama dengan L07 (pabrik/DaftarBatch.jsx, Chat 4),
// tapi Admin Sistem hanya baca di sini (T13) -- tidak ada tombol "Batch
// baru" atau aksi lain, hanya tautan ke detail baca-saja
// (DetailBatchAdmin.jsx). Sejak 1 Des 2026 setiap batch yang tercatat punya
// tombol QR (dialog: pratinjau, unduh PNG/SVG, buka halaman verifikasi).
// Batch yang di-burn tidak tampil kecuali dipilih lewat filter status.
export default function ManajemenBatch() {
  const [qrBatch, setQrBatch] = useState(null);
  const [varieties, setVarieties] = useState(VARIETY_FALLBACK);
  // ?status=... dari tautan tahap alur di Ringkasan langsung jadi filter.
  const [searchParams] = useSearchParams();
  const statusAwal = STATUS_LABEL[searchParams.get('status')] ? searchParams.get('status') : '';
  const [filters, setFilters] = useState(() => ({ ...EMPTY_FILTERS, status: statusAwal }));
  const [showFilters, setShowFilters] = useState(Boolean(statusAwal));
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

  const updateFilter = (field) => (e) => {
    setFilters((prev) => ({ ...prev, [field]: e.target.value }));
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-[26px] font-bold leading-tight tracking-[-0.02em] text-jp-tinta sm:text-[32px]">
        Manajemen batch
      </h1>

      <div className="relative">
        <Search className="w-4 h-4 text-jp-hijau-sekunder absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={filters.q}
          onChange={updateFilter('q')}
          placeholder="Cari catatan atau nomor batch mitra"
          className="w-full min-h-[44px] pl-9 pr-4 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber transition-colors"
        />
      </div>

      <button
        type="button"
        onClick={() => setShowFilters((v) => !v)}
        className="flex items-center gap-1.5 text-sm font-medium text-jp-hijau-tua self-start"
      >
        Filter lanjutan
        <ChevronDown className={`w-4 h-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
      </button>

      {showFilters && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-jp-hijau-garis bg-jp-krem">
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-filter-status" className="text-xs font-medium text-jp-hijau-sekunder">Status</label>
            <select id="admin-filter-status" value={filters.status} onChange={updateFilter('status')} className={selectCls}>
              <option value="">Semua status</option>
              {Object.entries(STATUS_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-filter-varietas" className="text-xs font-medium text-jp-hijau-sekunder">Varietas</label>
            <select id="admin-filter-varietas" value={filters.riceVariety} onChange={updateFilter('riceVariety')} className={selectCls}>
              <option value="">Semua varietas</option>
              {varieties.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-filter-petani" className="text-xs font-medium text-jp-hijau-sekunder">ID Petani</label>
            <input
              id="admin-filter-petani"
              type="text"
              value={filters.farmerId}
              onChange={updateFilter('farmerId')}
              placeholder="PTN-XXXXXXXX"
              className={selectCls}
            />
          </div>
          <div />
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-filter-dari" className="text-xs font-medium text-jp-hijau-sekunder">Panen dari</label>
            <input id="admin-filter-dari" type="date" value={filters.dariTanggal} onChange={updateFilter('dariTanggal')} className={selectCls} />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-filter-sampai" className="text-xs font-medium text-jp-hijau-sekunder">Panen sampai</label>
            <input id="admin-filter-sampai" type="date" value={filters.sampaiTanggal} onChange={updateFilter('sampaiTanggal')} className={selectCls} />
          </div>
          <button
            type="button"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              setPage(1);
            }}
            className="sm:col-span-2 min-h-[40px] text-sm text-jp-hijau-sekunder underline"
          >
            Bersihkan filter
          </button>
        </div>
      )}

      {loading && (
        <div className="flex justify-center py-10">
          <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && items && items.length === 0 && (
        <p className="text-center text-jp-hijau-sekunder py-10">
          Tidak ada batch yang cocok dengan filter ini.
        </p>
      )}

      {!loading && !error && items && items.length > 0 && (
        <>
          <ul className="flex flex-col gap-2 sm:hidden">
            {items.map((batch) => (
              <li key={batch.batchId} className="flex items-stretch rounded-xl border border-jp-hijau-garis bg-jp-krem overflow-hidden">
                <Link
                  to={`/admin/batch/${batch.batchId}`}
                  className="block min-w-0 flex-1 p-4 hover:bg-jp-hijau-muda transition-colors"
                >
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <p className="font-medium text-jp-hijau-tua">#{batch.tokenId}</p>
                    <StatusPill status={batch.status} label={batch.statusLabel} />
                    {batch.chain?.simulated && <SimulatedBadge />}
                  </div>
                  <p className="mb-1 text-xs text-jp-hijau-sekunder">
                    {penggilinganBatch(batch) ?? 'Penggilingan belum diisi'}
                    {keteranganOperator(batch) ? ` · ${keteranganOperator(batch)}` : ''}
                  </p>
                  <p className="text-sm text-jp-hijau-sekunder">
                    {LABEL_PENDEK[jenisBatch(batch)]} · {batch.riceVariety} · {formatDate(batch.harvestDate)} · {formatWeight(batch.weightKg)}
                  </p>
                  {kelasDaftar(batch, getQualityClassLabel) && (
                    <p className="text-xs text-jp-hijau-sekunder mt-1">
                      Mutu: {kelasDaftar(batch, getQualityClassLabel)}
                    </p>
                  )}
                  {batch.rejection && (
                    <p className="text-xs text-jp-merah-tanah mt-1">{batch.rejection.sourceLabel}</p>
                  )}
                </Link>
                {batch.qr && (
                  <button
                    type="button"
                    onClick={() => setQrBatch(batch)}
                    aria-label={`Lihat QR batch #${batch.tokenId}`}
                    className="flex w-14 shrink-0 items-center justify-center border-l border-jp-hijau-garis text-jp-hijau-tua hover:bg-jp-hijau-muda"
                  >
                    <QrCode aria-hidden="true" className="w-5 h-5" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          <div className="hidden sm:block rounded-xl border border-jp-hijau-garis bg-jp-krem overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-jp-hijau-garis text-left">
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Batch</th>
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Penggilingan / Operator</th>
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Varietas</th>
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Status</th>
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Panen</th>
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Berat</th>
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">Mutu</th>
                  <th className="px-3 py-2 text-xs font-medium text-jp-hijau-sekunder">QR</th>
                </tr>
              </thead>
              <tbody>
                {items.map((batch) => (
                  <tr key={batch.batchId} className="border-b border-jp-hijau-garis last:border-0 hover:bg-jp-hijau-muda">
                    <td className="px-3 py-2">
                      <Link to={`/admin/batch/${batch.batchId}`} className="text-jp-hijau-tua underline font-medium">
                        #{batch.tokenId}
                      </Link>
                      {batch.chain?.simulated && <span className="ml-1.5 inline-block align-middle"><SimulatedBadge /></span>}
                    </td>
                    <td className="px-3 py-2">
                      <p className={penggilinganBatch(batch) ? 'font-medium text-jp-hijau-tua' : 'text-jp-hijau-sekunder'}>
                        {penggilinganBatch(batch) ?? 'Belum diisi'}
                      </p>
                      <p className="text-xs text-jp-hijau-sekunder">{keteranganOperator(batch) ?? 'Operator tidak tercatat'}</p>
                    </td>
                    <td className="px-3 py-2 text-jp-hijau-tua">
                      {batch.riceVariety}
                      <span className="block text-xs text-jp-hijau-sekunder">{LABEL_PENDEK[jenisBatch(batch)]}</span>
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill status={batch.status} label={batch.statusLabel} />
                    </td>
                    <td className="px-3 py-2 text-jp-hijau-tua">{formatDate(batch.harvestDate)}</td>
                    <td className="px-3 py-2 text-jp-hijau-tua">{formatWeight(batch.weightKg)}</td>
                    <td className="px-3 py-2 text-jp-hijau-tua">
                      {kelasDaftar(batch, getQualityClassLabel) ?? '-'}
                      {batch.rejection && (
                        <span className="block text-xs text-jp-merah-tanah">{batch.rejection.sourceLabel}</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {batch.qr ? (
                        <button
                          type="button"
                          onClick={() => setQrBatch(batch)}
                          aria-label={`Lihat QR batch #${batch.tokenId}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-jp-hijau-garis px-2 text-xs font-medium text-jp-hijau-tua hover:bg-jp-krem"
                        >
                          <QrCode aria-hidden="true" className="w-4 h-4" /> QR
                        </button>
                      ) : (
                        <span className="text-jp-hijau-nonaktif">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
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

      <DialogQr batch={qrBatch} onTutup={() => setQrBatch(null)} />
    </div>
  );
}

const selectCls =
  'w-full min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber';
