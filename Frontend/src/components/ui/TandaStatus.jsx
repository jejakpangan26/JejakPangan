// Status sebagai titik + teks, tanpa kotak. Bentuk titik ikut membedakan
// (penuh atau cincin), jadi status tidak pernah dibedakan warna saja.
const TITIK = {
  hijau: 'bg-jp-hijau-tua',
  kuning: 'bg-jp-amber',
  merah: 'bg-jp-merah-tanah',
  biru: 'bg-jp-biru',
  proses: 'border-2 border-jp-amber-teks',
  abu: 'border-2 border-jp-hijau-nonaktif',
};

const TEKS = { merah: 'text-jp-merah-tanah', abu: 'text-jp-abu-teks' };

export default function TandaStatus({ nada = 'abu', label }) {
  return (
    <span className={`inline-flex items-baseline gap-2 text-sm font-medium ${TEKS[nada] ?? 'text-jp-tinta'}`}>
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${TITIK[nada] ?? TITIK.abu}`} />
      <span>{label}</span>
    </span>
  );
}
