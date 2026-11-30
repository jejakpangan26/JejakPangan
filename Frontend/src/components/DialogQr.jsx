import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import QrBatch from './QrBatch';

// Dialog QR batch untuk daftar batch admin. Memakai <dialog> bawaan browser:
// fokus terkunci di dalam dialog dan tombol Esc menutupnya.
export default function DialogQr({ batch, onTutup }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (batch && d && !d.open) d.showModal();
  }, [batch]);

  if (!batch) return null;

  return (
    <dialog
      ref={ref}
      onClose={onTutup}
      // Klik di luar kotak (area backdrop) menutup dialog.
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      aria-labelledby="judul-dialog-qr"
      className="m-auto w-[min(92vw,400px)] rounded-2xl border border-jp-hijau-garis bg-jp-krem p-0 text-jp-hijau-tua backdrop:bg-black/40"
    >
      <div className="p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="judul-dialog-qr" className="font-heading text-lg font-bold">
            QR batch #{batch.tokenId}
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            aria-label="Tutup"
            className="rounded-full p-1.5 hover:bg-jp-hijau-muda"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <QrBatch batch={batch} />
      </div>
    </dialog>
  );
}
