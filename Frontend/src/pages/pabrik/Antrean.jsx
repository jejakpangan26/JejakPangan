import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Wifi, WifiOff, Bell, ChevronRight, Plus, Cog, Inbox, Activity, ScanLine } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import SimulatedBadge from '../../components/SimulatedBadge';
import Kartu, { JudulSeksi } from '../../components/ui/Kartu';
import Tombol from '../../components/ui/Tombol';
import Banner from '../../components/ui/Banner';
import { Pemuat, Kosong, Galat } from '../../components/ui/Keadaan';
import api from '../../services/api';
import { useModeChain, perluPenandaSimulasi } from '../../services/modeChain';
import { nomorBatch } from '../../utils/nomorBatch';
import { formatDateTime, formatWeight } from '../../utils/format';
import { LABEL_PENDEK } from '../../utils/mesin';

const POLL_MS = 10_000;

// L06. Antrean giling -- `/pabrik` (user-flow.md bagian 3.1.E dan bagian 5,
// `[#1]`: mekanisme realtime belum dijawab, dipakai polling sampai
// Pertanyaan #1 dijawab). `GET /iot/status` dipanggil di interval yang sama
// hanya untuk hitungan alert belum ditandai (`unacknowledgedAlerts`). Kartu
// hitungannya membuka layar alert (`/pabrik/alert`, pages/pabrik/Alert.jsx)
// untuk membaca dan menandai alert. Gateway online/lastSeenAt dibaca dari `device` pada
// respons GET /milling/queue sendiri, jadi tidak perlu panggilan tambahan
// untuk itu.
//
// Tampilan: beranda kerja operator. Urutan baca: kondisi alat -> tiap mesin
// (pemutihan / tanpa pemutihan) dengan batch yang sedang digiling dan
// antreannya. Kedua mesin bisa menggiling bersamaan. Hasil RiceGrader otomatis
// masuk ke batch yang berjalan; operator hanya ditanya saat dua batch berjalan
// bersamaan (permintaan operator, 28 Des 2026).
export default function Antrean() {
  const [queue, setQueue] = useState(null);
  const [unacknowledgedAlerts, setUnacknowledgedAlerts] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stale, setStale] = useState(false);
  const timerRef = useRef(null);
  const mode = useModeChain();

  const load = useCallback(() => {
    Promise.all([api.get('/milling/queue'), api.get('/iot/status').catch(() => null)])
      .then(([queueRes, iotRes]) => {
        setQueue(queueRes.data?.data ?? null);
        if (iotRes) setUnacknowledgedAlerts(iotRes.data?.data?.unacknowledgedAlerts ?? null);
        setError(null);
        setStale(false);
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat antrean.');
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

  const tombolBaru = (
    <Tombol ke="/pabrik/batch/baru">
      <Plus aria-hidden="true" className="size-4" /> Batch baru
    </Tombol>
  );

  if (loading) {
    return (
      <PabrikLayout title="Antrean giling" aksi={tombolBaru}>
        <Pemuat teks="Memuat antrean..." />
      </PabrikLayout>
    );
  }

  if (error && !queue) {
    return (
      <PabrikLayout title="Antrean giling" aksi={tombolBaru}>
        <Galat pesan={error} onUlang={load} />
      </PabrikLayout>
    );
  }

  const { device, machines = [], sensorPosition } = queue ?? {};
  const jumlahAntre = machines.reduce((n, m) => n + (m.queued?.length ?? 0), 0);
  const jumlahGiling = machines.filter((m) => m.active).length;

  return (
    <PabrikLayout
      title="Antrean giling"
      subjudul="Diperbarui otomatis setiap 10 detik."
      aksi={tombolBaru}
    >
      <div className="flex flex-col gap-6">
        {stale && (
          <Banner nada="peringatan">Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.</Banner>
        )}

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Ringkas
            ikon={device?.online ? Wifi : WifiOff}
            label="Alat sensor"
            nilai={device?.online ? 'Online' : 'Offline'}
            nada={device?.online ? 'baik' : 'buruk'}
            keterangan={
              !device?.online && device?.lastSeenAt ? `Terakhir ${formatDateTime(device.lastSeenAt)}` : null
            }
          />
          <Ringkas ikon={Cog} label="Sedang digiling" nilai={`${jumlahGiling} dari ${machines.length} mesin`} />
          <Ringkas ikon={Inbox} label="Dalam antrean" nilai={`${jumlahAntre} batch`} />
          <Ringkas
            ikon={Bell}
            label="Alert belum dibaca"
            nilai={unacknowledgedAlerts === null ? '-' : String(unacknowledgedAlerts)}
            nada={unacknowledgedAlerts > 0 ? 'buruk' : undefined}
            ke="/pabrik/alert"
            labelTautan="Lihat alert"
          />
        </dl>

        {jumlahGiling > 1 && <PilihBatchDiukur machines={machines} sasaran={sensorPosition} onDipilih={load} />}

        {machines.map((m) => (
          <PanelMesin key={m.machineId} mesin={m} mode={mode} perluPilih={Boolean(sensorPosition?.needsChoice)} />
        ))}
      </div>
    </PabrikLayout>
  );
}

// Hanya tampil saat dua mesin menggiling bersamaan: RiceGrader cuma satu dan
// datanya tidak menyebut batch, jadi operator memilih batch yang diukur.
// Sebelum dipilih, hasil alat tidak dimasukkan ke batch mana pun.
function PilihBatchDiukur({ machines, sasaran, onDipilih }) {
  const [menyimpan, setMenyimpan] = useState(null);
  const [galat, setGalat] = useState('');
  const perluPilih = Boolean(sasaran?.needsChoice);

  const pilih = async (machineId) => {
    setGalat('');
    setMenyimpan(machineId);
    try {
      await api.put('/milling/sensor-position', { machineId });
      onDipilih();
    } catch (err) {
      setGalat(err.friendlyMessage || 'Pilihan tidak tersimpan.');
    } finally {
      setMenyimpan(null);
    }
  };

  return (
    <Kartu as="section" aria-labelledby="judul-batch-diukur" className={perluPilih ? 'border-2! border-jp-amber!' : ''}>
      <JudulSeksi
        id="judul-batch-diukur"
        keterangan={
          perluPilih
            ? 'Dua mesin sedang menggiling. Pilih dulu sebelum mengukur, supaya hasilnya masuk ke batch yang benar.'
            : 'Hasil berikutnya masuk ke batch yang dipilih. Ganti bila alat dipakai untuk batch satunya.'
        }
      >
        RiceGrader sedang mengukur batch mana?
      </JudulSeksi>
      <div role="radiogroup" aria-labelledby="judul-batch-diukur" className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {machines
          .filter((m) => m.active)
          .map((m) => {
            const dipilih = m.hasSensor;
            return (
              <button
                key={m.machineId}
                type="button"
                role="radio"
                aria-checked={dipilih}
                disabled={dipilih || menyimpan !== null}
                onClick={() => pilih(m.machineId)}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border-2 px-4 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber disabled:cursor-default ${
                  dipilih
                    ? 'border-jp-hijau-tua bg-jp-hijau-tua text-jp-krem'
                    : 'border-jp-hijau-garis bg-jp-putih text-jp-tinta hover:border-jp-hijau-tua'
                }`}
              >
                <ScanLine aria-hidden="true" className={`size-5 shrink-0 ${dipilih ? 'text-jp-amber' : 'text-jp-hijau-sekunder'}`} />
                <span className="min-w-0">
                  <span className="block font-medium">
                    {m.active.milikOperatorLain ? 'Batch operator lain' : `Batch ${nomorBatch(m.active)}`}
                  </span>
                  <span className={`block text-xs ${dipilih ? 'text-jp-krem/80' : 'text-jp-abu-teks'}`}>
                    {menyimpan === m.machineId ? 'Menyimpan...' : m.machineLabel}
                  </span>
                </span>
              </button>
            );
          })}
      </div>
      {sasaran?.changedAt && (
        <p className="mt-2 text-xs text-jp-abu-teks">
          Dipilih {formatDateTime(sasaran.changedAt)}
          {sasaran.changedBy ? ` oleh ${sasaran.changedBy}` : ''}.
        </p>
      )}
      {galat && (
        <p role="alert" className="mt-2 text-xs font-medium text-jp-merah-tanah">
          {galat}
        </p>
      )}
    </Kartu>
  );
}

function PanelMesin({ mesin, mode, perluPilih }) {
  const { active, queued = [] } = mesin;
  const idJudul = `judul-${mesin.machineId}`;
  return (
    <section aria-labelledby={idJudul} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id={idJudul} className="font-heading text-lg font-bold text-jp-tinta">
          {mesin.machineLabel}
        </h2>
        <span className="rounded-full bg-jp-hijau-muda px-2.5 py-0.5 text-xs font-medium text-jp-hijau-tua">
          {mesin.millingTypeLabel}
        </span>
        {mesin.hasSensor && (
          <span className="inline-flex items-center gap-1 rounded-full bg-jp-amber-muda px-2.5 py-0.5 text-xs font-medium text-jp-hijau-tua">
            <ScanLine aria-hidden="true" className="size-3.5" /> Diukur RiceGrader
          </span>
        )}
      </div>

      {/* Mesin dipakai bersama: batch operator lain hanya dikabarkan, tanpa isinya. */}
      {active?.milikOperatorLain && (
        <Kosong ikon={Cog} judul="Mesin sedang menggiling batch operator lain">
          Batch Anda di antrean mesin ini akan mulai digiling otomatis setelah mesin selesai.
        </Kosong>
      )}
      {active && !active.milikOperatorLain && (
        <BatchAktif batch={active} tandaiSimulasi={perluPenandaSimulasi(active, mode)} adaAlat={mesin.hasSensor} perluPilih={perluPilih} />
      )}
      {!active && (
        <Kosong ikon={Cog} judul="Mesin ini sedang kosong">
          Batch berikutnya di antrean mesin ini akan mulai digiling secara otomatis.
        </Kosong>
      )}

      <Kartu padding="p-0" className="overflow-hidden">
        <div className="px-5 pt-5">
          <JudulSeksi keterangan="Urutan sesuai waktu pendaftaran.">
            Antrean {LABEL_PENDEK[mesin.millingType]?.toLowerCase() ?? ''} ({queued.length})
          </JudulSeksi>
        </div>
        {queued.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-jp-abu-teks">Tidak ada batch di antrean mesin ini.</p>
        ) : (
          <ol className="divide-y divide-jp-hijau-garis/70 border-t border-jp-hijau-garis/70">
            {queued.map((batch) => (
              <li key={batch.batchId}>
                <Link
                  to={`/pabrik/batch/${batch.batchId}`}
                  className="flex min-h-[64px] items-center gap-4 px-5 py-3 transition-colors hover:bg-jp-krem focus-visible:bg-jp-krem focus-visible:outline-none"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-jp-hijau-muda font-heading text-sm font-bold text-jp-hijau-tua">
                    {batch.queuePosition ?? '-'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-jp-tinta">Batch {nomorBatch(batch)}</p>
                    <p className="text-sm text-jp-abu-teks">
                      {batch.riceVariety} · {formatWeight(batch.weightKg)}
                    </p>
                  </div>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-jp-hijau-sekunder" />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Kartu>
    </section>
  );
}

// ke: kartu jadi tautan (seluruh kartu bisa diklik). Tautannya diletakkan di
// dalam kartu, bukan membungkusnya, karena isi kartu adalah dt/dd milik <dl>.
function Ringkas({ ikon: Ikon, label, nilai, nada, keterangan, ke, labelTautan }) {
  const warnaNilai = nada === 'buruk' ? 'text-jp-merah-tanah' : 'text-jp-tinta';
  const warnaIkon =
    nada === 'buruk'
      ? 'bg-jp-merah-muda text-jp-merah-tanah'
      : nada === 'baik'
        ? 'bg-jp-hijau-tua text-jp-krem'
        : 'bg-jp-hijau-muda text-jp-hijau-tua';
  return (
    <Kartu
      padding="p-4"
      className={`relative flex items-start gap-3 ${ke ? 'transition-colors hover:border-jp-hijau-tua focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-jp-amber' : ''}`}
    >
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${warnaIkon}`}>
        <Ikon aria-hidden="true" className="size-[18px]" />
      </span>
      <div className="flex min-w-0 flex-col-reverse">
        <dt className="text-xs text-jp-abu-teks">{label}</dt>
        <dd className={`font-heading text-lg font-bold leading-tight ${warnaNilai}`}>
          {nilai}
          {keterangan && <span className="block font-body text-xs font-normal text-jp-abu-teks">{keterangan}</span>}
        </dd>
      </div>
      {ke && (
        <Link to={ke} className="absolute inset-0 rounded-2xl focus-visible:outline-none">
          <span className="sr-only">{labelTautan ?? label}</span>
        </Link>
      )}
      {ke && <ChevronRight aria-hidden="true" className="absolute right-3 top-4 size-5 text-jp-hijau-sekunder" />}
    </Kartu>
  );
}

// Kartu hijau tua seperti kartu "Kadar air" di hero landing: elemen paling
// menonjol di layar karena ini yang sedang terjadi di mesin.
function BatchAktif({ batch, tandaiSimulasi, adaAlat, perluPilih }) {
  return (
    <Link
      to={`/pabrik/batch/${batch.batchId}`}
      className="group relative block overflow-hidden rounded-2xl bg-jp-hijau-tua p-5 text-jp-krem shadow-jp-angkat transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber sm:p-6"
    >
      <span aria-hidden="true" className="jp-hero-cahaya pointer-events-none absolute -right-24 -top-24 size-72 opacity-70" />
      <div className="relative flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-jp-amber">
            <span aria-hidden="true" className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-jp-amber opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-jp-amber" />
            </span>
            Sedang digiling
          </p>
          <p className="mt-2 font-heading text-3xl font-bold tracking-tight">Batch {nomorBatch(batch)}</p>
          <p className="mt-1 text-jp-krem/80">
            {batch.riceVariety} · {formatWeight(batch.weightKg)}
          </p>
        </div>
        <ChevronRight aria-hidden="true" className="mt-1 size-6 shrink-0 text-jp-krem/70 transition-transform group-hover:translate-x-0.5" />
      </div>

      <div className="relative mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-jp-krem/90">
        <span className="inline-flex items-center gap-1.5">
          <Activity aria-hidden="true" className="size-4 text-jp-amber" />
          {batch.readingsCount ?? 0} pembacaan sensor
        </span>
        {batch.lastReadingAt && <span>Terakhir {formatDateTime(batch.lastReadingAt)}</span>}
        {!adaAlat && (
          <span className="text-jp-amber">
            {perluPilih ? 'Menunggu pilihan batch yang diukur RiceGrader.' : 'RiceGrader sedang mengukur batch di mesin lain.'}
          </span>
        )}
        {tandaiSimulasi && <SimulatedBadge />}
      </div>

      {batch.instruction && (
        <p className="relative mt-4 rounded-xl bg-jp-amber-muda px-4 py-3 text-sm font-medium text-jp-hijau-tua">
          {batch.instruction}
        </p>
      )}
    </Link>
  );
}
