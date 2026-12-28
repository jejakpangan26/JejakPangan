import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, QrCode } from 'lucide-react';
import StatusBatch from '../../components/pabrik/StatusBatch';
import DialogQr from '../../components/DialogQr';
import KepalaHalaman from '../../components/ui/KepalaHalaman';
import KotakCari from '../../components/ui/KotakCari';
import NavigasiHalaman from '../../components/ui/NavigasiHalaman';
import TabSaring from '../../components/ui/TabSaring';
import { Galat, Kosong, Pemuat } from '../../components/ui/Keadaan';
import { kelasInput, kelasTombol, TABEL } from '../../components/ui/kelas';
import api from '../../services/api';
import { formatDate, formatWeight } from '../../utils/format';
import { getQualityClassLabel } from '../../utils/qualityClass';
import { jenisBatch, kelasDaftar, LABEL_PENDEK } from '../../utils/mesin';
import { keteranganOperator, penggilinganBatch } from '../../utils/nomorBatch';
import { paramSaring, SARING_STATUS, STATUS_LABEL } from '../../utils/batchStatus';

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
// Batch yang di-burn tidak tampil kecuali dipilih lewat saringan status.
export default function ManajemenBatch() {
  const [qrBatch, setQrBatch] = useState(null);
  const [varieties, setVarieties] = useState(VARIETY_FALLBACK);
  // ?status=... dari tautan tahap alur di Ringkasan langsung jadi filter.
  const [searchParams] = useSearchParams();
  const statusAwal = STATUS_LABEL[searchParams.get('status')] ? searchParams.get('status') : '';
  const [filters, setFilters] = useState(() => ({ ...EMPTY_FILTERS, status: statusAwal }));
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

  const jumlahFilterLain = ['riceVariety', 'farmerId', 'dariTanggal', 'sampaiTanggal'].filter((k) => filters[k]).length;
  const adaFilter = Object.values(filters).some(Boolean);

  return (
    <>
      <KepalaHalaman
        judul="Manajemen batch"
        subjudul={meta?.total != null ? `${meta.total} batch${adaFilter ? ' cocok dengan saringan' : ''}` : undefined}
      />

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <KotakCari label="Cari batch" value={filters.q} onChange={updateFilter('q')} placeholder="Cari catatan atau nomor batch mitra" className="flex-1" />
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-controls="admin-filter-lain"
            className={kelasTombol({ varian: 'kedua', ukuran: 'kecil' })}
          >
            Filter lain{jumlahFilterLain > 0 && ` (${jumlahFilterLain})`}
            <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {showFilters && (
          <div id="admin-filter-lain" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Saringan id="admin-filter-varietas" label="Varietas">
              <select id="admin-filter-varietas" value={filters.riceVariety} onChange={updateFilter('riceVariety')} className={kelasInput()}>
                <option value="">Semua varietas</option>
                {varieties.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </Saringan>
            <Saringan id="admin-filter-petani" label="ID petani">
              <input id="admin-filter-petani" type="text" value={filters.farmerId} onChange={updateFilter('farmerId')} placeholder="PTN-XXXXXXXX" className={kelasInput()} />
            </Saringan>
            <Saringan id="admin-filter-dari" label="Panen dari">
              <input id="admin-filter-dari" type="date" value={filters.dariTanggal} onChange={updateFilter('dariTanggal')} className={kelasInput()} />
            </Saringan>
            <Saringan id="admin-filter-sampai" label="Panen sampai">
              <input id="admin-filter-sampai" type="date" value={filters.sampaiTanggal} onChange={updateFilter('sampaiTanggal')} className={kelasInput()} />
            </Saringan>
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
        {!loading && !error && items?.length === 0 && (
          <Kosong judul={adaFilter ? 'Tidak ada batch yang cocok' : 'Belum ada batch'}>{adaFilter ? 'Ubah atau hapus saringan.' : null}</Kosong>
        )}

        {!error && items?.length > 0 && (
          // Saat memuat ulang, daftar lama tetap tampil samar (tanpa lompatan tata letak).
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <ul className="divide-y divide-jp-hijau-garis border-b border-jp-hijau-garis md:hidden">
              {items.map((batch) => (
                <li key={batch.batchId} className="flex items-stretch">
                  <Link to={`/admin/batch/${batch.batchId}`} className="block min-w-0 flex-1 py-3">
                    <p className="font-bold text-jp-tinta">
                      #{batch.tokenId} <span className="font-normal">{batch.riceVariety}</span>
                    </p>
                    <div className="mt-0.5">
                      <StatusBatch batch={batch} />
                    </div>
                    <Mutu batch={batch} />
                    <p className="mt-1 text-sm text-jp-abu-teks">{penggilinganBatch(batch) ?? 'Penggilingan belum diisi'}</p>
                    <p className="text-sm text-jp-abu-teks">
                      {LABEL_PENDEK[jenisBatch(batch)]}, {formatWeight(batch.weightKg)}, panen {formatDate(batch.harvestDate)}
                    </p>
                  </Link>
                  {batch.qr && <TombolQr batch={batch} onBuka={setQrBatch} />}
                </li>
              ))}
            </ul>

            <table className={`hidden md:table ${TABEL.tabel} border-t-0!`}>
              <thead>
                <tr>
                  <th className={TABEL.judul}>Batch</th>
                  <th className={TABEL.judul}>Status dan mutu</th>
                  <th className={TABEL.judul}>Beras</th>
                  <th className={TABEL.judul}>Penggilingan</th>
                  <th className={TABEL.judul}>Panen</th>
                  <th className={`${TABEL.judul} text-right!`}>Berat</th>
                  <th className={TABEL.judul}>
                    <span className="sr-only">QR</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((batch) => (
                  <tr key={batch.batchId} className={TABEL.baris}>
                    <td className={TABEL.sel}>
                      <Link to={`/admin/batch/${batch.batchId}`} className="font-bold text-jp-hijau-tua underline underline-offset-4">
                        #{batch.tokenId}
                      </Link>
                    </td>
                    <td className={TABEL.sel}>
                      <StatusBatch batch={batch} />
                      <Mutu batch={batch} />
                    </td>
                    <td className={TABEL.sel}>
                      {batch.riceVariety}
                      <span className="block text-xs text-jp-abu-teks">{LABEL_PENDEK[jenisBatch(batch)]}</span>
                    </td>
                    <td className={TABEL.sel}>
                      {penggilinganBatch(batch) ?? <span className="text-jp-abu-teks">Belum diisi</span>}
                      <span className="block text-xs text-jp-abu-teks">{keteranganOperator(batch) ?? 'Operator tidak tercatat'}</span>
                    </td>
                    <td className={`${TABEL.sel} whitespace-nowrap tabular-nums`}>{formatDate(batch.harvestDate)}</td>
                    <td className={`${TABEL.sel} whitespace-nowrap text-right tabular-nums`}>{formatWeight(batch.weightKg)}</td>
                    <td className="w-11 py-1 align-middle">{batch.qr && <TombolQr batch={batch} onBuka={setQrBatch} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && <NavigasiHalaman meta={meta} onPindah={setPage} />}
      </div>

      <DialogQr batch={qrBatch} onTutup={() => setQrBatch(null)} />
    </>
  );
}

function Saringan({ id, label, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-jp-abu-teks">
        {label}
      </label>
      {children}
    </div>
  );
}

// Kelas mutu dan alasan penolakan, di bawah status (sejajar teksnya).
function Mutu({ batch }) {
  const mutu = kelasDaftar(batch, getQualityClassLabel);
  if (!mutu && !batch.rejection) return null;
  return (
    <span className="block pl-[18px] text-xs text-jp-abu-teks">
      {mutu && <span className="block">Mutu: {mutu}</span>}
      {batch.rejection && <span className="block text-jp-merah-tanah">{batch.rejection.sourceLabel}</span>}
    </span>
  );
}

function TombolQr({ batch, onBuka }) {
  return (
    <button
      type="button"
      onClick={() => onBuka(batch)}
      aria-label={`Lihat QR batch #${batch.tokenId}`}
      title="Lihat QR"
      className="flex min-h-[44px] w-11 shrink-0 items-center justify-center rounded-md text-jp-hijau-tua hover:bg-jp-hijau-muda focus-visible:outline-2 focus-visible:outline-jp-amber"
    >
      <QrCode aria-hidden="true" className="size-5" />
    </button>
  );
}
