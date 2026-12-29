import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight, FileDown, Info, Link2, Package, ScanLine, ShieldCheck, X, XCircle } from 'lucide-react';
import { DaftarGrupMasalah, GrupMasalah, RingkasTingkat } from '../../components/iot/KelompokMasalah';
import StatusBatch from '../../components/pabrik/StatusBatch';
import Banner from '../../components/ui/Banner';
import KepalaHalaman from '../../components/ui/KepalaHalaman';
import KotakAngka from '../../components/ui/KotakAngka';
import Seksi, { JudulSeksi } from '../../components/ui/Seksi';
import TandaStatus from '../../components/ui/TandaStatus';
import Tombol from '../../components/ui/Tombol';
import { Galat, Pemuat } from '../../components/ui/Keadaan';
import { kelasInput, TABEL } from '../../components/ui/kelas';
import api from '../../services/api';
import { formatDate, formatNumber } from '../../utils/format';
import { alertKeMasalah, kelompokkanMasalah, relatif, ringkasSemua, urutkanAlat } from '../../utils/iotMonitor';
import { alurBatch, perluTindakan, persen, selisihHarian, SUMBER_PENOLAKAN } from '../../utils/ringkasan';

const POLL_MS = 30_000;
const JUMLAH_BATCH_TERBARU = 5;
// Alat yang tampil di Ringkasan; sisanya lewat tautan "Lihat semua".
const MAKS_ALAT = 5;
// Batas GET /alerts per halaman (Backend/src/lib/pagination.js).
const BATAS_ALERT = 100;

// Warna tahap alur: ramp ordinal hijau (index.css, --color-jp-alur-*),
// ditolak memakai merah tanah, arsip abu.
const WARNA_TAHAP = {
  queued: 'bg-jp-alur-1',
  milling: 'bg-jp-alur-2',
  iot_complete: 'bg-jp-alur-3',
  on_chain_minted: 'bg-jp-alur-4',
  distributed: 'bg-jp-alur-5',
  rejected: 'bg-jp-merah-tanah',
  draft: 'bg-jp-hijau-garis',
};

const TANGGAL = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' });

// L12. Ringkasan admin -- `/admin` (user-flow.md bagian 3.4 dan 5).
// Dibaca dari atas: apa yang perlu ditindaklanjuti, angka kunci, lalu
// perjalanan batch, penolakan, alat IoT, dan batch terbaru. Polling 30 detik.
// Tanpa kalimat penjelas per tahap (permintaan user, 28 Desember 2026).
export default function Overview() {
  const [summary, setSummary] = useState(null);
  const [iotStatus, setIotStatus] = useState(null);
  // Alert scan QR tidak wajar yang belum ditangani; null = gagal dimuat.
  const [alertScan, setAlertScan] = useState({ items: [], total: 0 });
  const [ackId, setAckId] = useState(null);
  const [galatTandai, setGalatTandai] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [diperbarui, setDiperbarui] = useState(() => Date.now());
  const timerRef = useRef(null);

  const load = useCallback(() => {
    return Promise.all([
      api.get('/reports/summary'),
      api.get('/iot/monitor').catch(() => null),
      api.get('/alerts', { params: { jenis: 'scan', unacknowledged: 'true', limit: BATAS_ALERT } }).catch(() => null),
    ])
      .then(([summaryRes, iotRes, scanRes]) => {
        setSummary(summaryRes.data?.data ?? null);
        if (iotRes) setIotStatus(iotRes.data?.data ?? null);
        setAlertScan(scanRes ? { items: scanRes.data?.data?.items ?? [], total: scanRes.data?.data?.meta?.total ?? 0 } : null);
        setError(null);
        setStale(false);
        setDiperbarui(Date.now());
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat ringkasan.');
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

  // Gagal menandai: pesan tampil di bagian scan, tombol aktif lagi untuk dicoba ulang.
  const tandaiScan = async (alertIds) => {
    setAckId(alertIds.length > 1 ? 'banyak' : alertIds[0]);
    setGalatTandai('');
    try {
      for (const alertId of alertIds) await api.post(`/alerts/${alertId}/acknowledge`);
    } catch (err) {
      setGalatTandai(err.friendlyMessage || 'Gagal menandai alert. Coba lagi.');
    } finally {
      await load();
      setAckId(null);
    }
  };

  if (loading) return <Pemuat teks="Memuat ringkasan..." />;
  if (error && !summary) return <Galat pesan={error} onUlang={load} />;

  const now = diperbarui;
  const batch = summary?.batch ?? { total: 0, byStatus: {}, rejectedBy: {} };
  const scan = summary?.scan ?? {};
  const alur = alurBatch(batch);
  const devices = iotStatus?.devices ?? [];
  const problems = iotStatus?.problems ?? [];
  const alatIot = ringkasSemua(devices, problems, now);
  const tindakan = perluTindakan({ summary, alat: alatIot, masalah: problems, scan: alertScan?.items ?? [] });
  const selisih = selisihHarian(scan.today ?? 0, scan.yesterday ?? 0);

  return (
    <>
      <KepalaHalaman judul="Ringkasan" subjudul={TANGGAL.format(now)} aksi={<ExportSection />} />

      <div className="flex flex-col gap-10">
        {stale && <Banner nada="peringatan">Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.</Banner>}

        <PerluTindakan daftar={tindakan} />

        <section aria-label="Angka kunci" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KotakAngka
            ikon={Package}
            label="Total batch"
            nilai={formatNumber(alur.total, 0)}
            keterangan={`${alur.berjalan} sedang berjalan, ${alur.ditolak} ditolak`}
          />
          <KotakAngka
            ikon={Link2}
            label="Tercatat di blockchain"
            nilai={formatNumber(alur.tercatat, 0)}
            keterangan={`${persen(alur.tercatat, alur.total)}% dari semua batch`}
            meter={persen(alur.tercatat, alur.total)}
          />
          <KotakAngka ikon={ScanLine} label="Pindai QR hari ini" nilai={formatNumber(scan.today ?? 0, 0)} keterangan={selisih.teks} />
          <KotakAngka
            ikon={ShieldCheck}
            label="Pindaian terverifikasi"
            nilai={scan.total ? `${persen(scan.verified ?? 0, scan.total)}%` : '-'}
            keterangan={
              scan.total ? `${formatNumber(scan.verified ?? 0, 0)} dari ${formatNumber(scan.total, 0)} pindaian` : 'Belum ada pemindaian'
            }
          />
        </section>

        <ScanTidakWajar
          scan={alertScan}
          now={now}
          onUlang={load}
          onTandai={(id) => tandaiScan([id])}
          onTandaiBanyak={tandaiScan}
          ackId={ackId}
          galatTandai={galatTandai}
        />

        <AlurBatch alur={alur} />

        <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
          <Penolakan rejectedBy={batch.rejectedBy ?? {}} total={alur.ditolak} />
          <DaftarAlat devices={devices} problems={problems} now={now} />
        </div>

        <BatchTerbaru />
      </div>
    </>
  );
}

const NADA_TINDAKAN = {
  merah: { Ikon: XCircle, kelas: 'text-jp-merah-tanah' },
  kuning: { Ikon: AlertTriangle, kelas: 'text-jp-amber-teks' },
  info: { Ikon: Info, kelas: 'text-jp-abu-teks' },
};

const KELAS_AKSI_TINDAKAN =
  'inline-flex min-h-[44px] shrink-0 items-center self-start text-sm font-bold text-jp-hijau-tua underline underline-offset-4 sm:self-center';

function PerluTindakan({ daftar }) {
  return (
    <Seksi aria-labelledby="judul-tindakan">
      <JudulSeksi id="judul-tindakan">Perlu tindakan</JudulSeksi>
      {daftar.length === 0 ? (
        <p className="text-sm text-jp-abu-teks">Tidak ada yang perlu ditindaklanjuti.</p>
      ) : (
        <ul className="divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">
          {daftar.map((t) => {
            const { Ikon, kelas } = NADA_TINDAKAN[t.nada] ?? NADA_TINDAKAN.info;
            return (
              <li key={t.id} className="flex items-start gap-3 py-3">
                <Ikon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${kelas}`} />
                <div className="flex min-w-0 flex-1 flex-col gap-x-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-bold text-jp-tinta">{t.judul}</p>
                    <p className="text-sm text-jp-abu-teks">{t.arti}</p>
                  </div>
                  {/* "#..." = bagian di halaman ini; Link router tidak menggulir ke sana. */}
                  {t.ke.startsWith('#') ? (
                    <a href={t.ke} className={KELAS_AKSI_TINDAKAN}>
                      {t.aksi}
                    </a>
                  ) : (
                    <Link to={t.ke} className={KELAS_AKSI_TINDAKAN}>
                      {t.aksi}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Seksi>
  );
}

// Alert dari Backend services/scanAnomali.js: batch ditolak yang QR-nya masih
// dipindai, scan jauh melebihi jumlah kemasan, dan lonjakan scan. Hanya yang
// belum ditangani; yang sudah ditandai hilang dari sini.
function ScanTidakWajar({ scan, now, onUlang, onTandai, onTandaiBanyak, ackId, galatTandai }) {
  const masalah = (scan?.items ?? []).map(alertKeMasalah);
  const grup = kelompokkanMasalah(masalah);
  return (
    <Seksi id="pindaian-tidak-wajar" aria-labelledby="judul-scan" className="scroll-mt-24">
      <JudulSeksi id="judul-scan" keterangan="Dibaca dari pola pemindaian QR konsumen. Tanpa data pribadi pemindai.">
        Pemindaian QR tidak wajar
      </JudulSeksi>
      {galatTandai && (
        <div className="mb-3">
          <Banner nada="galat">{galatTandai}</Banner>
        </div>
      )}
      {scan === null ? (
        <Galat pesan="Gagal memuat alert pemindaian QR." onUlang={onUlang} />
      ) : masalah.length === 0 ? (
        <p className="text-sm text-jp-abu-teks">Tidak ada pemindaian QR yang mencurigakan.</p>
      ) : (
        <div>
          <RingkasTingkat daftar={masalah} />
          <DaftarGrupMasalah>
            {grup.map((g) => (
              <GrupMasalah key={g.kunci} grup={g} defs={[]} now={now} onTandai={onTandai} onTandaiBanyak={onTandaiBanyak} ackId={ackId} />
            ))}
          </DaftarGrupMasalah>
          {scan.total > masalah.length && (
            <p className="mt-2 text-sm text-jp-abu-teks">
              Menampilkan {masalah.length} terbaru dari {formatNumber(scan.total, 0)} alert. Tandai yang sudah ditangani untuk melihat sisanya.
            </p>
          )}
        </div>
      )}
    </Seksi>
  );
}

function AlurBatch({ alur }) {
  const semua = [...alur.tahap, ...alur.lain];
  return (
    <Seksi aria-labelledby="judul-alur">
      <JudulSeksi id="judul-alur">Perjalanan batch</JudulSeksi>

      {/* Satu keseluruhan, dipecah per tahap; angka lengkapnya di daftar di bawah. */}
      <div className="flex h-3 w-full gap-0.5 bg-jp-hijau-muda" role="img" aria-label="Sebaran batch per tahap">
        {semua
          .filter((t) => t.jumlah > 0)
          .map((t) => (
            <div key={t.status} className={WARNA_TAHAP[t.status]} style={{ flexGrow: t.jumlah, flexBasis: 0 }} title={`${t.judul}: ${t.jumlah}`} />
          ))}
      </div>

      {/* Laporan QA, QA-03: di ponsel, timeline vertikal ringkas (satu baris per
          tahap) supaya seluruh tahap terlihat tanpa scroll; tahap berjumlah 0
          ditampilkan redup. Kolom mendatar hanya mulai layar sm. */}
      <ol className="mt-4 sm:hidden" aria-label="Tahap perjalanan batch">
        {alur.tahap.map((t, i) => (
          <li key={t.status} className="relative">
            {i < alur.tahap.length - 1 && (
              <span aria-hidden="true" className="absolute left-[7px] top-6 bottom-0 w-0.5 bg-jp-hijau-garis" />
            )}
            <Link
              to={`/admin/batch?status=${t.status}`}
              className={`flex min-h-[44px] items-center gap-3 rounded-lg pr-1 ${t.jumlah ? '' : 'opacity-60'}`}
            >
              <span aria-hidden="true" className={`relative size-4 shrink-0 rounded-full border-2 border-white ring-1 ring-jp-hijau-garis ${WARNA_TAHAP[t.status]}`} />
              <span className="min-w-0 flex-1">
                <span className="text-xs font-bold uppercase tracking-wide text-jp-hijau-sekunder">Tahap {i + 1} </span>
                <span className="text-sm font-bold text-jp-hijau-tua">{t.judul}</span>
              </span>
              <span className="font-heading text-lg font-bold text-jp-hijau-tua">{t.jumlah}</span>
              <ChevronRight className="size-4 shrink-0 text-jp-hijau-nonaktif" aria-hidden="true" />
            </Link>
          </li>
        ))}
        {alur.lain.map((t, i) => (
          <li key={t.status} className={i === 0 ? 'mt-1 border-t border-jp-hijau-garis pt-1' : ''}>
            <Link
              to={`/admin/batch?status=${t.status}`}
              className={`flex min-h-[44px] items-center gap-3 rounded-lg pr-1 ${t.jumlah ? '' : 'opacity-60'}`}
            >
              <span aria-hidden="true" className={`size-4 shrink-0 rounded-full ${WARNA_TAHAP[t.status]}`} />
              <span className="min-w-0 flex-1 text-sm font-bold text-jp-hijau-tua">{t.judul}</span>
              <span className={`font-heading text-lg font-bold ${t.status === 'rejected' && t.jumlah ? 'text-jp-merah-tanah' : 'text-jp-hijau-tua'}`}>{t.jumlah}</span>
              <ChevronRight className="size-4 shrink-0 text-jp-hijau-nonaktif" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ol>

      <ol className="hidden grid-cols-7 divide-x divide-jp-hijau-garis border-b border-jp-hijau-garis sm:grid" aria-label="Tahap perjalanan batch">
        {semua.map((t) => (
          <li key={t.status} className="min-w-0">
            <Link
              to={`/admin/batch?status=${t.status}`}
              className="group flex h-full flex-col px-3 py-4 hover:bg-jp-putih focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-jp-amber"
            >
              <span className={`font-heading text-2xl font-bold tabular-nums ${t.status === 'rejected' && t.jumlah ? 'text-jp-merah-tanah' : 'text-jp-tinta'}`}>
                {t.jumlah}
              </span>
              <span className="mt-1 flex items-baseline gap-2 text-sm text-jp-tinta">
                <span aria-hidden="true" className={`size-2.5 shrink-0 ${WARNA_TAHAP[t.status]}`} />
                <span className="group-hover:underline">{t.judul}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </Seksi>
  );
}

function Penolakan({ rejectedBy, total }) {
  const daftar = SUMBER_PENOLAKAN.map((s) => ({ ...s, jumlah: rejectedBy[s.kunci] ?? 0 })).sort((a, b) => b.jumlah - a.jumlah);
  return (
    <Seksi aria-labelledby="judul-penolakan">
      <JudulSeksi
        id="judul-penolakan"
        aksi={
          total > 0 && (
            <Link to="/admin/batch?status=rejected" className="text-sm text-jp-hijau-tua underline underline-offset-4">
              Lihat {total} batch
            </Link>
          )
        }
      >
        Kenapa batch ditolak
      </JudulSeksi>
      {total === 0 ? (
        <p className="text-sm text-jp-abu-teks">Belum ada batch yang ditolak.</p>
      ) : (
        <ul className="divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">
          {daftar.map((d) => (
            <li key={d.kunci} className="grid min-h-[48px] grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
              <span className="text-jp-tinta">{d.judul}</span>
              <span aria-hidden="true" className="h-2 bg-jp-hijau-muda">
                <span className="block h-full bg-jp-hijau-sekunder" style={{ width: `${persen(d.jumlah, total)}%` }} />
              </span>
              <span className="text-right font-bold tabular-nums text-jp-tinta">{d.jumlah}</span>
            </li>
          ))}
        </ul>
      )}
    </Seksi>
  );
}

// Satu baris per alat. RiceGrader baru muncul sendiri di sini begitu mengirim
// data pertamanya (Backend services/iot.js mencatat perangkat otomatis).
function DaftarAlat({ devices, problems, now }) {
  const urut = urutkanAlat(devices, problems, now);
  return (
    <Seksi aria-labelledby="judul-alat">
      <JudulSeksi
        id="judul-alat"
        aksi={
          <Link to="/admin/iot" className="text-sm text-jp-hijau-tua underline underline-offset-4">
            {urut.length > MAKS_ALAT ? `Lihat semua ${urut.length} alat` : 'Buka monitoring'}
          </Link>
        }
      >
        Alat pemeriksa mutu
      </JudulSeksi>
      {urut.length === 0 ? (
        <p className="text-sm text-jp-abu-teks">Belum ada alat terdaftar.</p>
      ) : (
        <ul className="divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">
          {urut.slice(0, MAKS_ALAT).map(({ alat, status }) => (
            <li key={alat.deviceId}>
              <Link
                to={`/admin/iot?alat=${encodeURIComponent(alat.deviceId)}`}
                className="group flex min-h-[48px] flex-wrap items-center justify-between gap-x-4 gap-y-0.5 py-2 hover:bg-jp-putih focus-visible:outline-2 focus-visible:outline-jp-amber"
              >
                <span className="min-w-0 truncate text-sm font-bold text-jp-tinta group-hover:underline">{alat.label || alat.deviceId}</span>
                <span className="flex items-baseline gap-4">
                  {alat.lastSeenAt && <span className="text-xs text-jp-abu-teks">{relatif(alat.lastSeenAt, now)}</span>}
                  <TandaStatus nada={status.nada} label={status.label} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Seksi>
  );
}

// Lima batch terakhir. Pencarian dan saringan ada di /admin/batch.
function BatchTerbaru() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    api
      .get('/batches', { params: { page: 1, limit: JUMLAH_BATCH_TERBARU, isTest: false } })
      .then((response) => {
        setItems(response.data?.data?.items ?? []);
        setError(null);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat batch terbaru.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section aria-labelledby="judul-batch-terbaru">
      <JudulSeksi
        id="judul-batch-terbaru"
        aksi={
          <Link to="/admin/batch" className="text-sm text-jp-hijau-tua underline underline-offset-4">
            Lihat semua
          </Link>
        }
      >
        Batch terbaru
      </JudulSeksi>

      {!items && !error && <Pemuat teks="Memuat batch..." />}
      {error && <Galat pesan={error} onUlang={load} />}
      {!error && items?.length === 0 && <p className="text-sm text-jp-abu-teks">Belum ada batch.</p>}

      {!error && items?.length > 0 && (
        <>
          <ul className="divide-y divide-jp-hijau-garis border-b border-t border-jp-hijau-garis border-t-jp-hijau-tua sm:hidden">
            {items.map((b) => (
              <li key={b.batchId}>
                <Link to={`/admin/batch/${b.batchId}`} className="block py-3">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-jp-tinta">
                      #{b.tokenId} <span className="font-normal">{b.riceVariety}</span>
                    </span>
                    <span className="text-xs text-jp-abu-teks">{formatDate(b.harvestDate)}</span>
                  </span>
                  <span className="mt-1 block">
                    <StatusBatch batch={b} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <table className={`hidden sm:table ${TABEL.tabel}`}>
            <thead>
              <tr>
                <th className={TABEL.judul}>Batch</th>
                <th className={TABEL.judul}>Varietas</th>
                <th className={TABEL.judul}>Status</th>
                <th className={TABEL.judul}>Panen</th>
              </tr>
            </thead>
            <tbody>
              {items.map((b) => (
                <tr key={b.batchId} className={TABEL.baris}>
                  <td className={TABEL.sel}>
                    <Link to={`/admin/batch/${b.batchId}`} className="font-bold text-jp-hijau-tua underline underline-offset-4">
                      #{b.tokenId}
                    </Link>
                  </td>
                  <td className={TABEL.sel}>{b.riceVariety}</td>
                  <td className={TABEL.sel}>
                    <StatusBatch batch={b} />
                  </td>
                  <td className={`${TABEL.sel} tabular-nums`}>{formatDate(b.harvestDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

const REPORT_TYPES = [
  { value: 'monthly', label: 'Laporan Bulanan Batch', arti: 'Semua batch yang didaftarkan pada bulan itu.', endpoint: '/reports/monthly', fileBase: 'jejakpangan-batch' },
  { value: 'rejections', label: 'Laporan Penolakan', arti: 'Batch yang ditolak beserta alasan dan pihak yang menolak.', endpoint: '/reports/rejections', fileBase: 'jejakpangan-penolakan' },
];

// Dua jenis laporan (instruksi sesi poin 1, T15/`GET /reports/rejections`
// ditutup di user-flow.md bagian 8.2). CSV, JSON, dan PDF sama-sama diunduh
// sebagai file (bukan ditampilkan inline) -- konsisten dengan nama file
// yang sudah ditentukan backend untuk CSV/PDF (kontrak-api.md bagian 2.5).
// PDF dibuat backend (services/laporanPdf.js), bukan dicetak dari browser.
const FORMATS = ['csv', 'json', 'pdf'];

function ExportSection() {
  const [open, setOpen] = useState(false);
  const [reportType, setReportType] = useState('monthly');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [format, setFormat] = useState('csv');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const tutup = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', tutup);
    return () => document.removeEventListener('keydown', tutup);
  }, [open]);

  const handleExport = async (e) => {
    e.preventDefault();
    setError('');
    const report = REPORT_TYPES.find((r) => r.value === reportType);
    setBusy(true);
    try {
      const response = await api.get(report.endpoint, {
        params: { month, format },
        responseType: 'blob',
      });
      const blob = response.data;
      const filename = `${report.fileBase}-${month}.${format}`;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setOpen(false);
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal mengunduh laporan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Tombol varian="kedua" onClick={() => setOpen(true)}>
        <FileDown className="size-4" aria-hidden="true" /> Unduh laporan
      </Tombol>

      {open && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-jp-hijau-tua/40 sm:p-4"
          // Backdrop hanya untuk mouse; keyboard menutup lewat Escape dan tombol Tutup.
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="judul-unduh" className="w-full sm:max-w-md sm:rounded-md bg-jp-krem border border-jp-hijau-garis p-5 pb-8 sm:pb-5">
            <div className="flex items-center justify-between mb-1">
              <h3 id="judul-unduh" className="font-heading font-bold text-lg text-jp-hijau-tua">
                Unduh laporan
              </h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="min-h-[44px] min-w-[44px] flex items-center justify-center text-jp-hijau-sekunder">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-jp-abu-teks mb-4">CSV bisa langsung dibuka di Excel. JSON untuk diolah program lain. PDF siap dicetak atau dibagikan.</p>

            <form onSubmit={handleExport} className="flex flex-col gap-4">
              {error && <Banner nada="galat">{error}</Banner>}

              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-jp-hijau-tua mb-1">Jenis laporan</legend>
                {REPORT_TYPES.map((r) => (
                  <label
                    key={r.value}
                    className={`grid grid-cols-[auto_1fr] items-start gap-x-3 rounded-md border p-3 cursor-pointer ${
                      reportType === r.value ? 'border-jp-hijau-tua bg-jp-putih' : 'border-jp-hijau-garis'
                    }`}
                  >
                    <input type="radio" name="jenis" value={r.value} checked={reportType === r.value} onChange={() => setReportType(r.value)} className="row-span-2 mt-1 accent-jp-hijau-tua" />
                    <span className="col-start-2 text-sm font-medium text-jp-hijau-tua">{r.label}</span>
                    <span className="col-start-2 text-xs text-jp-hijau-sekunder">{r.arti}</span>
                  </label>
                ))}
              </fieldset>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="bulan-laporan" className="text-sm font-medium text-jp-hijau-tua">
                  Bulan
                </label>
                <input
                  id="bulan-laporan"
                  type="month"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  required
                  className={kelasInput()}
                />
              </div>

              <fieldset className="flex flex-col gap-1.5">
                <legend className="text-sm font-medium text-jp-hijau-tua mb-1">Format</legend>
                <div className="flex gap-2">
                  {FORMATS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={format === f}
                      onClick={() => setFormat(f)}
                      className={`flex-1 min-h-[44px] rounded-md border text-sm font-medium uppercase transition-colors ${
                        format === f ? 'bg-jp-hijau-tua text-jp-krem border-jp-hijau-tua' : 'border-jp-hijau-garis text-jp-hijau-tua bg-jp-putih'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </fieldset>

              <Tombol type="submit" penuh disabled={busy}>
                {busy ? 'Mengunduh...' : 'Unduh'}
              </Tombol>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
