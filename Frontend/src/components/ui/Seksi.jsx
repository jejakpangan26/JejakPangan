// Bagian halaman layar internal: garis tegas di atas, judul, lalu isi langsung
// di atas latar halaman. Pengganti kartu putih berbayang (28 Desember 2026):
// pemisah antarbagian cukup garis dan jarak, bukan kotak.
export default function Seksi({ as: Tag = 'section', className = '', children, ...sisa }) {
  return (
    <Tag className={`min-w-0 border-t border-jp-hijau-tua pt-4 ${className}`} {...sisa}>
      {children}
    </Tag>
  );
}

// Judul di dalam Seksi. `aksi` opsional di sisi kanan.
export function JudulSeksi({ id, children, aksi, keterangan }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <div className="min-w-0">
        <h2 id={id} className="font-heading text-lg font-bold text-jp-tinta">
          {children}
        </h2>
        {keterangan && <p className="mt-0.5 text-sm text-jp-abu-teks">{keterangan}</p>}
      </div>
      {aksi}
    </div>
  );
}
