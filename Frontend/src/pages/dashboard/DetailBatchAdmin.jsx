import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FileDown } from 'lucide-react';
import StatusBatch from '../../components/pabrik/StatusBatch';
import QrBatch from '../../components/QrBatch';
import RincianMutu from '../../components/RincianMutu';
import Banner from '../../components/ui/Banner';
import DialogKonfirmasi from '../../components/ui/DialogKonfirmasi';
import KepalaHalaman from '../../components/ui/KepalaHalaman';
import Seksi, { JudulSeksi } from '../../components/ui/Seksi';
import Tombol from '../../components/ui/Tombol';
import { Galat, Pemuat } from '../../components/ui/Keadaan';
import { kelasInput } from '../../components/ui/kelas';
import api from '../../services/api';
import { formatDate, formatDateTime, formatWeight } from '../../utils/format';
import { keteranganOperator, penggilinganBatch } from '../../utils/nomorBatch';
import { QUALITY_PARAM_FALLBACK } from '../../utils/qualityClass';
import { labelJenis } from '../../utils/mesin';

const EVENT_LABEL = {
  created: 'Batch dibuat',
  queued: 'Masuk antrean',
  milling_started: 'Mulai digiling',
  milling_finish_requested: '"Giling Selesai" ditekan',
  iot_result: 'Hasil sensor diterima',
  quality_input: 'Parameter mutu diisi manual',
  graded: 'Kelas mutu ditentukan',
  milling_finished: 'Giling selesai',
  metadata_pinned: 'Metadata disimpan ke IPFS',
  hashed: 'Data di-hash',
  committed: 'Tercatat di blockchain',
  commit_failed: 'Pencatatan blockchain gagal',
  handoff: 'Serah terima ke distributor',
  rejected: 'Batch ditolak',
  cancelled: 'Batch dibatalkan',
  burned: 'Batch di-burn (dibatalkan permanen)',
};

// L13 (detail) -- `/admin/batch/:batchId`, usulan (user-flow.md bagian
// 5 menyebut "Detail memakai komponen L09 dalam mode baca", tapi tidak ada
// route detail terdaftar untuk admin sebelum sesi ini -- ditambahkan di
// App.jsx). File terpisah dari pabrik/DetailBatch.jsx (bukan reuse
// internal-nya, komponen di sana tidak diekspor) supaya modul tetap
// terpisah, sama seperti L05 yang hanya reuse StatusBatch/Keadaan lintas
// modul, bukan seluruh halaman.
//
// Admin Sistem hanya baca di sini (keputusan FE) -- tidak ada
// tombol aksi (batalkan, Giling Selesai, isi mutu, coba lagi commit, unggah
// foto) sama sekali, walau availableActions dari API bisa saja memuatnya
// (backend mengizinkan role admin pada endpoint yang sama). Aksi yang
// tersedia di sini hanya baca: buka explorer, unduh JSON batch (dirakit
// FE dari respons GET /batches/:id -- tidak ada endpoint unduh CSV per
// batch, kontrak-api.md bagian 2.5 / user-flow.md L13).
//
// Tambahan 1 Des 2026 (permintaan Aryabima): admin bisa melihat dan mengunduh
// QR setiap batch yang tercatat, dan mem-burn batch tercatat yang belum
// diterima distributor (mis. batch uji gladi), dikunci dengan konfirmasi ketik
// ulang nomor batch. Batch bertanda uji (isTest) bisa dihapus. Hanya dua aksi
// itu yang menulis di halaman ini.
export default function DetailBatchAdmin() {
  const { batchId } = useParams();

  const [batch, setBatch] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [paramDefs, setParamDefs] = useState(QUALITY_PARAM_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.get(`/batches/${batchId}`),
      api.get(`/batches/${batchId}/photos`).catch(() => null),
      api.get('/reference').catch(() => null),
    ])
      .then(([batchRes, photosRes, refRes]) => {
        const defs = refRes?.data?.data?.qualityParams;
        if (Array.isArray(defs) && defs.length > 0) setParamDefs(defs);
        setBatch(batchRes.data?.data ?? null);
        if (photosRes) setPhotos(photosRes.data?.data ?? []);
      })
      .catch((err) => setError(err.friendlyMessage || 'Gagal memuat detail batch.'))
      .finally(() => setLoading(false));
  }, [batchId]);

  useEffect(() => {
    // Dipanggil lewat setTimeout (bukan langsung di badan effect) supaya
    // tidak melanggar react-hooks/set-state-in-effect -- load() men-set
    // state secara sinkron di awal fungsinya. Pola sama dengan
    // pabrik/DetailBatch.jsx (Chat 4).
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(batch, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jejakpangan-batch-${batch.tokenId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) return <Pemuat teks="Memuat batch..." />;
  if (error && !batch) return <Galat pesan={error} onUlang={load} />;
  if (!batch) return null;

  return (
    <>
      <KepalaHalaman
        judul={`Batch #${batch.tokenId}`}
        kembali={{ ke: '/admin/batch', label: 'Manajemen batch' }}
        tambahan={<StatusBatch batch={batch} />}
        subjudul={`${penggilinganBatch(batch) ?? 'Penggilingan belum diisi'}, ${keteranganOperator(batch) ?? 'operator tidak tercatat'}`}
        aksi={
          <Tombol varian="kedua" onClick={handleDownloadJson}>
            <FileDown aria-hidden="true" className="size-4" /> Unduh JSON
          </Tombol>
        }
      />

      <div className="flex flex-col gap-8">
        {notice && <Banner nada="sukses">{notice}</Banner>}

        {/* Penolakan mutu cukup judulnya: penjelasannya ada di bagian Mutu. */}
        {batch.rejection && (
          <Banner nada="galat" judul={batch.rejection.sourceLabel}>
            {batch.rejection.source !== 'quality' && batch.rejection.reason}
          </Banner>
        )}

        {batch.burn && (
          <Banner nada="galat" judul={`Di-burn ${formatDateTime(batch.burn.burnedAt)}`}>
            {batch.burn.reason && <p>Alasan: {batch.burn.reason}</p>}
            <p>Token dikirim ke alamat mati, batch tidak berlaku, dan tidak muncul di daftar, ringkasan, maupun laporan.</p>
            {batch.burn.explorerUrl && (
              <a href={batch.burn.explorerUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block underline">
                Lihat transaksi burn
              </a>
            )}
          </Banner>
        )}

        <Seksi aria-labelledby="judul-data">
          <JudulSeksi id="judul-data">Data batch</JudulSeksi>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
          <InfoRow label="Jenis beras" value={labelJenis(batch)} />
          <InfoRow label="Mesin" value={batch.machine?.label ?? '-'} />
          <InfoRow label="Varietas" value={batch.riceVariety} />
          <InfoRow label="Tanggal panen" value={formatDate(batch.harvestDate)} />
          <InfoRow label="Berat input" value={formatWeight(batch.weightKg)} />
          <InfoRow label="Berat hasil IoT" value={formatWeight(batch.iotWeightKg)} />
          <InfoRow label="Ukuran kemasan" value={batch.packageSizeKg ? `${batch.packageSizeKg} kg` : '-'} />
          <InfoRow label="Jumlah kemasan" value={batch.unitCount ?? '-'} />
          <InfoRow
            label="Petani"
            value={batch.farmer ? `${batch.farmer.farmerName ?? '(nama tersembunyi)'} (${batch.farmerId ?? '-'})` : batch.farmerId ?? '-'}
          />
          <InfoRow label="Desa" value={batch.farmer?.villageName ?? '-'} />
          {batch.notes && <InfoRow label="Catatan" value={batch.notes} full />}
          {batch.millName && <InfoRow label="Nama penggilingan" value={batch.millName} />}
          {batch.partnerBatchNo && <InfoRow label="Nomor batch mitra" value={batch.partnerBatchNo} />}
        </dl>
      </Seksi>

      <Seksi aria-labelledby="judul-mutu">
        <JudulSeksi id="judul-mutu">Mutu</JudulSeksi>
        <RincianMutu batch={batch} paramDefs={paramDefs} penjelasan />
      </Seksi>

      {photos.length > 0 && (
        <Seksi aria-labelledby="judul-foto">
          <JudulSeksi id="judul-foto">Foto kemasan</JudulSeksi>
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            {photos.map((p) => (
              <a key={p.cid} href={p.url} target="_blank" rel="noreferrer" className="block aspect-square">
                <img src={p.url} alt="" className="w-full h-full object-cover rounded-md border border-jp-hijau-garis" />
              </a>
            ))}
          </div>
        </Seksi>
      )}

      {!batch.isTest && (
      <Seksi aria-labelledby="judul-blockchain">
        <JudulSeksi id="judul-blockchain">Blockchain</JudulSeksi>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4 mb-1">
          <InfoRow label="Jaringan" value={batch.chain?.network} />
          <InfoRow label="Hash transaksi" value={batch.chain?.txHash ? shorten(batch.chain.txHash) : '-'} />
        </dl>
        {batch.chain?.explorerUrl && (
          <a
            href={batch.chain.explorerUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-block text-sm text-jp-hijau-tua underline"
          >
            Lihat di explorer
          </a>
        )}
      </Seksi>
      )}

      {batch.qr && (
        <Seksi aria-labelledby="judul-qr">
          <JudulSeksi id="judul-qr">QR & label</JudulSeksi>
          <QrBatch batch={batch} />
        </Seksi>
      )}

      {batch.availableActions?.includes('burn') && (
        <BurnPanel
          batch={batch}
          onSelesai={(baru, pesan) => {
            if (baru) setBatch(baru);
            setNotice(pesan || `Batch #${batch.tokenId} sudah di-burn.`);
          }}
        />
      )}

      {batch.availableActions?.includes('deleteTest') && <HapusBatchUji batch={batch} />}

      <Seksi aria-labelledby="judul-riwayat">
        <JudulSeksi id="judul-riwayat">Riwayat</JudulSeksi>
        {!batch.history || batch.history.length === 0 ? (
          <p className="text-sm text-jp-abu-teks">Belum ada riwayat.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {[...batch.history].reverse().map((event) => (
              <li key={`${event.eventType}-${event.createdAt}`} className="flex gap-3">
                <div className="w-2 h-2 mt-1.5 rounded-full bg-jp-hijau-tua shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm text-jp-tinta">{EVENT_LABEL[event.eventType] ?? event.eventType}</p>
                  <p className="text-xs text-jp-abu-teks">
                    {formatDateTime(event.createdAt)}
                    {event.actorName ? ` · ${event.actorName}` : ''}
                  </p>
                  {event.explorerUrl && (
                    <a href={event.explorerUrl} target="_blank" rel="noreferrer" className="text-xs text-jp-hijau-tua underline">
                      Lihat transaksi
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Seksi>
      </div>
    </>
  );
}

// Batch uji tidak pernah ada di blockchain, jadi cukup dihapus dari database.
function HapusBatchUji({ batch }) {
  const navigate = useNavigate();
  const [buka, setBuka] = useState(false);
  const [menghapus, setMenghapus] = useState(false);
  const [galat, setGalat] = useState('');

  const hapus = async () => {
    setMenghapus(true);
    setGalat('');
    try {
      await api.delete(`/batches/${batch.batchId}`);
      navigate('/admin/batch', { replace: true });
    } catch (err) {
      setGalat(err.friendlyMessage || 'Batch uji gagal dihapus. Coba lagi.');
      setMenghapus(false);
      setBuka(false);
    }
  };

  return (
    <Seksi aria-labelledby="judul-hapus-uji">
      <JudulSeksi id="judul-hapus-uji">Hapus batch uji</JudulSeksi>
      {galat && (
        <Banner nada="galat" className="mb-3">
          {galat}
        </Banner>
      )}
      <Tombol varian="bahaya-garis" onClick={() => setBuka(true)}>
        Hapus batch ini
      </Tombol>
      <DialogKonfirmasi
        terbuka={buka}
        judul={`Hapus batch uji #${batch.tokenId}?`}
        labelYa="Ya, hapus"
        sibuk={menghapus}
        onYa={hapus}
        onBatal={() => setBuka(false)}
      >
        Hasil uji, foto, dan riwayatnya ikut terhapus. Tidak bisa dibatalkan.
      </DialogKonfirmasi>
    </Seksi>
  );
}

// Burn: token batch dikirim ke alamat mati 0x...dEaD dan batch hilang dari
// sistem (Backend services/burn.js). Tidak bisa dibatalkan, jadi butuh alasan,
// ketik ulang nomor batch, dan centang pernyataan.
function BurnPanel({ batch, onSelesai }) {
  const [buka, setBuka] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [paham, setPaham] = useState(false);
  const [mengirim, setMengirim] = useState(false);
  const [galat, setGalat] = useState('');

  const siap = alasan.trim().length >= 3 && konfirmasi.trim() === String(batch.tokenId) && paham && !mengirim;

  const kirim = async (e) => {
    e.preventDefault();
    if (!siap) return;
    setMengirim(true);
    setGalat('');
    try {
      // Menunggu transaksi terkonfirmasi di blockchain: bisa lebih lama dari
      // batas 30 detik bawaan klien API.
      const res = await api.post(
        `/batches/${batch.batchId}/burn`,
        { reason: alasan.trim(), confirmTokenId: Number(konfirmasi.trim()) },
        { timeout: 150_000 }
      );
      onSelesai(res.data?.data ?? null, res.data?.message);
    } catch (err) {
      setGalat(err.friendlyMessage || 'Burn gagal. Coba lagi beberapa saat.');
    } finally {
      setMengirim(false);
    }
  };

  return (
    <Seksi aria-labelledby="judul-burn">
      <JudulSeksi id="judul-burn">Burn batch</JudulSeksi>
      <p className="max-w-prose text-sm text-jp-tinta">
        Untuk batch yang tidak boleh beredar walau sudah tercatat, misalnya batch uji. Seluruh {batch.unitCount ?? ''} unit
        token dikirim ke alamat mati, QR-nya tidak berlaku lagi, halaman verifikasi menampilkan &quot;DIBATALKAN&quot;, dan
        batch hilang dari daftar, ringkasan, dan laporan. Catatan mint di blockchain tetap ada karena blockchain tidak bisa
        dihapus.
      </p>

      {!buka ? (
        <Tombol varian="bahaya-garis" onClick={() => setBuka(true)} className="mt-4">
          Burn batch ini
        </Tombol>
      ) : (
        <form onSubmit={kirim} className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="alasan-burn" className="block text-xs font-bold text-jp-hijau-tua mb-1">
              Alasan (hanya terlihat oleh admin)
            </label>
            <textarea
              id="alasan-burn"
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="mis. Batch uji gladi, data sensor dummy"
              className={`${kelasInput()} py-2`}
            />
          </div>
          <div>
            <label htmlFor="konfirmasi-burn" className="block text-xs font-bold text-jp-hijau-tua mb-1">
              Ketik <span className="font-mono">{batch.tokenId}</span> untuk konfirmasi
            </label>
            <input
              id="konfirmasi-burn"
              inputMode="numeric"
              autoComplete="off"
              value={konfirmasi}
              onChange={(e) => setKonfirmasi(e.target.value)}
              className={`${kelasInput()} max-w-40`}
            />
          </div>
          <label className="flex items-start gap-2 text-sm text-jp-hijau-tua">
            <input type="checkbox" checked={paham} onChange={(e) => setPaham(e.target.checked)} className="mt-1" />
            Saya paham burn tidak bisa dibatalkan.
          </label>
          {galat && <p className="text-sm text-jp-merah-tanah">{galat}</p>}
          <div className="flex flex-wrap gap-2">
            <Tombol type="submit" varian="bahaya" disabled={!siap}>
              {mengirim ? 'Mencatat burn di blockchain...' : `Burn batch #${batch.tokenId}`}
            </Tombol>
            <Tombol
              varian="kedua"
              disabled={mengirim}
              onClick={() => {
                setBuka(false);
                setGalat('');
              }}
            >
              Batal
            </Tombol>
          </div>
        </form>
      )}
    </Seksi>
  );
}

function InfoRow({ label, value, full }) {
  return (
    <div className={full ? 'col-span-full' : 'min-w-0'}>
      <dt className="text-xs text-jp-abu-teks">{label}</dt>
      <dd className="mt-0.5 break-words text-jp-tinta">{value || '-'}</dd>
    </div>
  );
}

function shorten(hash) {
  if (!hash || hash.length < 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}
