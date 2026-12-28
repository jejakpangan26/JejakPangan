import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import PabrikLayout from '../../components/pabrik/PabrikLayout';
import StatusPill from '../../components/pabrik/StatusPill';
import SimulatedBadge from '../../components/SimulatedBadge';
import Kartu from '../../components/ui/Kartu';
import Banner from '../../components/ui/Banner';
import { Pemuat, Galat } from '../../components/ui/Keadaan';
import LangkahBatch from '../../components/pabrik/detail/LangkahBatch';
import PanelAksi from '../../components/pabrik/detail/PanelAksi';
import BagianMutu from '../../components/pabrik/detail/BagianMutu';
import {
  BagianData,
  BagianFoto,
  BagianBlockchain,
  BagianQr,
  BagianRiwayat,
} from '../../components/pabrik/detail/BagianLain';
import api from '../../services/api';
import { useModeChain, perluPenandaSimulasi } from '../../services/modeChain';
import { formatDate, formatWeight } from '../../utils/format';
import { QUALITY_PARAM_FALLBACK } from '../../utils/qualityClass';
import { nomorBatch } from '../../utils/nomorBatch';
import { adaAksi } from '../../utils/detailBatch';
import { jenisBatch, LABEL_PENDEK } from '../../utils/mesin';

const POLL_MS = 10_000;
const POLLING_STATUSES = ['queued', 'milling', 'iot_complete'];

const KEMBALI = { ke: '/pabrik/batch', label: 'Daftar batch' };

// L09. Detail batch -- `/pabrik/batch/:batchId` (user-flow.md bagian 3.1.F/G
// dan bagian 5). `[#1]`: polling, bukan realtime, sampai Pertanyaan #1
// dijawab.
//
// Susunan: aksi yang tersedia di atas, lalu tahap batch, lalu data. Di
// desktop QR dan blockchain ada di kolom kanan.
export default function DetailBatch() {
  const { batchId } = useParams();
  const location = useLocation();
  const mode = useModeChain();

  const [batch, setBatch] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [qualityParamDefs, setQualityParamDefs] = useState(QUALITY_PARAM_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stale, setStale] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(() => {
    Promise.all([
      api.get(`/batches/${batchId}`),
      api.get(`/batches/${batchId}/photos`).catch(() => null),
    ])
      .then(([batchRes, photosRes]) => {
        setBatch(batchRes.data?.data ?? null);
        if (photosRes) setPhotos(photosRes.data?.data ?? []);
        setError(null);
        setStale(false);
      })
      .catch((err) => {
        setError(err.friendlyMessage || 'Gagal memuat detail batch.');
        setStale(true);
      })
      .finally(() => setLoading(false));
  }, [batchId]);

  useEffect(() => {
    api
      .get('/reference')
      .then((response) => {
        const list = response.data?.data?.qualityParams;
        if (Array.isArray(list) && list.length > 0) setQualityParamDefs(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // setLoading(true) dan load() dipanggil lewat setTimeout (bukan langsung
    // di badan effect) supaya tidak melanggar react-hooks/set-state-in-effect.
    const timer = setTimeout(() => {
      setLoading(true);
      load();
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId]);

  useEffect(() => {
    if (!batch || !POLLING_STATUSES.includes(batch.status)) return undefined;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch?.status, load]);

  if (loading) {
    return (
      <PabrikLayout title="Detail batch" kembali={KEMBALI}>
        <Pemuat teks="Memuat batch..." />
      </PabrikLayout>
    );
  }

  if (error && !batch) {
    return (
      <PabrikLayout title="Detail batch" kembali={KEMBALI}>
        <Galat pesan={error} onUlang={load} />
      </PabrikLayout>
    );
  }

  if (!batch) return null;

  const actions = batch.availableActions ?? [];
  // Tombol "Isi parameter mutu" di panel aksi hanya bila formulirnya memang
  // muncul di bagian Mutu (ada parameter yang belum masuk).
  const sources = batch.quality?.sources ?? {};
  const adaMutuKosong = qualityParamDefs.some((p) => !(p.key in sources));
  const aksiPanel = adaMutuKosong ? actions : actions.filter((a) => a !== 'inputQuality');
  const justCreated = location.state?.justCreated;
  const tampilQr = actions.includes('printQr') && batch.qr;

  return (
    <PabrikLayout
      title={`Batch ${nomorBatch(batch)}`}
      kembali={KEMBALI}
      judulTambahan={
        <>
          <StatusPill status={batch.status} label={batch.statusLabel} />
          {perluPenandaSimulasi(batch, mode) && <SimulatedBadge />}
        </>
      }
      subjudul={`${LABEL_PENDEK[jenisBatch(batch)]} · ${batch.riceVariety} · ${formatWeight(batch.weightKg)} · panen ${formatDate(batch.harvestDate)}`}
    >
      <div className="flex flex-col gap-5">
        {justCreated && (
          <Banner nada="sukses">
            Batch berhasil didaftarkan. {location.state?.started ? 'Langsung digiling.' : 'Masuk antrean.'}
          </Banner>
        )}

        {stale && (
          <Banner nada="peringatan">Data tidak terbarui karena koneksi bermasalah. Menampilkan data terakhir.</Banner>
        )}

        {/* Penolakan mutu cukup judulnya: rinciannya ada di bagian Mutu. Alasan
            penolakan lain (mis. dari distributor) tidak tampil di tempat lain. */}
        {batch.rejection &&
          (batch.rejection.source === 'quality' ? (
            <Banner nada="galat" judul="Batch ditolak: tidak memenuhi standar mutu SNI 6128:2020" />
          ) : (
            <Banner nada="galat" judul={batch.rejection.sourceLabel}>
              {batch.rejection.reason}
            </Banner>
          ))}

        {adaAksi(batch, aksiPanel) && <PanelAksi batch={batch} actions={aksiPanel} onChanged={load} />}

        <Kartu padding="px-3 py-5 sm:px-6">
          <LangkahBatch batch={batch} />
        </Kartu>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            <BagianData batch={batch} />
            <BagianMutu batch={batch} actions={actions} paramDefs={qualityParamDefs} onSaved={load} />
            <BagianFoto batchId={batch.batchId} photos={photos} actions={actions} onUploaded={load} />
            <BagianRiwayat history={batch.history} />
          </div>
          <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24">
            {tampilQr && <BagianQr batch={batch} />}
            <BagianBlockchain batch={batch} actions={actions} onCommitted={load} />
          </div>
        </div>
      </div>
    </PabrikLayout>
  );
}
