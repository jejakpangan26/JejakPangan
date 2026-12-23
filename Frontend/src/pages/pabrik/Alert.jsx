import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import { GrupMasalah, RingkasTingkat } from '../../components/iot/KelompokMasalah';
import Banner from '../../components/ui/Banner';
import { Pemuat, Galat } from '../../components/ui/Keadaan';
import api from '../../services/api';
import { alertKeMasalah, kelompokkanMasalah, masalahAktif } from '../../utils/iotMonitor';
import { nomorBatch } from '../../utils/nomorBatch';
import { KOTAK } from '../../utils/nadaKelas';

const POLL_MS = 30_000;
// Batas GET /alerts per halaman (Backend/src/lib/pagination.js).
const BATAS = 100;

// Alert Admin Pabrik -- `/pabrik/alert`, dibuka dari kartu "Alert belum dibaca"
// di Antrean (D11). GET /alerts sudah disaring Backend: hanya alert batch milik
// operator ini dan alert alat (tanpa batch). Pengelompokan dan tampilannya sama
// dengan Monitoring IoT Admin JejakPangan (components/iot/KelompokMasalah).
//
// GET /iot/monitor sengaja tidak dipakai: endpoint itu tidak menyaring per
// pemilik, jadi akan menampilkan alert batch operator lain.
export default function AlertPabrik() {
  const [masalah, setMasalah] = useState(null);
  const [defs, setDefs] = useState([]);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const [semua, setSemua] = useState(false);
  const [ackId, setAckId] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const timerRef = useRef(null);

  const load = useCallback(
    () =>
      api
        .get('/alerts', { params: { limit: BATAS } })
        .then((res) => {
          setMasalah((res.data?.data?.items ?? []).map(alertKeMasalah));
          setError(null);
          setStale(false);
          setNow(Date.now());
        })
        .catch((err) => {
          setError(err.friendlyMessage || 'Gagal memuat alert.');
          setStale(true);
        }),
    []
  );

  useEffect(() => {
    api
      .get('/metrics/definitions')
      .then((res) => setDefs(res.data?.data ?? []))
      .catch(() => {});
  }, []);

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

  const tandai = async (alertId) => {
    setAckId(alertId);
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      await load();
    } catch {
      // Tombol aktif lagi; operator bisa mencoba ulang.
    } finally {
      setAckId(null);
    }
  };

  const tandaiBanyak = async (alertIds) => {
    setAckId('banyak');
    try {
      for (const alertId of alertIds) await api.post(`/alerts/${alertId}/acknowledge`);
    } catch {
      // Yang sudah berhasil tetap tercatat; sisanya bisa dicoba lagi.
    } finally {
      await load();
      setAckId(null);
    }
  };

  const kembali = { ke: '/pabrik', label: 'Antrean' };

  if (masalah === null && !error) {
    return (
      <PabrikLayout title="Alert" kembali={kembali}>
        <Pemuat teks="Memuat alert..." />
      </PabrikLayout>
    );
  }

  if (masalah === null) {
    return (
      <PabrikLayout title="Alert" kembali={kembali}>
        <Galat pesan={error} onUlang={load} />
      </PabrikLayout>
    );
  }

  const daftar = semua ? masalah : masalah.filter((m) => masalahAktif(m, now));
  const grup = kelompokkanMasalah(daftar);
  const labelBatch = (m) => (m.batchId ? `Batch ${nomorBatch(m)}` : 'Alat sensor');

  return (
    <PabrikLayout title="Alert" subjudul="Kejadian pada alat sensor dan batch Anda." kembali={kembali} lebar="sempit">
      <div className="flex flex-col gap-4">
        {stale && <Banner nada="peringatan">Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.</Banner>}

        <label className="flex min-h-[44px] items-center gap-2 self-start text-sm text-jp-hijau-tua">
          <input
            type="checkbox"
            checked={semua}
            onChange={(e) => setSemua(e.target.checked)}
            className="size-4 accent-jp-hijau-tua"
          />
          Tampilkan juga yang sudah ditangani
        </label>

        {daftar.length === 0 ? (
          <div className={`flex items-center gap-2 rounded-xl border p-4 ${KOTAK.hijau}`}>
            <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-jp-hijau-tua" />
            <p className="text-sm text-jp-hijau-tua">
              {semua ? 'Belum ada alert.' : 'Semua alert sudah ditangani.'}
            </p>
          </div>
        ) : (
          <div>
            <RingkasTingkat daftar={daftar} />
            <ul className="flex flex-col gap-3">
              {grup.map((g) => (
                <GrupMasalah
                  key={g.kunci}
                  grup={g}
                  defs={defs}
                  now={now}
                  onTandai={tandai}
                  onTandaiBanyak={tandaiBanyak}
                  ackId={ackId}
                  labelBatch={labelBatch}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </PabrikLayout>
  );
}
