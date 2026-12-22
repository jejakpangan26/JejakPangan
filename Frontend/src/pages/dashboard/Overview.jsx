import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  FileDown,
  Info,
  Link2,
  Package,
  ScanLine,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import StatusPill from '../../components/pabrik/StatusPill';
import SimulatedBadge from '../../components/SimulatedBadge';
import ErrorState from '../../components/ErrorState';
import PilStatus from '../../components/iot/PilStatus';
import api from '../../services/api';
import useAuthStore from '../../store/useAuthStore';
import { formatDate, formatNumber } from '../../utils/format';
import { STATUS_LABEL } from '../../utils/batchStatus';
import { relatif, ringkasSemua, statusAlat } from '../../utils/iotMonitor';
import { alurBatch, perluTindakan, persen, sapaan, selisihHarian, SUMBER_PENOLAKAN } from '../../utils/ringkasan';
import { KOTAK } from '../../utils/nadaKelas';

const POLL_MS = 30_000;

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
const JAM = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });

const judulBagian = 'font-heading font-bold text-lg text-jp-hijau-tua';

// L12. Ringkasan admin -- `/admin` (user-flow.md bagian 3.4 dan 5).
// Dibaca dari atas: apa yang perlu ditindaklanjuti, angka kunci, lalu
// perjalanan batch, penolakan, alat IoT, dan batch terbaru. Polling 30 detik.
export default function Overview() {
  const nama = useAuthStore((s) => s.user?.name);
  const [summary, setSummary] = useState(null);
  const [iotStatus, setIotStatus] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const [diperbarui, setDiperbarui] = useState(() => Date.now());
  const timerRef = useRef(null);

  const load = useCallback(() => {
    Promise.all([api.get('/reports/summary'), api.get('/iot/monitor').catch(() => null)])
      .then(([summaryRes, iotRes]) => {
        setSummary(summaryRes.data?.data ?? null);
        if (iotRes) setIotStatus(iotRes.data?.data ?? null);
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

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !summary) {
    return <ErrorState message={error} onRetry={load} />;
  }

  const now = diperbarui;
  const batch = summary?.batch ?? { total: 0, byStatus: {}, rejectedBy: {} };
  const scan = summary?.scan ?? {};
  const alur = alurBatch(batch);
  const devices = iotStatus?.devices ?? [];
  const problems = iotStatus?.problems ?? [];
  const alatIot = ringkasSemua(devices, problems, now);
  const tindakan = perluTindakan({ summary, alat: alatIot, masalah: problems });
  const selisih = selisihHarian(scan.today ?? 0, scan.yesterday ?? 0);
  const namaDepan = nama ? nama.split(' ')[0] : 'Admin';

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-sm text-jp-hijau-sekunder">{TANGGAL.format(now)}</p>
          <h1 className="font-heading text-[26px] font-bold leading-tight tracking-[-0.02em] text-jp-tinta sm:text-[32px]">
            {sapaan(new Date(now))}, {namaDepan}
          </h1>
          <p className="text-sm text-jp-hijau-sekunder flex items-center gap-1.5 mt-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            Diperbarui {JAM.format(now)} WIB · otomatis tiap 30 detik
          </p>
        </div>
        <ExportSection />
      </header>

      {stale && (
        <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm" role="status">
          Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.
        </div>
      )}

      <PerluTindakan daftar={tindakan} />

      <section aria-label="Angka kunci" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile ikon={Package} label="Total batch" nilai={formatNumber(alur.total, 0)} keterangan={`${alur.berjalan} sedang berjalan · ${alur.ditolak} ditolak`} />
        <StatTile
          ikon={Link2}
          label="Tercatat di blockchain"
          nilai={formatNumber(alur.tercatat, 0)}
          keterangan={`${persen(alur.tercatat, alur.total)}% dari semua batch`}
          meter={persen(alur.tercatat, alur.total)}
        />
        <StatTile
          ikon={ScanLine}
          label="Pindai QR hari ini"
          nilai={formatNumber(scan.today ?? 0, 0)}
          keterangan={selisih.teks}
          arah={selisih.arah}
        />
        <StatTile
          ikon={ShieldCheck}
          label="Pindaian terverifikasi"
          nilai={scan.total ? `${persen(scan.verified ?? 0, scan.total)}%` : '–'}
          keterangan={
            scan.total
              ? `${formatNumber(scan.verified ?? 0, 0)} dari ${formatNumber(scan.total, 0)} pindaian cocok dengan blockchain`
              : 'Belum ada pemindaian'
          }
        />
      </section>

      <AlurBatch alur={alur} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Penolakan rejectedBy={batch.rejectedBy ?? {}} total={alur.ditolak} />
        <KartuAlat devices={devices} problems={problems} ringkas={alatIot} now={now} />
      </div>

      <RecentBatchesTable />
    </div>
  );
}

const IKON_NADA = { merah: XCircle, kuning: AlertTriangle, info: Info };
const KOTAK_NADA = { ...KOTAK, info: 'bg-white border-jp-hijau-garis' };

function PerluTindakan({ daftar }) {
  return (
    <section aria-labelledby="judul-tindakan">
      <h2 id="judul-tindakan" className={`${judulBagian} mb-2`}>
        Perlu tindakan
      </h2>
      {daftar.length === 0 ? (
        <div className={`rounded-xl border p-4 flex items-center gap-3 ${KOTAK.hijau}`}>
          <CheckCircle2 className="w-6 h-6 text-jp-hijau-tua shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold text-jp-hijau-tua">Semua aman</p>
            <p className="text-sm text-jp-hijau-tua">Tidak ada alat bermasalah, peringatan, atau batch yang tertahan.</p>
          </div>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {daftar.map((t) => {
            const Ikon = IKON_NADA[t.nada] ?? Info;
            return (
              <li key={t.id} className={`rounded-xl border p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${KOTAK_NADA[t.nada]}`}>
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <Ikon
                    className={`w-5 h-5 shrink-0 mt-0.5 ${t.nada === 'merah' ? 'text-jp-merah-tanah' : 'text-jp-hijau-tua'}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-jp-hijau-tua">{t.judul}</p>
                    <p className="text-sm text-jp-hijau-tua">{t.arti}</p>
                  </div>
                </div>
                <Link
                  to={t.ke}
                  className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg bg-jp-hijau-tua text-jp-krem text-sm font-medium hover:opacity-90"
                >
                  {t.aksi}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function StatTile({ ikon: Ikon, label, nilai, keterangan, meter, arah }) {
  const ArahIkon = arah === 'naik' ? ArrowUpRight : arah === 'turun' ? ArrowDownRight : null;
  return (
    <div className="rounded-xl border border-jp-hijau-garis bg-white p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="w-8 h-8 rounded-lg bg-jp-hijau-muda flex items-center justify-center shrink-0">
          <Ikon className="w-4 h-4 text-jp-hijau-tua" aria-hidden="true" />
        </span>
        <p className="text-sm text-jp-hijau-sekunder leading-tight">{label}</p>
      </div>
      <p className="font-heading font-bold text-3xl text-jp-hijau-tua">{nilai}</p>
      {typeof meter === 'number' && (
        <div className="h-1.5 rounded-full bg-jp-hijau-muda overflow-hidden" aria-hidden="true">
          <div className="h-full rounded-full bg-jp-hijau-tua" style={{ width: `${meter}%` }} />
        </div>
      )}
      <p className="text-xs text-jp-hijau-sekunder flex items-start gap-1">
        {ArahIkon && <ArahIkon className={`w-3.5 h-3.5 shrink-0 ${arah === 'naik' ? 'text-jp-hijau-tua' : ''}`} aria-hidden="true" />}
        {keterangan}
      </p>
    </div>
  );
}

function AlurBatch({ alur }) {
  const semua = [...alur.tahap, ...alur.lain].filter((t) => t.jumlah > 0);
  return (
    <section className="rounded-2xl border border-jp-hijau-garis bg-white p-4 sm:p-5" aria-labelledby="judul-alur">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="judul-alur" className={judulBagian}>
          Perjalanan batch
        </h2>
        <p className="text-sm text-jp-hijau-sekunder">{formatNumber(alur.total, 0)} batch · pilih tahap untuk melihat daftarnya</p>
      </div>

      {/* Satu keseluruhan, dipecah per tahap; angka lengkapnya di daftar di bawah. */}
      <div className="mt-4 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-jp-hijau-muda" role="img" aria-label="Sebaran batch per tahap">
        {semua.map((t) => (
          <div key={t.status} className={`${WARNA_TAHAP[t.status]} h-full`} style={{ flexGrow: t.jumlah, flexBasis: 0 }} title={`${t.judul}: ${t.jumlah}`} />
        ))}
      </div>

      {/* Laporan QA, QA-03: di ponsel, timeline vertikal ringkas (satu baris per
          tahap) supaya seluruh tahap terlihat tanpa scroll; tahap berjumlah 0
          ditampilkan redup. Kartu besar hanya mulai layar sm. */}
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

      <ol className="mt-4 hidden gap-2 sm:grid sm:grid-cols-5">
        {alur.tahap.map((t, i) => (
          <li key={t.status} className="relative">
            <Link
              to={`/admin/batch?status=${t.status}`}
              className="group relative h-full overflow-hidden flex items-center sm:items-start sm:flex-col gap-3 sm:gap-1 rounded-xl border border-jp-hijau-garis bg-jp-krem py-3 pl-5 pr-3 sm:pt-4 sm:pl-3 hover:border-jp-hijau-tua transition-colors"
            >
              {/* Warna tahap sebagai penanda di tepi kartu; teksnya tetap di latar terang. */}
              <span className={`absolute left-0 top-0 h-full w-1.5 sm:h-1.5 sm:w-full ${WARNA_TAHAP[t.status]}`} aria-hidden="true" />
              <span className="flex flex-col items-center sm:items-start shrink-0 w-12 sm:w-auto">
                <span className="text-[11px] font-bold uppercase tracking-wide text-jp-hijau-sekunder">Tahap {i + 1}</span>
                <span className="font-heading font-bold text-2xl text-jp-hijau-tua">{t.jumlah}</span>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-jp-hijau-tua group-hover:underline">{t.judul}</span>
                <span className="block text-xs text-jp-hijau-sekunder">{t.arti}</span>
              </span>
            </Link>
            {i < alur.tahap.length - 1 && (
              <ChevronRight
                className="hidden sm:block absolute top-1/2 -right-2.5 -translate-y-1/2 w-4 h-4 text-jp-hijau-nonaktif z-10 bg-white rounded-full"
                aria-hidden="true"
              />
            )}
          </li>
        ))}
      </ol>

      <div className="mt-2 hidden gap-2 sm:grid sm:grid-cols-2">
        {alur.lain.map((t) => (
          <Link
            key={t.status}
            to={`/admin/batch?status=${t.status}`}
            className="group flex items-center gap-3 rounded-xl border border-jp-hijau-garis p-3 hover:border-jp-hijau-tua transition-colors"
          >
            <span className={`w-3 h-3 rounded-full shrink-0 ${WARNA_TAHAP[t.status]}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-jp-hijau-tua group-hover:underline">{t.judul}</span>
              <span className="block text-xs text-jp-hijau-sekunder">{t.arti}</span>
            </span>
            <span className={`font-heading font-bold text-xl ${t.status === 'rejected' && t.jumlah ? 'text-jp-merah-tanah' : 'text-jp-hijau-tua'}`}>{t.jumlah}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Penolakan({ rejectedBy, total }) {
  const daftar = SUMBER_PENOLAKAN.map((s) => ({ ...s, jumlah: rejectedBy[s.kunci] ?? 0 })).sort((a, b) => b.jumlah - a.jumlah);
  const terbesar = Math.max(1, ...daftar.map((d) => d.jumlah));
  return (
    <section className="rounded-2xl border border-jp-hijau-garis bg-white p-4 sm:p-5" aria-labelledby="judul-penolakan">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="judul-penolakan" className={judulBagian}>
          Kenapa batch ditolak
        </h2>
        <span className="text-sm text-jp-hijau-sekunder">{total} batch</span>
      </div>
      {total === 0 ? (
        <p className="mt-3 text-sm text-jp-hijau-sekunder">Belum ada batch yang ditolak.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {daftar.map((d) => (
            <li key={d.kunci}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-jp-hijau-tua">{d.judul}</span>
                <span className="font-bold text-jp-hijau-tua tabular-nums">
                  {d.jumlah} <span className="font-normal text-jp-hijau-sekunder">({persen(d.jumlah, total)}%)</span>
                </span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-jp-hijau-muda overflow-hidden" aria-hidden="true">
                <div className="h-full rounded-full bg-jp-hijau-sekunder" style={{ width: `${(d.jumlah / terbesar) * 100}%` }} />
              </div>
              <p className="mt-1 text-xs text-jp-hijau-sekunder">{d.arti}</p>
            </li>
          ))}
        </ul>
      )}
      <Link to="/admin/batch?status=rejected" className="mt-3 inline-flex min-h-[44px] items-center gap-1 text-sm font-medium text-jp-hijau-tua underline">
        Lihat batch yang ditolak
      </Link>
    </section>
  );
}

function KartuAlat({ devices, problems, ringkas, now }) {
  const utama = devices.find((d) => d.isMillDevice) ?? devices[0] ?? null;
  const status = utama ? statusAlat(utama, problems, now) : null;
  return (
    <section className="rounded-2xl border border-jp-hijau-garis bg-white p-4 sm:p-5 flex flex-col gap-3" aria-labelledby="judul-alat">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="judul-alat" className={judulBagian}>
          Alat pemeriksa mutu
        </h2>
        <span className="text-sm text-jp-hijau-sekunder">{ringkas.total} alat</span>
      </div>
      {utama ? (
        <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-3 flex flex-col gap-2">
          <div className="flex items-start justify-between gap-2">
            <p className="font-bold text-jp-hijau-tua flex items-center gap-1.5 min-w-0">
              <Cpu className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{utama.label || utama.deviceId}</span>
            </p>
            <PilStatus nada={status.nada} label={status.label} />
          </div>
          <p className="text-sm text-jp-hijau-tua">{status.alasan}</p>
          {/* Waktu data terakhir hanya ditulis bila belum disebut di alasan status. */}
          {(() => {
            const fakta = [
              utama.lastSeenAt && !status.alasan.includes('Data terakhir') ? `Data terakhir ${relatif(utama.lastSeenAt, now)}` : null,
              utama.activeBatch && !status.alasan.includes(`#${utama.activeBatch.tokenId}`) ? `Batch #${utama.activeBatch.tokenId} sedang digiling` : null,
            ].filter(Boolean);
            return fakta.length ? <p className="text-xs text-jp-hijau-sekunder">{fakta.join(' · ')}</p> : null;
          })()}
        </div>
      ) : (
        <p className="text-sm text-jp-hijau-sekunder">Belum ada alat terdaftar.</p>
      )}
      {ringkas.total > 1 && (
        <p className="text-sm text-jp-hijau-tua">
          {ringkas.bermasalah} bermasalah · {ringkas.perluDicek} perlu dicek · {ringkas.aktifHariIni} mengirim data hari ini
        </p>
      )}
      <Link
        to="/admin/iot"
        className="self-start inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-lg border border-jp-hijau-tua text-jp-hijau-tua text-sm font-medium hover:bg-jp-hijau-muda"
      >
        Buka gambar alat & monitoring
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

function RecentBatchesTable() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    api
      .get('/batches', {
        params: { page, limit: 10, status: status || undefined, q: q || undefined },
      })
      .then((response) => {
        const data = response.data?.data ?? {};
        setItems(data.items ?? []);
        setMeta(data.meta ?? null);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat batch terbaru.'))
      .finally(() => setLoading(false));
  }, [page, status, q]);

  useEffect(() => {
    const timer = setTimeout(load, q ? 350 : 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  return (
    <section aria-labelledby="judul-batch-terbaru">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 id="judul-batch-terbaru" className={judulBagian}>
          Batch terbaru
        </h2>
        <Link to="/admin/batch" className="min-h-[44px] inline-flex items-center text-sm text-jp-hijau-tua underline shrink-0">
          Lihat semua
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-jp-hijau-sekunder absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Cari catatan atau nomor batch mitra"
            aria-label="Cari batch"
            className="w-full min-h-[44px] pl-9 pr-4 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua text-sm focus:outline-none focus:border-jp-amber focus:ring-1 focus:ring-jp-amber"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Saring status"
          className="min-h-[44px] px-3 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua text-sm"
        >
          <option value="">Semua status</option>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {loading && !items && (
        <div className="flex justify-center py-8">
          <div className="w-6 h-6 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!error && items && items.length === 0 && !loading && (
        <p className="text-center text-jp-hijau-sekunder py-8 text-sm">Tidak ada batch yang cocok.</p>
      )}

      {!error && items && items.length > 0 && (
        // Saat memuat ulang, daftar lama tetap tampil samar (tanpa lompatan tata letak).
        <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <ul className="sm:hidden flex flex-col gap-2">
            {items.map((b) => (
              <li key={b.batchId}>
                <Link to={`/admin/batch/${b.batchId}`} className="block rounded-xl border border-jp-hijau-garis bg-white p-3 hover:border-jp-hijau-tua">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-jp-hijau-tua">#{b.tokenId}</span>
                    <span className="text-xs text-jp-hijau-sekunder">Panen {formatDate(b.harvestDate)}</span>
                  </div>
                  <p className="text-sm text-jp-hijau-tua">{b.riceVariety}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusPill status={b.status} label={b.statusLabel} />
                    {b.chain?.simulated && <SimulatedBadge />}
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          <div className="hidden sm:block rounded-xl border border-jp-hijau-garis bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-jp-hijau-garis text-left bg-jp-krem">
                  <th className="px-4 py-2.5 text-xs font-medium text-jp-hijau-sekunder">Batch</th>
                  <th className="px-4 py-2.5 text-xs font-medium text-jp-hijau-sekunder">Varietas</th>
                  <th className="px-4 py-2.5 text-xs font-medium text-jp-hijau-sekunder">Status</th>
                  <th className="px-4 py-2.5 text-xs font-medium text-jp-hijau-sekunder">Panen</th>
                </tr>
              </thead>
              <tbody>
                {items.map((b) => (
                  <tr key={b.batchId} className="border-b border-jp-hijau-garis last:border-0 hover:bg-jp-krem">
                    <td className="px-4 py-2.5">
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <Link to={`/admin/batch/${b.batchId}`} className="text-jp-hijau-tua underline font-medium">
                          #{b.tokenId}
                        </Link>
                        {b.chain?.simulated && <SimulatedBadge />}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-jp-hijau-tua">{b.riceVariety}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={b.status} label={b.statusLabel} />
                    </td>
                    <td className="px-4 py-2.5 text-jp-hijau-tua tabular-nums">{formatDate(b.harvestDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!error && meta && (meta.hasNext || meta.hasPrev) && (
        <div className="flex items-center justify-between gap-2 pt-3">
          <button
            type="button"
            disabled={!meta.hasPrev}
            onClick={() => setPage((p) => p - 1)}
            className="min-h-[44px] px-3 flex items-center gap-1 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua text-sm disabled:opacity-40"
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
            className="min-h-[44px] px-3 flex items-center gap-1 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua text-sm disabled:opacity-40"
          >
            <span className="hidden sm:inline">Berikutnya</span> <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-jp-amber text-jp-hijau-tua font-medium text-sm hover:brightness-95 transition-all"
      >
        <FileDown className="w-4 h-4" aria-hidden="true" /> Unduh laporan
      </button>

      {open && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-jp-hijau-tua/40 sm:p-4"
          // Backdrop hanya untuk mouse; keyboard menutup lewat Escape dan tombol Tutup.
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="judul-unduh" className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-jp-krem border border-jp-hijau-garis p-5 pb-8 sm:pb-5">
            <div className="flex items-center justify-between mb-1">
              <h3 id="judul-unduh" className="font-heading font-bold text-lg text-jp-hijau-tua">
                Unduh laporan
              </h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" className="min-h-[44px] min-w-[44px] flex items-center justify-center text-jp-hijau-sekunder">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-jp-hijau-sekunder mb-4">CSV bisa langsung dibuka di Excel. JSON untuk diolah program lain. PDF siap dicetak atau dibagikan.</p>

            <form onSubmit={handleExport} className="flex flex-col gap-4">
              {error && (
                <div className="p-2.5 bg-jp-merah-muda border border-jp-merah-tanah rounded-lg text-jp-merah-tanah text-sm" role="alert">
                  {error}
                </div>
              )}

              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium text-jp-hijau-tua mb-1">Jenis laporan</legend>
                {REPORT_TYPES.map((r) => (
                  <label
                    key={r.value}
                    className={`grid grid-cols-[auto_1fr] items-start gap-x-3 rounded-lg border p-3 cursor-pointer ${
                      reportType === r.value ? 'border-jp-hijau-tua bg-white' : 'border-jp-hijau-garis'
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
                  className="w-full min-h-[44px] px-3 rounded-lg border border-jp-hijau-garis bg-white text-jp-hijau-tua"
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
                      className={`flex-1 min-h-[44px] rounded-lg border text-sm font-medium uppercase transition-colors ${
                        format === f ? 'bg-jp-hijau-tua text-jp-krem border-jp-hijau-tua' : 'border-jp-hijau-garis text-jp-hijau-tua bg-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </fieldset>

              <button type="submit" disabled={busy} className="w-full min-h-[48px] rounded-lg bg-jp-hijau-tua text-jp-krem font-medium disabled:opacity-70">
                {busy ? 'Mengunduh...' : 'Unduh'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
