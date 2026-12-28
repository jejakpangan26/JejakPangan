import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

// Satu angka penting dengan label dan keterangan (Ringkasan admin, Antrean
// pabrik). `meter` 0-100 menggambar bilah kecil. `ke` membuat seluruh kotak
// bisa diklik.
export default function KotakAngka({ ikon: Ikon, label, nilai, keterangan, meter, buruk = false, ke, labelTautan }) {
  return (
    <div
      className={`relative flex min-w-0 flex-col rounded-md border border-jp-hijau-garis bg-jp-putih p-4 ${
        ke ? 'transition-colors hover:border-jp-hijau-tua focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-jp-amber' : ''
      }`}
    >
      <p className="flex items-center gap-2 text-sm text-jp-abu-teks">
        <Ikon aria-hidden="true" className="size-4 shrink-0 text-jp-hijau-sekunder" />
        <span className="min-w-0 flex-1">{label}</span>
        {ke && <ChevronRight aria-hidden="true" className="size-4 shrink-0" />}
      </p>
      <p className={`mt-1 font-heading text-2xl font-bold tabular-nums ${buruk ? 'text-jp-merah-tanah' : 'text-jp-tinta'}`}>{nilai}</p>
      {typeof meter === 'number' && (
        <div aria-hidden="true" className="mt-2 h-1 bg-jp-hijau-muda">
          <div className="h-full bg-jp-hijau-tua" style={{ width: `${meter}%` }} />
        </div>
      )}
      {keterangan && <p className="mt-1 text-xs text-jp-abu-teks">{keterangan}</p>}
      {ke && (
        <Link to={ke} className="absolute inset-0 focus-visible:outline-none">
          <span className="sr-only">{labelTautan ?? label}</span>
        </Link>
      )}
    </div>
  );
}
