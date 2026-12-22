import { useEffect, useState } from 'react';
import { Ban, ClipboardEdit, ImagePlus, Printer, RefreshCw, Timer } from 'lucide-react';
import Kartu from '../../ui/Kartu';
import Tombol from '../../ui/Tombol';
import Banner from '../../ui/Banner';
import { kelasInput } from '../../ui/kelas';
import api from '../../../services/api';
import { gulirKe } from '../../../utils/gulirHalus';

// Default `IOT_RESULT_TIMEOUT_SEC` (kontrak-api.md bagian 4 item 6 dan
// bagian 9, T2) -- nilai sesungguhnya tidak diekspos lewat API mana pun,
// jadi dipakai default dokumen. Cuma memengaruhi hitung mundur kosmetik;
// status sungguhan tetap dari polling GET /batches/:id.
const IOT_RESULT_TIMEOUT_SEC = 300;

// "Yang perlu dilakukan" di atas halaman detail batch. Tombol muncul hanya
// bila ada di `availableActions`. Aksi yang formulirnya ada di bagian lain
// (mutu, foto, blockchain, QR) menggulir ke bagian itu; "Giling Selesai" dan
// "Batalkan batch" dijalankan di sini (logika sama seperti sebelumnya).
export default function PanelAksi({ batch, actions, onChanged }) {
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canCancel = actions.includes('cancel');
  const canFinish = actions.includes('finishMilling');
  const tunggu = batch.status === 'milling' && batch.timestamps?.finishRequestedAt;

  const handleFinish = async () => {
    setError('');
    setBusy(true);
    try {
      await api.post(`/batches/${batch.batchId}/milling/finish`);
      onChanged();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal memproses "Giling Selesai".');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (e) => {
    e.preventDefault();
    if (reason.trim().length < 3 || reason.trim().length > 500) {
      setReasonError('Alasan harus 3 sampai 500 karakter');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await api.post(`/batches/${batch.batchId}/cancel`, { reason: reason.trim() });
      setShowCancelDialog(false);
      setReason('');
      onChanged();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal membatalkan batch.');
    } finally {
      setBusy(false);
    }
  };

  const lompat = [
    actions.includes('inputQuality') && { id: 'bagian-mutu', label: 'Isi parameter mutu', Ikon: ClipboardEdit, varian: 'aksen' },
    actions.includes('printQr') && batch.qr && { id: 'bagian-qr', label: 'Cetak label QR', Ikon: Printer, varian: 'utama' },
    actions.includes('commit') && { id: 'bagian-blockchain', label: 'Ulangi pencatatan', Ikon: RefreshCw, varian: 'aksen' },
    actions.includes('uploadPhotos') && { id: 'bagian-foto', label: 'Tambah foto', Ikon: ImagePlus, varian: 'kedua' },
  ].filter(Boolean);

  return (
    <Kartu as="section" aria-labelledby="judul-aksi" className="border-jp-amber/50">
      <h2 id="judul-aksi" className="mb-3 font-heading text-base font-bold text-jp-tinta">
        Yang perlu dilakukan
      </h2>

      {tunggu && <HitungMundur finishRequestedAt={batch.timestamps.finishRequestedAt} />}

      {error && (
        <Banner nada="galat" className="mb-3">
          {error}
        </Banner>
      )}

      {!showCancelDialog && (canFinish || lompat.length > 0 || canCancel) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {canFinish && (
            <Tombol onClick={handleFinish} disabled={busy}>
              {busy ? 'Memproses...' : 'Giling Selesai'}
            </Tombol>
          )}
          {lompat.map(({ id, label, Ikon, varian }) => (
            <Tombol key={id} varian={varian} onClick={() => gulirKe(id)}>
              <Ikon aria-hidden="true" className="size-4" /> {label}
            </Tombol>
          ))}
          {canCancel && (
            <Tombol varian="bahaya-garis" onClick={() => setShowCancelDialog(true)} disabled={busy} className="sm:ml-auto">
              <Ban aria-hidden="true" className="size-4" /> Batalkan batch
            </Tombol>
          )}
        </div>
      )}

      {showCancelDialog && (
        <form onSubmit={handleCancel} className="flex flex-col gap-2 rounded-xl bg-jp-merah-muda/60 p-4">
          <label htmlFor="batal-alasan" className="text-sm font-medium text-jp-tinta">
            Alasan pembatalan
          </label>
          <textarea
            id="batal-alasan"
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setReasonError('');
            }}
            maxLength={500}
            placeholder="Minimal 3 karakter"
            aria-invalid={Boolean(reasonError)}
            className={`${kelasInput(reasonError)} py-2.5`}
          />
          {reasonError && <p className="text-xs text-jp-merah-tanah">{reasonError}</p>}
          <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Tombol
              varian="kedua"
              onClick={() => {
                setShowCancelDialog(false);
                setReason('');
                setReasonError('');
              }}
            >
              Batal
            </Tombol>
            <Tombol type="submit" varian="bahaya" disabled={busy}>
              {busy ? 'Memproses...' : 'Konfirmasi pembatalan'}
            </Tombol>
          </div>
        </form>
      )}
    </Kartu>
  );
}

function HitungMundur({ finishRequestedAt }) {
  // `now` tidak diseed dari Date.now() saat render (impure) -- diisi null
  // dulu, lalu lewat setInterval (async, bukan sinkron di badan effect).
  const [now, setNow] = useState(null);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const deadline = new Date(finishRequestedAt).getTime() + IOT_RESULT_TIMEOUT_SEC * 1000;
  const remainingMs = now === null ? null : Math.max(0, deadline - now);
  const minutes = remainingMs === null ? null : Math.floor(remainingMs / 60000);
  const seconds = remainingMs === null ? null : Math.floor((remainingMs % 60000) / 1000);

  return (
    <div className="mb-3 flex items-start gap-3 rounded-xl bg-jp-amber-muda px-4 py-3 text-sm text-jp-hijau-tua">
      <Timer aria-hidden="true" className="mt-px size-[18px] shrink-0" />
      <p>
        Menunggu hasil akhir IoT. Batch akan difinalisasi otomatis
        {remainingMs === null
          ? '...'
          : remainingMs > 0
            ? ` dalam maks. ${minutes}:${String(seconds).padStart(2, '0')}`
            : ' sebentar lagi'}
        . Tidak perlu menekan apa pun lagi.
      </p>
    </div>
  );
}
