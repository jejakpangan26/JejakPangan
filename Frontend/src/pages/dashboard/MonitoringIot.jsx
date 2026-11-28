import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Cpu, RefreshCw, XCircle } from 'lucide-react';
import ErrorState from '../../components/ErrorState';
import api from '../../services/api';
import { formatDateTime, formatNumber } from '../../utils/format';
import {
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

// L14. Monitoring alat IoT -- `/dashboard/iot`.
//
// Ditulis untuk Admin Sistem yang bukan orang teknis: setiap alat punya satu
// status dengan alasannya, setiap masalah punya "artinya" dan "yang perlu
// dilakukan". Semua kalimat itu dari utils/iotMonitor.js (teruji); data dari
// GET /iot/monitor dan GET /metrics/definitions.
//
// Status tidak memakai online/offline: RiceGrader hanya mengirim data per
// sampel, tanpa sinyal "masih hidup", jadi yang ditampilkan adalah kapan data
// terakhir datang.

const POLL_MS = 30_000;

const KOTAK = {
  merah: 'bg-jp-merah-muda border-jp-merah-tanah',
  kuning: 'bg-jp-amber-muda border-jp-amber',
  hijau: 'bg-jp-hijau-muda border-jp-hijau-tua',
  abu: 'bg-jp-krem border-jp-hijau-garis',
};
const TEKS = { merah: 'text-jp-merah-tanah', kuning: 'text-jp-hijau-tua', hijau: 'text-jp-hijau-tua', abu: 'text-jp-hijau-sekunder' };
const TITIK = { merah: 'bg-jp-merah-tanah', kuning: 'bg-jp-amber', hijau: 'bg-jp-hijau-tua', abu: 'bg-jp-hijau-garis' };
const NADA_TINGKAT = { bermasalah: 'merah', perhatian: 'kuning', info: 'abu' };
const URUT_TINGKAT = { bermasalah: 3, perhatian: 2, info: 1 };
const URUT_STATUS = ['bermasalah', 'perlu_dicek', 'menunggu', 'normal', 'belum', 'diam'];

// Parameter yang diukur RiceGrader, ditampilkan di kartu alat.
const PARAMETER_UTAMA = ['moistureContentPct', 'headRicePct', 'brokenGrainPct', 'menirPct'];
// Tujuh parameter mutu SNI (Backend services/quality.js).
const PARAMETER_MUTU = ['moistureContentPct', 'millingDegreePct', 'headRicePct', 'brokenGrainPct', 'menirPct', 'paddyGrainPer100g', 'foreignMatterPct'];

const judulBagian = 'text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2';

export default function MonitoringIot() {
  const [data, setData] = useState(null);
  const [defs, setDefs] = useState([]);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dipilih, setDipilih] = useState(null);
  const [ackId, setAckId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef(null);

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

  useEffect(() => {
    api
      .get('/metrics/definitions')
      .then((response) => setDefs(response.data?.data ?? []))
      .catch(() => {});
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
          <h1 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-hijau-tua">Monitoring Alat IoT</h1>
          <p className="text-sm text-jp-hijau-sekunder">
            Kondisi setiap alat pemeriksa mutu beras, hasil ukur terakhirnya, dan masalah yang perlu ditangani.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="self-start sm:self-auto inline-flex items-center gap-2 min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-sm text-jp-hijau-tua"
        >
          <RefreshCw className="w-4 h-4" />
          Perbarui · data {relatif(data?.generatedAt, now)}
        </button>
      </div>

      {stale && (
        <div className="p-3 bg-jp-amber-muda border border-jp-amber rounded-lg text-jp-hijau-tua text-sm">
          Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Angka label="Jumlah alat" nilai={ringkasan.total} sub={`${ringkasan.aktifHariIni} mengirim data hari ini`} />
        <Angka label="Bermasalah" nilai={ringkasan.bermasalah} nada={ringkasan.bermasalah ? 'merah' : null} sub="tanda kerusakan" />
        <Angka label="Perlu dicek" nilai={ringkasan.perluDicek} nada={ringkasan.perluDicek ? 'kuning' : null} sub="ada kejanggalan" />
        <Angka label="Masalah belum ditangani" nilai={ringkasan.masalahAktif} nada={ringkasan.masalahAktif ? 'kuning' : null} sub="semua alat & data" />
      </div>

      <PerluDitangani problems={problems} defs={defs} now={now} onTandai={tandai} ackId={ackId} />

      <section>
        <h2 className={judulBagian}>Daftar alat ({devices.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {devices.map((d) => (
            <KartuAlat
              key={d.deviceId}
              alat={d}
              status={statusPer[d.deviceId]}
              defs={defs}
              terpilih={alatDipilih?.deviceId === d.deviceId}
              onPilih={() => setDipilih(d.deviceId)}
            />
          ))}
        </div>
      </section>

      {alatDipilih && (
        <DetailAlat
          key={alatDipilih.deviceId}
          alat={alatDipilih}
          status={statusPer[alatDipilih.deviceId]}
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

function StatusPill({ status }) {
  return (
    <span className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${KOTAK[status.nada]} ${TEKS[status.nada]}`}>
      <span className={`w-2 h-2 rounded-full ${TITIK[status.nada]}`} aria-hidden="true" />
      {status.label}
    </span>
  );
}

function PerluDitangani({ problems, defs, now, onTandai, ackId }) {
  const [semua, setSemua] = useState(false);
  const [lengkap, setLengkap] = useState(false);
  const daftar = [...(semua ? problems : problems.filter((p) => masalahAktif(p, now)))].sort(
    (a, b) =>
      (URUT_TINGKAT[jenisMasalah(b).tingkat] ?? 0) - (URUT_TINGKAT[jenisMasalah(a).tingkat] ?? 0) ||
      new Date(b.at).getTime() - new Date(a.at).getTime()
  );
  const tampil = lengkap ? daftar : daftar.slice(0, 6);

  return (
    <section>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide">
          {semua ? 'Semua masalah (7 hari)' : 'Perlu ditangani'}
        </h2>
        <label className="flex items-center gap-1.5 text-xs text-jp-hijau-tua">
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
          <ul className="flex flex-col gap-2">
            {tampil.map((m) => (
              <KartuMasalah key={m.id} masalah={m} defs={defs} now={now} onTandai={onTandai} ackId={ackId} />
            ))}
          </ul>
          {daftar.length > tampil.length && (
            <button type="button" onClick={() => setLengkap(true)} className="mt-2 text-sm text-jp-hijau-tua underline">
              Tampilkan semua ({daftar.length})
            </button>
          )}
        </>
      )}
    </section>
  );
}

function KartuMasalah({ masalah: m, defs, now, onTandai, ackId, tampilkanAlat = true }) {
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
    <li className={`rounded-xl border p-3 ${KOTAK[nada]}`}>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-2 min-w-0">
          {nada === 'merah' ? (
            <XCircle className="w-5 h-5 text-jp-merah-tanah shrink-0 mt-0.5" />
          ) : selesai ? (
            <CheckCircle2 className="w-5 h-5 text-jp-hijau-sekunder shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-jp-hijau-tua shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex flex-col gap-1">
            <p className="text-sm font-bold text-jp-hijau-tua">{jenis.judul}</p>
            <p className="text-xs text-jp-hijau-sekunder">{keterangan.join(' · ')}</p>
            {rincian.length > 0 && (
              <ul className="list-disc pl-4 text-sm text-jp-hijau-tua">
                {rincian.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
            <p className="text-sm text-jp-hijau-tua">
              <span className="font-medium">Artinya: </span>
              {jenis.arti}
            </p>
            <p className="text-sm text-jp-hijau-tua">
              <span className="font-medium">Yang perlu dilakukan: </span>
              {jenis.tindakan}
            </p>
            {m.payload && (
              <div>
                <button type="button" onClick={() => setMentah((v) => !v)} className="text-xs text-jp-hijau-tua underline">
                  {mentah ? 'Sembunyikan' : 'Lihat'} data mentah dari alat
                </button>
                {mentah && (
                  <pre className="mt-1 p-2 rounded-lg bg-jp-krem border border-jp-hijau-garis text-[11px] text-jp-hijau-tua whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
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
              className="shrink-0 min-h-[36px] px-3 rounded-lg bg-jp-hijau-tua text-jp-krem text-xs font-medium disabled:opacity-70"
            >
              {ackId === m.alertId ? 'Memproses...' : 'Tandai sudah ditangani'}
            </button>
          ))}
      </div>
    </li>
  );
}

function KartuAlat({ alat, status, defs, terpilih, onPilih }) {
  const terakhir = alat.recentResults.find((r) => r.accepted) ?? alat.recentResults[0] ?? null;
  return (
    <button
      type="button"
      onClick={onPilih}
      aria-pressed={terpilih}
      className={`text-left rounded-xl border-2 bg-jp-krem p-4 flex flex-col gap-3 transition-colors hover:border-jp-hijau-tua ${
        terpilih ? 'border-jp-hijau-tua' : 'border-jp-hijau-garis'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-jp-hijau-tua flex items-center gap-1.5 truncate">
            <Cpu className="w-4 h-4 shrink-0" />
            {alat.label || alat.deviceId}
          </p>
          <p className="text-xs text-jp-hijau-sekunder">
            {alat.label ? `${alat.deviceId} · ` : ''}
            {alat.isMillDevice ? 'Alat di mesin giling' : 'Alat lain'}
          </p>
        </div>
        <StatusPill status={status} />
      </div>
      <p className="text-sm text-jp-hijau-tua">{status.alasan}</p>
      {terakhir ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {PARAMETER_UTAMA.map((key) => {
            const def = defs.find((d) => d.key === key);
            const nilai = terakhir.metrics?.[key];
            const baca = bacaMetrik(nilai, def);
            return (
              <div key={key} className="flex items-center justify-between gap-2">
                <span className="text-jp-hijau-sekunder">{def?.label ?? key}</span>
                <span className="flex items-center gap-1.5 font-medium text-jp-hijau-tua" title={baca.label}>
                  <span className={`w-2 h-2 rounded-full ${TITIK[baca.nada]}`} aria-hidden="true" />
                  {formatNilai(nilai, def)}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-jp-hijau-sekunder">Belum ada hasil pemeriksaan.</p>
      )}
      <p className="text-xs text-jp-hijau-sekunder">
        24 jam terakhir: {alat.stats24h.accepted} hasil dipakai · {alat.stats24h.rejected} ditolak
      </p>
    </button>
  );
}

function DetailAlat({ alat, status, masalah, defs, now, onTandai, ackId }) {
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
    <section className="rounded-xl border border-jp-hijau-garis p-4 flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="font-bold text-lg text-jp-hijau-tua">Detail alat: {alat.label || alat.deviceId}</h2>
          <p className="text-sm text-jp-hijau-tua">{status.alasan}</p>
        </div>
        <StatusPill status={status} />
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
        <Info label="ID alat" nilai={alat.deviceId} />
        <Info label="Data terakhir" nilai={alat.lastSeenAt ? `${relatif(alat.lastSeenAt, now)} (${formatDateTime(alat.lastSeenAt)})` : 'Belum pernah'} />
        <Info
          label="Batch yang sedang digiling"
          nilai={
            alat.activeBatch ? (
              <Link to={`/dashboard/batch/${alat.activeBatch.batchId}`} className="underline">
                #{alat.activeBatch.tokenId}
              </Link>
            ) : (
              'Tidak ada'
            )
          }
        />
        <Info label="24 jam terakhir" nilai={`${alat.stats24h.accepted} dipakai, ${alat.stats24h.rejected} ditolak`} />
      </dl>

      {!alat.lastSeenAt && <PanduanBelumTerhubung alat={alat} />}

      {terakhir && <PengukuranTerakhir hasil={terakhir} defs={defs} />}

      {metrik && hasil.filter((r) => r.accepted).length >= 2 && (
        <Tren hasil={hasil} defs={defs} diukur={diukur} metrik={metrik} setMetrik={setMetrik} />
      )}

      {hasil.length > 0 && <Riwayat hasil={hasil} defs={defs} now={now} />}

      <div>
        <h3 className={judulBagian}>Masalah alat ini (7 hari terakhir)</h3>
        {masalah.length === 0 ? (
          <p className="text-sm text-jp-hijau-sekunder">Tidak ada masalah tercatat.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {masalah.map((m) => (
              <KartuMasalah key={m.id} masalah={m} defs={defs} now={now} onTandai={onTandai} ackId={ackId} tampilkanAlat={false} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Info({ label, nilai }) {
  return (
    <div>
      <dt className="text-xs text-jp-hijau-sekunder">{label}</dt>
      <dd className="font-medium text-jp-hijau-tua break-words">{nilai}</dd>
    </div>
  );
}

function PanduanBelumTerhubung({ alat }) {
  return (
    <div className="rounded-lg border border-dashed border-jp-hijau-garis p-3 text-sm text-jp-hijau-tua">
      <p className="font-medium">Alat ini belum pernah mengirim data. Yang perlu dipastikan tim IoT:</p>
      <ol className="list-decimal pl-5 mt-1 flex flex-col gap-0.5">
        <li>
          DEVICE_ID di Raspberry Pi adalah <code className="px-1 rounded bg-jp-krem">{alat.deviceId}</code>.
        </li>
        <li>Jembatan RiceGrader sudah berjalan di server IoT (panduan: Backend/README.md, bagian "Jembatan RiceGrader").</li>
        <li>Server IoT tersambung ke internet.</li>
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
      <h3 className={judulBagian}>Pengukuran terakhir</h3>
      <p className="text-xs text-jp-hijau-sekunder mb-2">{keterangan.join(' · ')}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-jp-hijau-garis text-xs text-jp-hijau-sekunder">
              <th className="py-1.5 pr-3 font-medium">Parameter</th>
              <th className="py-1.5 pr-3 font-medium">Hasil</th>
              <th className="py-1.5 pr-3 font-medium">Batas normal</th>
              <th className="py-1.5 font-medium">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {diukur.map((def) => {
              const nilai = hasil.metrics[def.key];
              const baca = bacaMetrik(nilai, def);
              return (
                <tr key={def.key} className="border-b border-jp-hijau-garis last:border-0 align-top">
                  <td className="py-2 pr-3 text-jp-hijau-tua">{def.label}</td>
                  <td className="py-2 pr-3 font-bold text-jp-hijau-tua whitespace-nowrap">{formatNilai(nilai, def)}</td>
                  <td className="py-2 pr-3 text-jp-hijau-sekunder whitespace-nowrap">{batasNormal(def)}</td>
                  <td className="py-2">
                    <span className={`inline-flex items-center gap-1.5 font-medium ${TEKS[baca.nada]}`}>
                      <span className={`w-2 h-2 rounded-full ${TITIK[baca.nada]}`} aria-hidden="true" />
                      {baca.label}
                    </span>
                    {baca.petunjuk && <p className="text-xs text-jp-hijau-sekunder">{baca.petunjuk}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {tidakDiukur.length > 0 && (
        <p className="text-xs text-jp-hijau-sekunder mt-2">
          Tidak diukur alat ini, diisi manual oleh QA di halaman batch: {tidakDiukur.join(', ')}.
        </p>
      )}
      {hasil.grainCount ? (
        <p className="text-xs text-jp-hijau-sekunder">Persentase dihitung dari jumlah butir, bukan dari berat.</p>
      ) : null}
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
        <h3 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide">Tren {titik.length} pemeriksaan terakhir</h3>
        <select
          value={metrik}
          onChange={(e) => setMetrik(e.target.value)}
          className="min-h-[40px] px-3 rounded-lg border border-jp-hijau-garis bg-jp-krem text-jp-hijau-tua text-sm"
        >
          {diukur.map((d) => (
            <option key={d.key} value={d.key}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      {titik.length < 2 ? (
        <p className="text-sm text-jp-hijau-sekunder">Belum cukup data untuk grafik.</p>
      ) : (
        <MiniLineChart points={titik} def={def} />
      )}
      <p className="text-xs text-jp-hijau-sekunder mt-1">Garis putus-putus = batas normal. Titik kuning = di luar batas normal.</p>
    </div>
  );
}

function Riwayat({ hasil, defs, now }) {
  const kolom = PARAMETER_UTAMA.map((k) => defs.find((d) => d.key === k)).filter(Boolean);
  return (
    <div>
      <h3 className={judulBagian}>Riwayat pemeriksaan ({hasil.length} terakhir)</h3>
      <div className="overflow-x-auto max-h-72 overflow-y-auto">
        <table className="w-full text-xs">
          <thead>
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
                      <td key={d.key} className="py-1.5 pr-3 text-jp-hijau-tua whitespace-nowrap" title={baca.label}>
                        <span className="inline-flex items-center gap-1">
                          <span className={`w-1.5 h-1.5 rounded-full ${TITIK[baca.nada]}`} aria-hidden="true" />
                          {formatNilai(nilai, d)}
                        </span>
                      </td>
                    );
                  })}
                  <td className="py-1.5 text-jp-hijau-tua">{r.accepted ? 'Dipakai' : `Tidak dipakai: ${jenis.judul.toLowerCase()}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
    <details className="rounded-xl border border-jp-hijau-garis p-4 text-sm">
      <summary className="cursor-pointer font-medium text-jp-hijau-tua">Arti setiap status</summary>
      <ul className="mt-3 flex flex-col gap-2">
        {daftar.map(([nada, label, arti]) => (
          <li key={label} className="flex items-start gap-3">
            <StatusPill status={{ nada, label }} />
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
      {coords.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={c.isAnomaly ? 4 : 2.5} fill={c.isAnomaly ? 'var(--color-jp-amber)' : 'var(--color-jp-hijau-tua)'} />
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
