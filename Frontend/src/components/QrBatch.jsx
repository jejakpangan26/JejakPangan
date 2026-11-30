import { Download, ExternalLink } from 'lucide-react';

// QR label satu batch: pratinjau, unduh PNG (300 dpi, untuk cetak) dan SVG,
// serta tautan halaman verifikasinya. `batch.qr` hanya ada untuk batch yang
// sudah tercatat di blockchain (Backend bentukBatch).
const TOMBOL =
  'inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-jp-hijau-tua px-3 text-sm font-medium text-jp-hijau-tua transition-colors hover:bg-jp-hijau-muda';

export default function QrBatch({ batch }) {
  if (!batch?.qr) return null;
  const { pngUrl, svgUrl, verifyUrl } = batch.qr;

  return (
    <div className="flex flex-col items-center gap-3">
      <img
        src={svgUrl}
        alt={`QR batch #${batch.tokenId}`}
        className="size-44 rounded-lg border border-jp-hijau-garis bg-white p-2"
      />
      <a href={verifyUrl} target="_blank" rel="noreferrer" className="max-w-full break-all text-center text-xs text-jp-hijau-tua underline">
        {verifyUrl}
      </a>
      <div className="flex flex-wrap justify-center gap-2">
        {/* pngUrl dan svgUrl sudah membawa ?format=..., jadi opsi lain disambung dengan & */}
        <a href={`${pngUrl}&download=true&sizeCm=5`} className={TOMBOL}>
          <Download aria-hidden="true" className="size-4" /> PNG 5 cm
        </a>
        <a href={`${svgUrl}&download=true`} className={TOMBOL}>
          <Download aria-hidden="true" className="size-4" /> SVG
        </a>
        <a href={verifyUrl} target="_blank" rel="noreferrer" className={TOMBOL}>
          <ExternalLink aria-hidden="true" className="size-4" /> Buka verifikasi
        </a>
      </div>
    </div>
  );
}
