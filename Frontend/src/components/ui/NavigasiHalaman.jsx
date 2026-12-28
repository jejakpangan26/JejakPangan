import { ChevronLeft, ChevronRight } from 'lucide-react';
import Tombol from './Tombol';

// Tombol halaman di bawah daftar. meta dari Backend (lib/pagination.js);
// tidak tampil bila hanya ada satu halaman.
export default function NavigasiHalaman({ meta, onPindah }) {
  if (!meta || !(meta.hasNext || meta.hasPrev)) return null;
  return (
    <nav aria-label="Halaman daftar" className="flex items-center justify-between gap-2 pt-2">
      <Tombol varian="kedua" ukuran="kecil" disabled={!meta.hasPrev} onClick={() => onPindah(meta.page - 1)}>
        <ChevronLeft aria-hidden="true" className="size-4" /> Sebelumnya
      </Tombol>
      <span className="text-center text-sm text-jp-abu-teks">
        Halaman {meta.page} dari {meta.totalPages}
      </span>
      <Tombol varian="kedua" ukuran="kecil" disabled={!meta.hasNext} onClick={() => onPindah(meta.page + 1)}>
        Berikutnya <ChevronRight aria-hidden="true" className="size-4" />
      </Tombol>
    </nav>
  );
}
