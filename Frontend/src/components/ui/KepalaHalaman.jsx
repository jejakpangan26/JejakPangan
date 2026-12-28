import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

// Judul halaman layar internal, dipakai PabrikLayout dan halaman admin.
//
// Props:
// - judul: isi h1. Wajib.
// - subjudul: kalimat pendek di bawah judul.
// - aksi: tombol di kanan judul.
// - kembali: { ke, label, state } tautan kembali di atas judul.
// - tambahan: elemen di samping judul (mis. status batch).
export default function KepalaHalaman({ judul, subjudul, aksi, kembali, tambahan }) {
  return (
    <header className="mb-6">
      {kembali && (
        <Link
          to={kembali.ke}
          state={kembali.state}
          className="mb-2 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-jp-abu-teks hover:text-jp-hijau-tua hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="size-4" /> {kembali.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="font-heading text-[26px] font-bold leading-tight tracking-[-0.02em] text-jp-tinta sm:text-[32px]">
              {judul}
            </h1>
            {tambahan}
          </div>
          {subjudul && <p className="mt-1 text-[15px] text-jp-abu-teks">{subjudul}</p>}
        </div>
        {aksi && <div className="flex shrink-0 gap-2">{aksi}</div>}
      </div>
    </header>
  );
}
