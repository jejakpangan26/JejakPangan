import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import DaftarAlat from '../../components/iot/DaftarAlat';
import PanelKembaran from '../../components/iot/PanelKembaran';
import { DaftarGrupMasalah, GrupMasalah, RingkasTingkat } from '../../components/iot/KelompokMasalah';
import Banner from '../../components/ui/Banner';
import KepalaHalaman from '../../components/ui/KepalaHalaman';
import Seksi, { JudulSeksi } from '../../components/ui/Seksi';
import TandaStatus from '../../components/ui/TandaStatus';
import Tombol from '../../components/ui/Tombol';
import { Galat, Pemuat } from '../../components/ui/Keadaan';
import { kelasInput, TABEL } from '../../components/ui/kelas';
import api from '../../services/api';
import { formatDateTime, formatNumber } from '../../utils/format';
import { gulirKe } from '../../utils/gulirHalus';
import {
  kelompokkanMasalah,
  bacaMetrik,
  batasNormal,
  formatNilai,
  jenisDariCatatan,
  jenisMasalah,
  kalimatRingkas,
  masalahAktif,
  relatif,
  ringkasSemua,
  urutkanAlat,
} from '../../utils/iotMonitor';
import { TITIK } from '../../utils/nadaKelas';

// L14. Monitoring alat IoT -- `/admin/iot`.
//
// Ditulis untuk Admin Sistem yang bukan orang teknis: setiap alat punya satu
// status dengan alasannya, setiap masalah punya "artinya" dan "yang perlu
// dilakukan". Semua kalimat itu dari utils/iotMonitor.js (teruji); data dari
// GET /iot/monitor dan GET /metrics/definitions.
//
// Bagian utamanya kembaran visual alat RiceGrader (components/iot/PanelKembaran
// + DiagramAlat, JointJS) sesuai dokumen Design IoT. Alat dipilih lewat
// "Daftar alat" (components/iot/DaftarAlat) dan tersimpan di alamat halaman
// (?alat=...), siap untuk RiceGrader tambahan.
//
// Status tidak memakai online/offline: RiceGrader hanya mengirim data per
// sampel, tanpa sinyal "masih hidup", jadi yang ditampilkan adalah kapan data
// terakhir datang.

// Lebih rapat dari halaman lain supaya gambar alat terasa hidup; berhenti saat
// tab disembunyikan.
const POLL_MS = 15_000;

// Parameter yang diukur RiceGrader, ditampilkan di riwayat.
const PARAMETER_UTAMA = ['moistureContentPct', 'headRicePct', 'brokenGrainPct', 'menirPct'];
// Lima parameter kelas mutu (Backend services/quality.js, ruleset v3).
const PARAMETER_MUTU = ['moistureContentPct', 'headRicePct', 'brokenGrainPct', 'menirPct', 'foreignMatterPct'];

export default function MonitoringIot() {
  const [data, setData] = useState(null);
  const [defs, setDefs] = useState([]);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const [memuat, setMemuat] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const dipilih = searchParams.get('alat');
  // Alat yang dibuka pertama kali (paling perlu dilihat). Disimpan supaya
  // tampilan tidak pindah ke alat lain saat status berubah di pembaruan data.
  const [alatAwal, setAlatAwal] = useState(null);
  const [ackId, setAckId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef(null);

  // Tidak ada setState sinkron di sini: load() dipanggil dari efek polling.
  const load = useCallback(
    () =>
      api
        .get('/iot/monitor')
        .then((response) => {
          const baru = response.data?.data ?? null;
          setData(baru);
          setAlatAwal((id) => id ?? urutkanAlat(baru?.devices, baru?.problems)[0]?.alat.deviceId ?? null);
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

  if (loading) return <Pemuat teks="Memuat data alat..." />;
  if (error && !data) return <Galat pesan={error} onUlang={load} />;

  const devices = data?.devices ?? [];
  const problems = data?.problems ?? [];
  const urut = urutkanAlat(devices, problems, now);
  const cari = (id) => devices.find((d) => d.deviceId === id);
  const alatDipilih = cari(dipilih) ?? cari(alatAwal) ?? urut[0]?.alat ?? null;
  const pilihAlat = (id) => {
    setSearchParams({ alat: id }, { replace: true, preventScrollReset: true });
    // Di HP gambar alat ada di bawah layar, jadi langsung digulir ke sana.
    if (window.matchMedia('(max-width: 767px)').matches) gulirKe('alat-dipilih', 600);
  };

  return (
    <>
      <KepalaHalaman
        judul="Monitoring Alat IoT"
        subjudul={kalimatRingkas(ringkasSemua(devices, problems, now))}
        aksi={
          <Tombol varian="kedua" onClick={perbarui} disabled={memuat}>
            <RefreshCw aria-hidden="true" className={`size-4 ${memuat ? 'animate-spin motion-reduce:animate-none' : ''}`} /> Perbarui
          </Tombol>
        }
      />

      <div className="flex flex-col gap-10">
        {stale && <Banner nada="peringatan">Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.</Banner>}

        <PerluDitangani banyakAlat={devices.length > 1} problems={problems} defs={defs} now={now} onTandai={tandai} onTandaiBanyak={tandaiBanyak} ackId={ackId} />

        <DaftarAlat urut={urut} problems={problems} terpilih={alatDipilih?.deviceId} onPilih={pilihAlat} now={now} />

        {alatDipilih && (
          <div id="alat-dipilih" className="flex scroll-mt-20 flex-col gap-6 outline-none">
            {!alatDipilih.lastSeenAt && <PanduanBelumTerhubung alat={alatDipilih} />}
            <PanelKembaran
              key={alatDipilih.deviceId}
              alat={alatDipilih}
              problems={problems}
              defs={defs}
              now={now}
              generatedAt={data?.generatedAt}
              stale={stale}
              onLihatMasalah={() => gulirKe('perlu-ditangani')}
            />
          </div>
        )}

        {alatDipilih && <DataAlat key={`data-${alatDipilih.deviceId}`} alat={alatDipilih} defs={defs} now={now} />}
      </div>
    </>
  );
}

// Laporan QA, QA-02: alert dikelompokkan per jenis dengan penghitung, diberi
// tingkat (merah kritis, kuning peringatan, biru info), diurutkan dari yang
// kritis, dan bisa dilipat. Diletakkan paling atas, jadi ringkasannya terlihat
// tanpa scroll di layar 390 px.
function PerluDitangani({ banyakAlat, problems, defs, now, onTandai, onTandaiBanyak, ackId }) {
  const [semua, setSemua] = useState(false);
  const daftar = semua ? problems : problems.filter((p) => masalahAktif(p, now));
  const grup = kelompokkanMasalah(daftar);

  return (
    <Seksi id="perlu-ditangani" aria-labelledby="judul-ditangani" className="scroll-mt-20">
      <JudulSeksi
        id="judul-ditangani"
        aksi={
          <label className="flex min-h-[44px] items-center gap-2 text-sm text-jp-tinta">
            <input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} className="size-4 accent-jp-hijau-tua" />
            Tampilkan yang sudah ditangani
          </label>
        }
      >
        Perlu ditangani
      </JudulSeksi>

      {daftar.length === 0 ? (
        <p className="text-sm text-jp-abu-teks">
          {semua ? 'Tidak ada masalah dalam 7 hari terakhir.' : 'Tidak ada masalah yang perlu ditangani saat ini.'}
        </p>
      ) : (
        <>
          <RingkasTingkat daftar={daftar} />
          <DaftarGrupMasalah>
            {grup.map((g) => (
              <GrupMasalah
                key={g.kunci}
                grup={g}
                defs={defs}
                now={now}
                sebutAlat={banyakAlat}
                onTandai={onTandai}
                onTandaiBanyak={onTandaiBanyak}
                ackId={ackId}
              />
            ))}
          </DaftarGrupMasalah>
        </>
      )}
    </Seksi>
  );
}

const TAB_DATA = [
  ['terakhir', 'Hasil terakhir'],
  ['tren', 'Tren'],
  ['riwayat', 'Riwayat'],
];

// Data rinci satu alat dalam tab, supaya halaman tidak memanjang di HP.
function DataAlat({ alat, defs, now }) {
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
    <Seksi aria-labelledby="judul-data-alat">
      <JudulSeksi
        id="judul-data-alat"
        aksi={
          <p className="text-sm text-jp-abu-teks">
            24 jam terakhir: {alat.stats24h.accepted} dipakai, {alat.stats24h.rejected} ditolak
          </p>
        }
      >
        Hasil ukur {alat.label || alat.deviceId}
      </JudulSeksi>
      <div role="tablist" aria-label="Hasil ukur" className="flex gap-x-5 border-b border-jp-hijau-garis">
        {TAB_DATA.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            onClick={() => setTab(id)}
            className={`min-h-[44px] border-b-2 text-sm transition-colors ${
              tab === id ? 'border-jp-hijau-tua font-bold text-jp-hijau-tua' : 'border-transparent text-jp-abu-teks hover:text-jp-hijau-tua'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="pt-4">
        {tab === 'terakhir' &&
          (terakhir ? <PengukuranTerakhir hasil={terakhir} defs={defs} /> : <p className="text-sm text-jp-abu-teks">Belum ada hasil pemeriksaan.</p>)}
        {tab === 'tren' &&
          (metrik && hasil.filter((r) => r.accepted).length >= 2 ? (
            <Tren hasil={hasil} defs={defs} diukur={diukur} metrik={metrik} setMetrik={setMetrik} />
          ) : (
            <p className="text-sm text-jp-abu-teks">Belum cukup data untuk grafik (minimal dua hasil yang dipakai).</p>
          ))}
        {tab === 'riwayat' &&
          (hasil.length > 0 ? <Riwayat hasil={hasil} defs={defs} now={now} /> : <p className="text-sm text-jp-abu-teks">Belum ada riwayat pemeriksaan.</p>)}
      </div>
    </Seksi>
  );
}

function PanduanBelumTerhubung({ alat }) {
  return (
    <div className="rounded-md bg-jp-hijau-muda p-4 text-sm text-jp-tinta">
      <p className="font-medium">Alat ini belum pernah mengirim data. Yang perlu dipastikan tim IoT:</p>
      <ol className="list-decimal pl-5 mt-1 flex flex-col gap-0.5">
        <li>
          DEVICE_ID di Raspberry Pi adalah <code className="font-bold">{alat.deviceId}</code>.
        </li>
        <li>Jembatan RiceGrader sudah berjalan dan tersambung ke broker MQTT (panduan: Backend/README.md, bagian "Jembatan RiceGrader").</li>
        <li>Raspberry Pi tersambung ke internet lewat Wi-Fi pabrik.</li>
      </ol>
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
      <p className="mb-3 text-sm text-jp-abu-teks">{keterangan.join(', ')}</p>
      <table className={TABEL.tabel}>
        <thead>
          <tr>
            <th className={TABEL.judul}>Parameter</th>
            <th className={`${TABEL.judul} text-right!`}>Hasil</th>
            <th className={`${TABEL.judul} hidden sm:table-cell`}>Batas normal</th>
            <th className={TABEL.judul}>Keterangan</th>
          </tr>
        </thead>
        <tbody>
          {diukur.map((def) => {
            const nilai = hasil.metrics[def.key];
            const baca = bacaMetrik(nilai, def);
            return (
              <tr key={def.key} className={TABEL.baris}>
                <td className={TABEL.sel}>{def.label}</td>
                <td className={`${TABEL.sel} text-right font-bold tabular-nums`}>{formatNilai(nilai, def)}</td>
                <td className={`${TABEL.sel} hidden sm:table-cell`}>{batasNormal(def)}</td>
                <td className={TABEL.sel}>
                  <TandaStatus nada={baca.nada} label={baca.label} />
                  {baca.petunjuk && <span className="block pl-[18px] text-xs text-jp-abu-teks">{baca.petunjuk}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {tidakDiukur.length > 0 && (
        <p className="mt-3 text-xs text-jp-abu-teks">
          Tidak diukur alat ini, diisi manual oleh QA di halaman batch: {tidakDiukur.join(', ')}.
        </p>
      )}
      {hasil.grainCount ? <p className="text-xs text-jp-abu-teks">Persentase dihitung dari jumlah butir, bukan dari berat.</p> : null}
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
        <p className="text-sm font-medium text-jp-tinta">{titik.length} pemeriksaan terakhir</p>
        <label className="flex items-center gap-2 text-sm text-jp-abu-teks">
          Parameter
          <select
            value={metrik}
            onChange={(e) => setMetrik(e.target.value)}
            className={kelasInput()}
          >
            {diukur.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {titik.length < 2 ? <p className="text-sm text-jp-abu-teks">Belum cukup data untuk grafik.</p> : <MiniLineChart points={titik} def={def} />}
      <p className="text-xs text-jp-abu-teks mt-1">Garis putus-putus = batas normal. Titik kuning = di luar batas normal.</p>
    </div>
  );
}

function Riwayat({ hasil, defs, now }) {
  const kolom = PARAMETER_UTAMA.map((k) => defs.find((d) => d.key === k)).filter(Boolean);
  return (
    <div className="overflow-x-auto max-h-96 overflow-y-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-jp-krem">
          <tr className="text-left border-b border-jp-hijau-garis text-jp-abu-teks">
            <th className="py-2.5 pr-3 font-medium">Waktu</th>
            <th className="py-2.5 pr-3 font-medium">Batch</th>
            {kolom.map((d) => (
              <th key={d.key} className="py-2.5 pr-3 font-medium whitespace-nowrap">
                {d.label}
              </th>
            ))}
            <th className="py-2.5 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {hasil.map((r) => {
            const jenis = r.accepted ? null : jenisMasalah({ type: jenisDariCatatan(r.note) });
            return (
              <tr key={r.id} className={`border-b border-jp-hijau-garis last:border-0 ${r.accepted ? '' : 'bg-jp-amber-muda'}`}>
                <td className="py-2.5 pr-3 text-jp-tinta whitespace-nowrap" title={formatDateTime(r.recordedAt)}>
                  {relatif(r.recordedAt, now)}
                </td>
                <td className="py-2.5 pr-3 text-jp-hijau-tua">{r.tokenId ? `#${r.tokenId}` : '-'}</td>
                {kolom.map((d) => {
                  const nilai = r.metrics?.[d.key];
                  const baca = bacaMetrik(nilai, d);
                  return (
                    <td key={d.key} className="py-2.5 pr-3 text-jp-tinta whitespace-nowrap tabular-nums" title={baca.label}>
                      <span className="inline-flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${TITIK[baca.nada]}`} aria-hidden="true" />
                        {formatNilai(nilai, d)}
                      </span>
                    </td>
                  );
                })}
                <td className="py-2.5 text-jp-tinta whitespace-nowrap">{r.accepted ? 'Dipakai' : `Tidak dipakai: ${jenis.judul.toLowerCase()}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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
          <text x={width - padding} y={y(v) - 4} fontSize="10" textAnchor="end" fill="var(--color-jp-abu-teks)">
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
      <text x={padding} y={14} fontSize="10" fill="var(--color-jp-abu-teks)">
        {formatNilai(max, def)}
      </text>
      <text x={padding} y={height - 6} fontSize="10" fill="var(--color-jp-abu-teks)">
        {formatNilai(min, def)}
      </text>
    </svg>
  );
}
