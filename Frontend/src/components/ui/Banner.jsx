import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';

// Pesan sebaris di atas atau di dalam konten. Warna per nada mengikuti
// user-flow.md R13: info = Hijau muda, peringatan = Amber muda, galat = Merah.
const NADA = {
  info: { kelas: 'bg-jp-hijau-muda border-jp-hijau-garis text-jp-hijau-tua', Ikon: Info, peran: 'status' },
  sukses: { kelas: 'bg-jp-hijau-muda border-jp-hijau-garis text-jp-hijau-tua', Ikon: CheckCircle2, peran: 'status' },
  peringatan: { kelas: 'bg-jp-amber-muda border-jp-amber/60 text-jp-hijau-tua', Ikon: AlertTriangle, peran: 'status' },
  galat: { kelas: 'bg-jp-merah-muda border-jp-merah-tanah/40 text-jp-merah-tanah', Ikon: XCircle, peran: 'alert' },
};

export default function Banner({ nada = 'info', judul, children, aksi, className = '', ringkas = false }) {
  const { kelas, Ikon, peran } = NADA[nada] ?? NADA.info;
  return (
    <div
      role={peran}
      className={`flex items-start gap-3 rounded-xl border ${ringkas ? 'px-3 py-2.5 text-xs' : 'px-4 py-3 text-sm'} ${kelas} ${className}`}
    >
      <Ikon aria-hidden="true" className={`${ringkas ? 'size-4' : 'size-[18px]'} mt-px shrink-0`} />
      <div className="min-w-0 flex-1">
        {judul && <p className="font-semibold">{judul}</p>}
        {children && <div className={judul ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {aksi && <div className="shrink-0">{aksi}</div>}
    </div>
  );
}
