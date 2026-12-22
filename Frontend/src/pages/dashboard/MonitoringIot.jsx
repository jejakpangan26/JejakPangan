import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Cpu, Info, RefreshCw, XCircle } from 'lucide-react';
import ErrorState from '../../components/ErrorState';
import PanelKembaran from '../../components/iot/PanelKembaran';
import PilStatus from '../../components/iot/PilStatus';
import api from '../../services/api';
import { formatDateTime, formatNumber } from '../../utils/format';
import {
  hitungPerTingkat,
  kelompokkanMasalah,
  LABEL_TINGKAT,
  bacaMetrik,
  batasNormal,
  formatNilai,
  jenisDariCatatan,
  jenisMasalah,
  masalahAktif,
  relatif,
  rincianMasalah,
  ringkasSemua,
  statusAlat,
} from '../../utils/iotMonitor';
import { KOTAK, TEKS, TITIK } from '../../utils/nadaKelas';

// L14. Monitoring alat IoT -- `/admin/iot`.
//
// Ditulis untuk Admin Sistem yang bukan orang teknis: setiap alat punya satu
// status dengan alasannya, setiap masalah punya "artinya" dan "yang perlu
// dilakukan". Semua kalimat itu dari utils/iotMonitor.js (teruji); data dari
// GET /iot/monitor dan GET /metrics/definitions.
//
// Bagian utamanya kembaran visual alat RiceGrader (components/iot/PanelKembaran
// + DiagramAlat, JointJS) sesuai dokumen Design IoT.
//
// Status tidak memakai online/offline: RiceGrader hanya mengirim data per
// sampel, tanpa sinyal "masih hidup", jadi yang ditampilkan adalah kapan data
// terakhir datang.

// Lebih rapat dari halaman lain supaya gambar alat terasa hidup; berhenti saat
// tab disembunyikan.
const POLL_MS = 15_000;

const NADA_TINGKAT = { bermasalah: 'merah', perhatian: 'kuning', info: 'biru' };
const URUT_STATUS = ['bermasalah', 'perlu_dicek', 'menunggu', 'normal', 'belum', 'diam'];

// Parameter yang diukur RiceGrader, ditampilkan di riwayat.
const PARAMETER_UTAMA = ['moistureContentPct', 'headRicePct', 'brokenGrainPct', 'menirPct'];
// Enam parameter kelas mutu SNI (Backend services/quality.js, ruleset v2).
const PARAMETER_MUTU = ['moistureContentPct', 'millingDegreePct', 'headRicePct', 'brokenGrainPct', 'menirPct', 'foreignMatterPct'];

const judulBagian = 'text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2';

export default function MonitoringIot() {
  const [data, setData] = useState(null);
  const [defs, setDefs] = useState([]);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const [memuat, setMemuat] = useState(false);
  const [dipilih, setDipilih] = useState(null);
  const [ackId, setAckId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef(null);

  // Tidak ada setState sinkron di sini: load() dipanggil dari efek polling.
  const load = useCallback(
    () =>
      api
        .get('/iot/monitor')
        .then((response) => {
          setData(response.data?.data ?? null);
          setError(null);
          setStale(false);
          setNow(Date.now());
        })
        .catch((err) => {
          setError(err.friendlyMessage || 'Gagal memuat data alat.');
          setStale(true);
        })
        .finally(() => setLoading(false)),
    []
  );

  // Tombol "Perbarui": putaran ikon hanya untuk permintaan dari tombol ini.
  const perbarui = () => {
    setMemuat(true);
    load().finally(() => setMemuat(false));
  };

  useEffect(() => {
    api
      .get('/metrics/definitions')
      .then((response) => setDefs(response.data?.data ?? []))
      .catch(() => {});
  }, []);

  // load() tidak pernah menolak (galat ditangani di dalamnya), jadi promisenya
  // sengaja diabaikan.
  useEffect(() => {
    void load();
    function schedule() {
      timerRef.current = setTimeout(() => {
        if (!document.hidden) void load();
        schedule();
      }, POLL_MS);
    }
    schedule();
    function onVisibilityChange() {
      if (!document.hidden) void load();
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [load]);

  // Beberapa alert sejenis ditandai sekaligus, lalu data dimuat ulang sekali.
  const tandaiBanyak = async (alertIds) => {
    setAckId('banyak');
    try {
      for (const alertId of alertIds) await api.post(`/alerts/${alertId}/acknowledge`);
    } catch {
      // Yang sudah berhasil tetap tercatat; admin bisa mencoba sisanya.
    } finally {
      await load();
      setAckId(null);
    }
  };

  const tandai = async (alertId) => {
    setAckId(alertId);
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      await load();
    } catch {
      // Tombol aktif lagi; admin bisa mencoba ulang.
    } finally {
      setAckId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div className="w-8 h-8 border-4 border-jp-amber border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error && !data) {
    return <ErrorState message={error} onRetry={load} />;
  }

  const devices = data?.devices ?? [];
  const problems = data?.problems ?? [];
  const ringkasan = ringkasSemua(devices, problems, now);
  const statusPer = Object.fromEntries(devices.map((d) => [d.deviceId, statusAlat(d, problems, now)]));
  const alatDipilih =
    devices.find((d) => d.deviceId === dipilih) ??
    [...devices].sort((a, b) => URUT_STATUS.indexOf(statusPer[a.deviceId].kode) - URUT_STATUS.indexOf(statusPer[b.deviceId].kode))[0] ??
    null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="font-heading text-[26px] font-bold leading-tight tracking-[-0.02em] text-jp-tinta sm:text-[32px]">Monitoring Alat IoT</h1>
          <p className="text-sm text-jp-hijau-sekunder max-w-2xl">
            Lihat kondisi alat pemeriksa mutu beras secara langsung: bagian mana yang bekerja, hasil ukur terakhirnya, dan masalah yang perlu
            ditangani.
          </p>
        </div>
        <button
          type="button"
          onClick={perbarui}
          disabled={memuat}
          className="self-start sm:self-auto inline-flex items-center gap-2 min-h-[44px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-sm text-jp-hijau-tua disabled:opacity-70"
        >
          <RefreshCw className={`w-4 h-4 ${memuat ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
          <span>
            Perbarui · data {relatif(data?.generatedAt, now)}
            <span className="block text-xs text-jp-hijau-sekunder text-left">otomatis tiap 15 detik</span>
          </span>
        </button>
      </div>

      {stale && (
        <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm" role="status">
          Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Angka label="Jumlah alat" nilai={ringkasan.total} sub={`${ringkasan.aktifHariIni} mengirim data hari ini`} />
        <Angka label="Bermasalah" nilai={ringkasan.bermasalah} nada={ringkasan.bermasalah ? 'merah' : null} sub="ada tanda kerusakan" />
        <Angka label="Perlu dicek" nilai={ringkasan.perluDicek} nada={ringkasan.perluDicek ? 'kuning' : null} sub="ada kejanggalan" />
        <Angka label="Masalah belum ditangani" nilai={ringkasan.masalahAktif} nada={ringkasan.masalahAktif ? 'kuning' : null} sub="semua alat & data" />
      </div>

      {devices.length > 1 && (
        <section>
          <h2 className={judulBagian}>Pilih alat ({devices.length})</h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {devices.map((d) => {
              const s = statusPer[d.deviceId];
              const aktif = alatDipilih?.deviceId === d.deviceId;
              return (
                <button
                  key={d.deviceId}
                  type="button"
                  onClick={() => setDipilih(d.deviceId)}
                  aria-pressed={aktif}
                  className={`shrink-0 min-h-[48px] text-left rounded-xl border-2 px-3 py-2 transition-colors ${
                    aktif ? 'border-jp-hijau-tua bg-jp-hijau-muda' : 'border-jp-hijau-garis bg-jp-krem hover:border-jp-hijau-tua'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-sm font-bold text-jp-hijau-tua">
                    <Cpu className="w-4 h-4" aria-hidden="true" />
                    {d.label || d.deviceId}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-jp-hijau-sekunder">
                    <span className={`w-2 h-2 rounded-full ${TITIK[s.nada]}`} aria-hidden="true" />
                    {s.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {alatDipilih && (
        <>
          <PanelKembaran
            key={alatDipilih.deviceId}
            alat={alatDipilih}
            problems={problems}
            defs={defs}
            now={now}
            generatedAt={data?.generatedAt}
            stale={stale}
          />
          {!alatDipilih.lastSeenAt && <PanduanBelumTerhubung alat={alatDipilih} />}
        </>
      )}

      <PerluDitangani problems={problems} defs={defs} now={now} onTandai={tandai} onTandaiBanyak={tandaiBanyak} ackId={ackId} />

      {alatDipilih && (
        <DataAlat
          key={`data-${alatDipilih.deviceId}`}
          alat={alatDipilih}
          masalah={problems.filter((p) => p.deviceId === alatDipilih.deviceId)}
          defs={defs}
          now={now}
          onTandai={tandai}
          ackId={ackId}
        />
      )}

      <ArtiStatus />
    </div>
  );
}

function Angka({ label, nilai, sub, nada }) {
  return (
    <div className={`rounded-xl border p-4 ${nada ? KOTAK[nada] : 'bg-jp-krem border-jp-hijau-garis'}`}>
      <p className="text-xs text-jp-hijau-sekunder">{label}</p>
      <p className={`text-2xl font-bold ${nada === 'merah' ? 'text-jp-merah-tanah' : 'text-jp-hijau-tua'}`}>{nilai}</p>
      {sub && <p className="text-xs text-jp-hijau-sekunder">{sub}</p>}
    </div>
  );
}

// Laporan QA, QA-02: alert dikelompokkan per jenis dengan penghitung, diberi
// tingkat (merah kritis, kuning peringatan, biru info), diurutkan dari yang
// kritis, dan bisa dilipat. Dalam keadaan tertutup kelompok tampil sebagai kartu
// bertumpuk, sehingga ringkasan tingkat terlihat tanpa scroll di layar 390 px.
function PerluDitangani({ problems, defs, now, onTandai, onTandaiBanyak, ackId }) {
  const [semua, setSemua] = useState(false);
  const daftar = semua ? problems : problems.filter((p) => masalahAktif(p, now));
  const grup = kelompokkanMasalah(daftar);
  const perTingkat = hitungPerTingkat(daftar);

  return (
    <section>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide">
          {semua ? 'Semua masalah (7 hari)' : 'Perlu ditangani'}
        </h2>
        <label className="flex items-center gap-2 text-xs text-jp-hijau-tua min-h-[32px]">
          <input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} className="w-4 h-4 accent-jp-hijau-tua" />
          Tampilkan juga yang sudah ditangani
        </label>
      </div>

      {daftar.length === 0 ? (
        <div className={`rounded-xl border p-4 flex items-center gap-2 ${KOTAK.hijau}`}>
          <CheckCircle2 className="w-5 h-5 text-jp-hijau-tua shrink-0" />
          <p className="text-sm text-jp-hijau-tua">
            {semua ? 'Tidak ada masalah dalam 7 hari terakhir.' : 'Tidak ada masalah yang perlu ditangani saat ini.'}
          </p>
        </div>
      ) : (
        <>
          <ul className="mb-3 flex flex-wrap gap-2" aria-label="Ringkasan menurut tingkat">
            {['bermasalah', 'perhatian', 'info'].map((t) => (
              <li
                key={t}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                  perTingkat[t] ? `${KOTAK[NADA_TINGKAT[t]]} ${TEKS[NADA_TINGKAT[t]]}` : 'border-jp-hijau-garis text-jp-hijau-sekunder'
                }`}
              >
                <span aria-hidden="true" className={`size-2 rounded-full ${perTingkat[t] ? TITIK[NADA_TINGKAT[t]] : 'bg-jp-hijau-nonaktif'}`} />
                {perTingkat[t]} {LABEL_TINGKAT[t]}
              </li>
            ))}
          </ul>
          <ul className="flex flex-col gap-3">
            {grup.map((g) => (
              <GrupMasalah
                key={g.kunci}
                grup={g}
                defs={defs}
                now={now}
                onTandai={onTandai}
                onTandaiBanyak={onTandaiBanyak}
                ackId={ackId}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function IkonTingkat({ nada, className }) {
  if (nada === 'merah') return <XCircle aria-hidden="true" className={`${className} text-jp-merah-tanah`} />;
  if (nada === 'biru') return <Info aria-hidden="true" className={`${className} text-jp-biru`} />;
  if (nada === 'abu') return <CheckCircle2 aria-hidden="true" className={`${className} text-jp-hijau-sekunder`} />;
  return <AlertTriangle aria-hidden="true" className={`${className} text-jp-hijau-tua`} />;
}

function GrupMasalah({ grup, defs, now, onTandai, onTandaiBanyak, ackId }) {
  const [buka, setBuka] = useState(false);
  const { jenis, item } = grup;
  const belum = item.filter((m) => (m.source === 'alert' ? !m.acknowledgedAt : masalahAktif(m, now)));
  const nada = belum.length === 0 ? 'abu' : NADA_TINGKAT[grup.tingkat];
  const alertBelum = belum.filter((m) => m.source === 'alert' && m.alertId).map((m) => m.alertId);
  const bertumpuk = item.length > 1 && !buka;
  const idIsi = `grup-${grup.kunci.replace(/[^a-z0-9]/gi, '-')}`;

  return (
    <li className={`relative ${bertumpuk ? 'mb-2' : ''}`}>
      {bertumpuk && (
        <>
          <span aria-hidden="true" className={`absolute inset-x-4 -bottom-2 h-full rounded-xl border opacity-50 ${KOTAK[nada]}`} />
          <span aria-hidden="true" className={`absolute inset-x-2 -bottom-1 h-full rounded-xl border opacity-75 ${KOTAK[nada]}`} />
        </>
      )}
      <div className={`relative rounded-xl border ${KOTAK[nada]}`}>
        <button
          type="button"
          aria-expanded={buka}
          aria-controls={idIsi}
          onClick={() => setBuka((v) => !v)}
          className="flex w-full min-h-[56px] items-center gap-3 p-3 text-left"
        >
          <IkonTingkat nada={nada} className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-jp-hijau-tua">
              {jenis.judul}
              {item.length > 1 && <span className="ml-1.5 font-normal text-jp-hijau-sekunder">· {item.length}×</span>}
            </span>
            <span className="block text-xs text-jp-hijau-sekunder">
              {LABEL_TINGKAT[grup.tingkat]} · terakhir {relatif(grup.terbaru, now)}
              {belum.length < item.length ? ` · ${item.length - belum.length} sudah ditangani` : ''}
            </span>
          </span>
          <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-jp-hijau-sekunder transition-transform ${buka ? 'rotate-180' : ''}`} />
        </button>

        {buka && (
          <div id={idIsi} className="flex flex-col gap-3 border-t border-jp-hijau-garis px-3 pb-3 pt-3">
            <p className="text-sm text-jp-hijau-tua">
              <span className="font-medium">Artinya: </span>
              {jenis.arti}
            </p>
            <p className="text-sm text-jp-hijau-tua">
              <span className="font-medium">Yang perlu dilakukan: </span>
              {jenis.tindakan}
            </p>
            {alertBelum.length > 1 && (
              <button
                type="button"
                onClick={() => onTandaiBanyak(alertBelum)}
                disabled={ackId !== null}
                className="self-start min-h-[44px] px-3 rounded-lg bg-jp-hijau-tua text-jp-krem text-xs font-medium disabled:opacity-70"
              >
                {ackId === 'banyak' ? 'Memproses...' : `Tandai semua sudah ditangani (${alertBelum.length})`}
              </button>
            )}
            <ul className="flex flex-col gap-2">
              {item.map((m) => (
                <KartuMasalah key={m.id} masalah={m} defs={defs} now={now} onTandai={onTandai} ackId={ackId} ringkas />
              ))}
            </ul>
          </div>
        )}
      </div>
    </li>
  );
}

function KartuMasalah({ masalah: m, defs, now, onTandai, ackId, tampilkanAlat = true, ringkas = false }) {
  const [mentah, setMentah] = useState(false);
  const jenis = jenisMasalah(m);
  const selesai = m.source === 'alert' ? Boolean(m.acknowledgedAt) : !masalahAktif(m, now);
  const nada = selesai ? 'abu' : NADA_TINGKAT[jenis.tingkat];
  const rincian = rincianMasalah(m, defs);
  const keterangan = [
    `${relatif(m.at, now)} (${formatDateTime(m.at)})`,
    tampilkanAlat && m.deviceId ? `Alat ${m.deviceId}` : null,
    m.tokenId ? `Batch #${m.tokenId}` : null,
    m.fromDevice ? null : 'Data & batch',
  ].filter(Boolean);

  return (
    <li className={`rounded-xl border p-3 ${ringkas ? 'bg-jp-putih border-jp-hijau-garis' : KOTAK[nada]}`}>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {!ringkas && <IkonTingkat nada={nada} className="w-5 h-5 shrink-0 mt-0.5" />}
          <div className="min-w-0 flex flex-col gap-1">
            {!ringkas && <p className="text-sm font-bold text-jp-hijau-tua">{jenis.judul}</p>}
            <p className="text-xs text-jp-hijau-sekunder">{keterangan.join(' · ')}</p>
            {rincian.length > 0 && (
              <ul className="list-disc pl-4 text-sm text-jp-hijau-tua">
                {rincian.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            {!ringkas && (
              <>
                <p className="text-sm text-jp-hijau-tua">
                  <span className="font-medium">Artinya: </span>
                  {jenis.arti}
                </p>
                <p className="text-sm text-jp-hijau-tua">
                  <span className="font-medium">Yang perlu dilakukan: </span>
                  {jenis.tindakan}
                </p>
              </>
            )}
            {m.payload && (
              <div>
                <button type="button" onClick={() => setMentah((v) => !v)} className="min-h-[32px] text-xs text-jp-hijau-tua underline">
                  {mentah ? 'Sembunyikan' : 'Lihat'} data mentah dari alat
                </button>
                {mentah && (
                  <pre className="mt-1 p-2 rounded-lg bg-jp-krem border border-jp-hijau-garis text-xs text-jp-hijau-tua whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
                    {m.payload}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
        {m.source === 'alert' &&
          (m.acknowledgedAt ? (
            <span className="inline-flex items-center gap-1 text-xs text-jp-hijau-sekunder shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" /> Sudah ditangani
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onTandai(m.alertId)}
              disabled={ackId === m.alertId}
              className={`shrink-0 min-h-[44px] px-3 rounded-lg text-xs font-medium disabled:opacity-70 ${
                ringkas
                  ? 'border border-jp-hijau-tua text-jp-hijau-tua bg-jp-putih hover:bg-jp-hijau-muda'
                  : 'bg-jp-hijau-tua text-jp-krem'
              }`}
            >
              {ackId === m.alertId ? 'Memproses...' : 'Tandai sudah ditangani'}
            </button>
          ))}
      </div>
    </li>
  );
}

const TAB_DATA = [
  ['terakhir', 'Hasil terakhir'],
  ['tren', 'Tren'],
  ['riwayat', 'Riwayat'],
  ['masalah', 'Masalah'],
];

// Data rinci satu alat dalam tab, supaya halaman tidak memanjang di HP.
function DataAlat({ alat, masalah, defs, now, onTandai, ackId }) {
  const [tab, setTab] = useState('terakhir');
  const hasil = alat.recentResults;
  const terakhir = hasil.find((r) => r.accepted) ?? hasil[0] ?? null;
  const diukur = defs.filter((d) => hasil.some((r) => typeof r.metrics?.[d.key] === 'number'));
  // Definisi metrik dimuat terpisah dan bisa datang belakangan, jadi pilihan
  // bawaan dihitung ulang setiap render sampai admin memilih sendiri.
  const [pilihan, setMetrik] = useState('');
  const metrik = diukur.some((d) => d.key === pilihan)
    ? pilihan
    : (diukur.find((d) => d.key === 'moistureContentPct')?.key ?? diukur[0]?.key ?? '');

  return (
    <section className="rounded-2xl border border-jp-hijau-garis bg-white" aria-labelledby="judul-data-alat">
      <div className="p-4 sm:p-5 pb-0 flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="judul-data-alat" className="font-heading font-bold text-lg text-jp-hijau-tua">
            Data {alat.label || alat.deviceId}
          </h2>
          <p className="text-xs text-jp-hijau-sekunder">
            24 jam terakhir: {alat.stats24h.accepted} hasil dipakai · {alat.stats24h.rejected} ditolak
          </p>
        </div>
        <div role="tablist" aria-label="Data alat" className="flex gap-1 overflow-x-auto -mx-1 px-1 border-b border-jp-hijau-garis">
          {TAB_DATA.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              onClick={() => setTab(id)}
              className={`shrink-0 min-h-[44px] px-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === id ? 'border-jp-amber text-jp-hijau-tua' : 'border-transparent text-jp-hijau-sekunder hover:text-jp-hijau-tua'
              }`}
            >
              {label}
              {id === 'masalah' && masalah.length > 0 ? ` (${masalah.length})` : ''}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="p-4 sm:p-5">
        {tab === 'terakhir' &&
          (terakhir ? <PengukuranTerakhir hasil={terakhir} defs={defs} /> : <p className="text-sm text-jp-hijau-sekunder">Belum ada hasil pemeriksaan.</p>)}
        {tab === 'tren' &&
          (metrik && hasil.filter((r) => r.accepted).length >= 2 ? (
            <Tren hasil={hasil} defs={defs} diukur={diukur} metrik={metrik} setMetrik={setMetrik} />
          ) : (
            <p className="text-sm text-jp-hijau-sekunder">Belum cukup data untuk grafik (minimal dua hasil yang dipakai).</p>
          ))}
        {tab === 'riwayat' &&
          (hasil.length > 0 ? <Riwayat hasil={hasil} defs={defs} now={now} /> : <p className="text-sm text-jp-hijau-sekunder">Belum ada riwayat pemeriksaan.</p>)}
        {tab === 'masalah' &&
          (masalah.length === 0 ? (
            <p className="text-sm text-jp-hijau-sekunder">Tidak ada masalah tercatat dalam 7 hari terakhir.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {masalah.map((m) => (
                <KartuMasalah key={m.id} masalah={m} defs={defs} now={now} onTandai={onTandai} ackId={ackId} tampilkanAlat={false} />
              ))}
            </ul>
          ))}
      </div>
    </section>
  );
}

function PanduanBelumTerhubung({ alat }) {
  return (
    <div className="rounded-xl border border-dashed border-jp-hijau-garis bg-jp-krem p-4 text-sm text-jp-hijau-tua">
      <p className="font-medium">Alat ini belum pernah mengirim data. Yang perlu dipastikan tim IoT:</p>
      <ol className="list-decimal pl-5 mt-1 flex flex-col gap-0.5">
        <li>
          DEVICE_ID di Raspberry Pi adalah <code className="px-1 rounded bg-jp-hijau-muda">{alat.deviceId}</code>.
        </li>
        <li>Jembatan RiceGrader sudah berjalan dan tersambung ke broker MQTT (panduan: Backend/README.md, bagian "Jembatan RiceGrader").</li>
        <li>Raspberry Pi tersambung ke internet lewat Wi-Fi pabrik.</li>
      </ol>
      <p className="mt-1 text-jp-hijau-sekunder">Setelah pemeriksaan pertama dijalankan, status alat ini berubah sendiri.</p>
    </div>
  );
}

function PengukuranTerakhir({ hasil, defs }) {
  const diukur = defs.filter((d) => typeof hasil.metrics?.[d.key] === 'number');
  const tidakDiukur = PARAMETER_MUTU.filter((k) => typeof hasil.metrics?.[k] !== 'number')
    .map((k) => defs.find((d) => d.key === k)?.label)
    .filter(Boolean);
  const keterangan = [
    formatDateTime(hasil.recordedAt),
    hasil.tokenId ? `Batch #${hasil.tokenId}` : 'Tanpa batch',
    hasil.grainCount ? `${formatNumber(hasil.grainCount, 0)} butir diperiksa` : null,
    hasil.accepted ? null : 'Tidak dipakai',
  ].filter(Boolean);

  return (
    <div>
      <p className="text-xs text-jp-hijau-sekunder mb-2">{keterangan.join(' · ')}</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {diukur.map((def) => {
          const nilai = hasil.metrics[def.key];
          const baca = bacaMetrik(nilai, def);
          return (
            <li key={def.key} className={`rounded-lg border p-3 ${KOTAK[baca.nada]}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-jp-hijau-tua">{def.label}</span>
                <span className="text-lg font-bold text-jp-hijau-tua">{formatNilai(nilai, def)}</span>
              </div>
              <p className={`flex items-center gap-1.5 text-xs font-medium ${TEKS[baca.nada]}`}>
                <span className={`w-2 h-2 rounded-full ${TITIK[baca.nada]}`} aria-hidden="true" />
                {baca.label} · batas normal {batasNormal(def)}
              </p>
              {baca.petunjuk && <p className="text-xs text-jp-hijau-sekunder mt-1">{baca.petunjuk}</p>}
            </li>
          );
        })}
      </ul>
      {tidakDiukur.length > 0 && (
        <p className="text-xs text-jp-hijau-sekunder mt-3">
          Tidak diukur alat ini, diisi manual oleh QA di halaman batch: {tidakDiukur.join(', ')}.
        </p>
      )}
      {hasil.grainCount ? <p className="text-xs text-jp-hijau-sekunder">Persentase dihitung dari jumlah butir, bukan dari berat.</p> : null}
    </div>
  );
}

function Tren({ hasil, defs, diukur, metrik, setMetrik }) {
  const def = defs.find((d) => d.key === metrik);
  const titik = hasil
    .filter((r) => r.accepted && typeof r.metrics?.[metrik] === 'number')
    .map((r) => ({ value: r.metrics[metrik], isAnomaly: bacaMetrik(r.metrics[metrik], def).status !== 'normal', at: r.recordedAt }))
    .reverse();

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
        <p className="text-sm font-medium text-jp-hijau-tua">{titik.length} pemeriksaan terakhir</p>
        <label className="flex items-center gap-2 text-sm text-jp-hijau-sekunder">
          Parameter
          <select
            value={metrik}
            onChange={(e) => setMetrik(e.target.value)}
            className="min-h-[44px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm"
          >
            {diukur.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {titik.length < 2 ? <p className="text-sm text-jp-hijau-sekunder">Belum cukup data untuk grafik.</p> : <MiniLineChart points={titik} def={def} />}
      <p className="text-xs text-jp-hijau-sekunder mt-1">Garis putus-putus = batas normal. Titik kuning = di luar batas normal.</p>
    </div>
  );
}

function Riwayat({ hasil, defs, now }) {
  const kolom = PARAMETER_UTAMA.map((k) => defs.find((d) => d.key === k)).filter(Boolean);
  return (
    <div className="overflow-x-auto max-h-80 overflow-y-auto -mx-1 px-1">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-white">
          <tr className="text-left border-b border-jp-hijau-garis text-jp-hijau-sekunder">
            <th className="py-1.5 pr-3 font-medium">Waktu</th>
            <th className="py-1.5 pr-3 font-medium">Batch</th>
            {kolom.map((d) => (
              <th key={d.key} className="py-1.5 pr-3 font-medium whitespace-nowrap">
                {d.label}
              </th>
            ))}
            <th className="py-1.5 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {hasil.map((r) => {
            const jenis = r.accepted ? null : jenisMasalah({ type: jenisDariCatatan(r.note) });
            return (
              <tr key={r.id} className={`border-b border-jp-hijau-garis last:border-0 ${r.accepted ? '' : 'bg-jp-amber-muda'}`}>
                <td className="py-1.5 pr-3 text-jp-hijau-tua whitespace-nowrap" title={formatDateTime(r.recordedAt)}>
                  {relatif(r.recordedAt, now)}
                </td>
                <td className="py-1.5 pr-3 text-jp-hijau-tua">{r.tokenId ? `#${r.tokenId}` : '-'}</td>
                {kolom.map((d) => {
                  const nilai = r.metrics?.[d.key];
                  const baca = bacaMetrik(nilai, d);
                  return (
                    <td key={d.key} className="py-1.5 pr-3 text-jp-hijau-tua whitespace-nowrap tabular-nums" title={baca.label}>
                      <span className="inline-flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${TITIK[baca.nada]}`} aria-hidden="true" />
                        {formatNilai(nilai, d)}
                      </span>
                    </td>
                  );
                })}
                <td className="py-1.5 text-jp-hijau-tua whitespace-nowrap">{r.accepted ? 'Dipakai' : `Tidak dipakai: ${jenis.judul.toLowerCase()}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ArtiStatus() {
  const daftar = [
    ['hijau', 'Normal', 'Alat mengirim data dalam 24 jam terakhir tanpa masalah.'],
    ['abu', 'Menunggu hasil', 'Ada batch yang sedang digiling dan alat belum mengirim hasil untuknya. Wajar selama pemeriksaan sampel belum dijalankan.'],
    ['kuning', 'Perlu dicek', 'Ada kejanggalan, misalnya mutu di luar batas, data datang tanpa batch, atau hasil terlambat. Alatnya kemungkinan sehat, tetapi prosesnya perlu dicek.'],
    ['merah', 'Bermasalah', 'Ada tanda kerusakan: angka tidak masuk akal, data tidak bisa dibaca, atau alat berhenti mengirim data saat batch digiling.'],
    ['abu', 'Tidak ada kabar', 'Alat tidak mengirim data lebih dari sehari. Wajar bila pabrik sedang tidak beroperasi.'],
    ['abu', 'Belum pernah terhubung', 'Alat belum pernah mengirim data ke JejakPangan.'],
  ];
  return (
    <details className="rounded-xl border border-jp-hijau-garis bg-white p-4 text-sm">
      <summary className="cursor-pointer min-h-[32px] font-medium text-jp-hijau-tua">Arti setiap status</summary>
      <ul className="mt-3 flex flex-col gap-2">
        {daftar.map(([nada, label, arti]) => (
          <li key={label} className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-3">
            <PilStatus nada={nada} label={label} />
            <span className="text-jp-hijau-tua">{arti}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-jp-hijau-sekunder">
        Data yang ditolak hilang sendiri dari status setelah 24 jam. Peringatan hilang setelah ditandai "sudah ditangani".
      </p>
    </details>
  );
}

// Grafik SVG sederhana tanpa library (tidak ada chart library di Frontend/package.json).
// Seri hijau tua, titik di luar batas amber, garis putus-putus = batas normal.
function MiniLineChart({ points, def }) {
  const width = 600;
  const height = 170;
  const padding = 26;
  const batas = [def?.anomalyRange?.min, def?.anomalyRange?.max].filter((v) => typeof v === 'number');

  const values = points.map((p) => p.value);
  const min = Math.min(...values, ...batas);
  const max = Math.max(...values, ...batas);
  const range = max - min || 1;
  const y = (v) => height - padding - ((v - min) / range) * (height - padding * 2);

  const coords = points.map((p, i) => ({
    x: padding + (i / Math.max(points.length - 1, 1)) * (width - padding * 2),
    y: y(p.value),
    isAnomaly: p.isAnomaly,
    value: p.value,
    at: p.at,
  }));
  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44" role="img" aria-label={`Grafik ${def?.label ?? 'parameter'}`}>
      {batas.map((v) => (
        <g key={v}>
          <line x1={padding} x2={width - padding} y1={y(v)} y2={y(v)} stroke="var(--color-jp-amber)" strokeWidth="1.5" strokeDasharray="6 4" />
          <text x={width - padding} y={y(v) - 4} fontSize="10" textAnchor="end" fill="var(--color-jp-hijau-sekunder)">
            batas {formatNilai(v, def)}
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--color-jp-hijau-tua)" strokeWidth="2" />
      {coords.map((c) => (
        <g key={c.at}>
          <title>{`${formatNilai(c.value, def)} · ${formatDateTime(c.at)}`}</title>
          <circle cx={c.x} cy={c.y} r="12" fill="transparent" />
          <circle cx={c.x} cy={c.y} r={c.isAnomaly ? 4.5 : 4} fill={c.isAnomaly ? 'var(--color-jp-amber)' : 'var(--color-jp-hijau-tua)'} stroke="#fff" strokeWidth="2" />
        </g>
      ))}
      <text x={padding} y={14} fontSize="10" fill="var(--color-jp-hijau-sekunder)">
        {formatNilai(max, def)}
      </text>
      <text x={padding} y={height - 6} fontSize="10" fill="var(--color-jp-hijau-sekunder)">
        {formatNilai(min, def)}
      </text>
    </svg>
  );
}
