// Kartu putih di atas latar Krem, seperti kartu contoh batch di hero landing.
export default function Kartu({ as: Tag = 'div', className = '', padding = 'p-5', children, ...sisa }) {
  return (
    <Tag
      className={`rounded-2xl border border-jp-hijau-garis/70 bg-jp-putih shadow-jp-kartu ${padding} ${className}`}
      {...sisa}
    >
      {children}
    </Tag>
  );
}

// Judul di dalam kartu. `aksi` opsional di sisi kanan.
export function JudulSeksi({ id, children, aksi, keterangan }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="font-heading text-base font-bold text-jp-tinta">
          {children}
        </h2>
        {keterangan && <p className="mt-0.5 text-sm text-jp-abu-teks">{keterangan}</p>}
      </div>
      {aksi}
    </div>
  );
}
