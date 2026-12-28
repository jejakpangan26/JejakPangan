import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Wifi, WifiOff, Bell, ChevronRight, Plus, Cog, Inbox } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import TandaUji from '../../components/pabrik/TandaUji';
import KotakAngka from '../../components/ui/KotakAngka';
import Seksi, { JudulSeksi } from '../../components/ui/Seksi';
import Tombol from '../../components/ui/Tombol';
import Banner from '../../components/ui/Banner';
import { Pemuat, Galat } from '../../components/ui/Keadaan';
import api from '../../services/api';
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
      aksi={tombolBaru}
    >
      <div className="flex flex-col gap-10">
        {stale && (
          <Banner nada="peringatan">Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.</Banner>
        )}

        <section aria-label="Kondisi pabrik" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KotakAngka
            ikon={device?.online ? Wifi : WifiOff}
            label="Alat sensor"
            nilai={device?.online ? 'Online' : 'Offline'}
            buruk={!device?.online}
            keterangan={!device?.online && device?.lastSeenAt ? `Terakhir ${formatDateTime(device.lastSeenAt)}` : null}
          />
          <KotakAngka ikon={Cog} label="Sedang digiling" nilai={`${jumlahGiling} dari ${machines.length} mesin`} />
          <KotakAngka ikon={Inbox} label="Dalam antrean" nilai={`${jumlahAntre} batch`} />
          <KotakAngka
            ikon={Bell}
            label="Alert belum dibaca"
            nilai={unacknowledgedAlerts === null ? '-' : String(unacknowledgedAlerts)}
            buruk={unacknowledgedAlerts > 0}
            ke="/pabrik/alert"
            labelTautan="Lihat alert"
          />
        </section>

        {jumlahGiling > 1 && <PilihBatchDiukur machines={machines} sasaran={sensorPosition} onDipilih={load} />}

        {machines.map((m) => (
          <PanelMesin key={m.machineId} mesin={m} perluPilih={Boolean(sensorPosition?.needsChoice)} />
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
    <Seksi aria-labelledby="judul-batch-diukur" className={perluPilih ? 'rounded-md border-0! bg-jp-amber-muda p-4' : ''}>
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
                className={`flex min-h-[56px] items-center gap-3 rounded-md border-2 px-4 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber disabled:cursor-default ${
                  dipilih
                    ? 'border-jp-hijau-tua bg-jp-hijau-tua text-jp-krem'
                    : 'border-jp-hijau-garis bg-jp-putih text-jp-tinta hover:border-jp-hijau-tua'
                }`}
              >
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
    </Seksi>
  );
}

function PanelMesin({ mesin, perluPilih }) {
  const { active, queued = [] } = mesin;
  const idJudul = `judul-${mesin.machineId}`;
  return (
    <Seksi aria-labelledby={idJudul}>
      <JudulSeksi
        id={idJudul}
        keterangan={`${mesin.millingTypeLabel}${mesin.hasSensor ? ', sedang diukur RiceGrader' : ''}`}
      >
        {mesin.machineLabel}
      </JudulSeksi>

      {/* Mesin dipakai bersama: batch operator lain hanya dikabarkan, tanpa isinya. */}
      {active?.milikOperatorLain && (
        <p className="text-sm text-jp-tinta">Sedang menggiling batch operator lain. Batch Anda digiling otomatis setelah mesin selesai.</p>
      )}
      {active && !active.milikOperatorLain && (
        <BatchAktif batch={active} adaAlat={mesin.hasSensor} perluPilih={perluPilih} />
      )}
      {!active && <p className="text-sm text-jp-abu-teks">Mesin ini sedang kosong.</p>}

      <h3 className="mt-5 text-sm font-bold text-jp-tinta">
        Antrean {LABEL_PENDEK[mesin.millingType]?.toLowerCase() ?? ''} ({queued.length})
      </h3>
      {queued.length === 0 ? (
        <p className="mt-1 text-sm text-jp-abu-teks">Tidak ada batch di antrean mesin ini.</p>
      ) : (
        <ol className="mt-2 divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">
          {queued.map((batch) => (
            <li key={batch.batchId}>
              <Link
                to={`/pabrik/batch/${batch.batchId}`}
                className="flex min-h-[56px] items-center gap-4 py-2 transition-colors hover:bg-jp-putih focus-visible:outline-2 focus-visible:outline-jp-amber"
              >
                <span className="w-6 shrink-0 text-right font-heading font-bold tabular-nums text-jp-abu-teks">{batch.queuePosition ?? '-'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-jp-tinta">
                    Batch {nomorBatch(batch)} {batch.isTest && <TandaUji />}
                  </span>
                  <span className="block text-sm text-jp-abu-teks">
                    {batch.riceVariety}, {formatWeight(batch.weightKg)}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-jp-abu-teks" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Seksi>
  );
}

// Satu-satunya bidang berwarna penuh di layar ini, karena inilah yang sedang
// terjadi di mesin.
function BatchAktif({ batch, adaAlat, perluPilih }) {
  return (
    <Link
      to={`/pabrik/batch/${batch.batchId}`}
      className="block rounded-md bg-jp-hijau-tua p-4 text-jp-krem focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber sm:p-5"
    >
      <span className="flex items-start justify-between gap-4">
        <span className="min-w-0">
          <span className="block text-sm font-bold text-jp-amber">Sedang digiling{batch.isTest && ', batch uji'}</span>
          <span className="mt-1 block font-heading text-2xl font-bold sm:text-3xl">Batch {nomorBatch(batch)}</span>
          <span className="block text-jp-krem/80">
            {batch.riceVariety}, {formatWeight(batch.weightKg)}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="mt-1 size-6 shrink-0 text-jp-krem/70" />
      </span>

      <span className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-jp-krem/90">
        <span>
          {batch.readingsCount ?? 0} pembacaan sensor
          {batch.lastReadingAt && `, terakhir ${formatDateTime(batch.lastReadingAt)}`}
        </span>
        {!adaAlat && (
          <span className="text-jp-amber">
            {perluPilih ? 'Menunggu pilihan batch yang diukur RiceGrader.' : 'RiceGrader sedang mengukur batch di mesin lain.'}
          </span>
        )}
      </span>

      {batch.instruction && <span className="mt-3 block border-t border-jp-krem/25 pt-3 font-medium">{batch.instruction}</span>}
    </Link>
  );
}
