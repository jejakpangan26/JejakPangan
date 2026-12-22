import { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Wifi, WifiOff, Bell, ChevronRight, Plus, Cog, Inbox, Activity } from 'lucide-react';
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

const POLL_MS = 10_000;

// L06. Antrean giling -- `/pabrik` (user-flow.md bagian 3.1.E dan bagian 5,
// `[#1]`: mekanisme realtime belum dijawab, dipakai polling sampai
// Pertanyaan #1 dijawab). `GET /iot/status` dipanggil di interval yang sama
// hanya untuk hitungan alert belum ditandai (`unacknowledgedAlerts`) --
// GET /alerts tidak dipanggil terpisah karena tidak ada UI acknowledge di
// layar ini (itu L14). Gateway online/lastSeenAt dibaca dari `device` pada
// respons GET /milling/queue sendiri, jadi tidak perlu panggilan tambahan
// untuk itu.
//
// Tampilan: beranda kerja operator. Urutan baca: kondisi alat -> batch yang
// sedang digiling -> antrean berikutnya.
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

  const { device, active, queued } = queue ?? {};
  const jumlahAntre = queued?.length ?? 0;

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
          <Ringkas
            ikon={Cog}
            label="Sedang digiling"
            nilai={active?.milikOperatorLain ? 'Dipakai' : active ? '1 batch' : 'Kosong'}
            keterangan={active?.milikOperatorLain ? 'Batch operator lain' : null}
          />
          <Ringkas ikon={Inbox} label="Dalam antrean" nilai={`${jumlahAntre} batch`} />
          <Ringkas
            ikon={Bell}
            label="Alert belum dibaca"
            nilai={unacknowledgedAlerts === null ? '-' : String(unacknowledgedAlerts)}
            nada={unacknowledgedAlerts > 0 ? 'buruk' : undefined}
          />
        </dl>

        <section aria-labelledby="judul-giling">
          <h2 id="judul-giling" className="mb-3 font-heading text-lg font-bold text-jp-tinta">
            Sedang digiling
          </h2>
          {/* Mesin dipakai bersama: batch operator lain hanya dikabarkan, tanpa isinya. */}
          {active?.milikOperatorLain && (
            <Kosong ikon={Cog} judul="Mesin sedang menggiling batch operator lain">
              Batch Anda di antrean akan mulai digiling otomatis setelah mesin selesai.
            </Kosong>
          )}
          {active && !active.milikOperatorLain && (
            <BatchAktif batch={active} tandaiSimulasi={perluPenandaSimulasi(active, mode)} />
          )}
          {!active && (
            <Kosong ikon={Cog} judul="Tidak ada batch yang sedang digiling">
              Batch berikutnya di antrean akan mulai digiling secara otomatis.
            </Kosong>
          )}
        </section>

        <Kartu as="section" aria-labelledby="judul-antrean" padding="p-0" className="overflow-hidden">
          <div className="px-5 pt-5">
            <JudulSeksi id="judul-antrean" keterangan="Urutan sesuai waktu pendaftaran.">
              Antrean berikutnya ({jumlahAntre})
            </JudulSeksi>
          </div>
          {jumlahAntre === 0 ? (
            <p className="px-5 pb-5 text-sm text-jp-abu-teks">Tidak ada batch di antrean.</p>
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
      </div>
    </PabrikLayout>
  );
}

function Ringkas({ ikon: Ikon, label, nilai, nada, keterangan }) {
  const warnaNilai = nada === 'buruk' ? 'text-jp-merah-tanah' : 'text-jp-tinta';
  const warnaIkon =
    nada === 'buruk'
      ? 'bg-jp-merah-muda text-jp-merah-tanah'
      : nada === 'baik'
        ? 'bg-jp-hijau-tua text-jp-krem'
        : 'bg-jp-hijau-muda text-jp-hijau-tua';
  return (
    <Kartu padding="p-4" className="flex items-start gap-3">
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
    </Kartu>
  );
}

// Kartu hijau tua seperti kartu "Kadar air" di hero landing: elemen paling
// menonjol di layar karena ini yang sedang terjadi di mesin.
function BatchAktif({ batch, tandaiSimulasi }) {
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
