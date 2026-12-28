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

  // Klik di luar kotak (area backdrop) menutup dialog. Hanya pelengkap untuk
  // mouse: keyboard menutup dengan Esc (bawaan <dialog>) dan tombol Tutup.
  useEffect(() => {
    const d = ref.current;
    if (!batch || !d) return undefined;
    const klik = (e) => e.target === d && d.close();
    d.addEventListener('click', klik);
    return () => d.removeEventListener('click', klik);
  }, [batch]);

  if (!batch) return null;

  return (
    <dialog
      ref={ref}
      onClose={onTutup}
      aria-labelledby="judul-dialog-qr"
      className="m-auto w-[min(92vw,400px)] rounded-md border border-jp-hijau-garis bg-jp-krem p-0 text-jp-tinta backdrop:bg-black/40"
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
            className="-mr-2 flex size-11 items-center justify-center rounded-md hover:bg-jp-hijau-muda"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <QrBatch batch={batch} />
      </div>
    </dialog>
  );
}
