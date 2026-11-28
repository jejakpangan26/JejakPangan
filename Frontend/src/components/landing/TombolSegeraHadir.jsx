import { QrCode } from 'lucide-react';

// Tombol scan/verifikasi dari Figma landing. Belum ada halaman pemindai,
// jadi ditandai "Segera hadir" (keputusan Hans, 2026-11-28). aria-disabled,
// bukan disabled, supaya tetap bisa difokus dan dibaca pembaca layar.
export default function TombolSegeraHadir({ children, className = '' }) {
  return (
    <button
      type="button"
      aria-disabled="true"
      onClick={(e) => e.preventDefault()}
      className={`inline-flex h-12 cursor-not-allowed items-center gap-2.5 rounded-full bg-jp-hijau-tua pl-6 pr-3 text-[15px] font-medium text-jp-krem focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber ${className}`}
    >
      {children}
      <QrCode aria-hidden="true" className="size-[18px]" />
      <span className="rounded-full bg-jp-amber px-2.5 py-1 text-xs font-bold leading-none text-jp-hijau-tua">
        Segera hadir
      </span>
    </button>
  );
}
