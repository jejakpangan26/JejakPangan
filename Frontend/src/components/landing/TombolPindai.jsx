import { Link } from 'react-router-dom';
import { QrCode } from 'lucide-react';

// Tombol scan/verifikasi dari Figma landing -> pemindai QR (/pindai).
// Sampai 30 Nov 2026 tombol ini berlabel "Segera hadir" (keputusan Hans,
// 28 Nov). Diaktifkan 1 Des 2026 setelah alur QR -> blockchain berjalan di Amoy.
export default function TombolPindai({ children, className = '' }) {
  return (
    <Link
      to="/pindai"
      className={`inline-flex h-12 items-center gap-2.5 rounded-full bg-jp-hijau-tua pl-6 pr-5 text-[15px] font-medium text-jp-krem transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber ${className}`}
    >
      {children}
      <QrCode aria-hidden="true" className="size-[18px]" />
    </Link>
  );
}
