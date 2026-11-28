import Centang from './Centang';
import { WARNA as W } from './warna';

// Titik (0,0) = pergelangan tangan di bawah. Tinggi sekitar 80 unit.
// Layar hanya ikon dan garis: tidak ada angka atau nama yang seolah data asli.
export default function PonselPindai({ x = 0, y = 0, skala = 1, centang = false }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <rect x="-18" y="-80" width="36" height="64" rx="6" fill={W.hijauTua} />
      <rect x="-15" y="-75" width="30" height="54" rx="3" fill="url(#jp-gradasi-layar)" />
      <path d="M -8 -64 L 0 -54 L 8 -44 L 0 -34" stroke={W.hijauGaris} strokeWidth="1.6" fill="none" strokeDasharray="2 2" />
      {[[-8, -64], [0, -54], [8, -44], [0, -34]].map(([cx, cy]) => (
        <circle key={`${cx}${cy}`} cx={cx} cy={cy} r="2.4" fill={W.hijauSekunder} />
      ))}
      <rect x="-9" y="-28" width="18" height="3" rx="1.5" fill={W.hijauGaris} />
      <path
        d="M -14 0 Q -22 -14 -18 -30 Q -16 -36 -12 -34 L -12 -22 Q 0 -26 14 -22 Q 20 -28 22 -22 Q 22 -10 16 0 Z"
        fill="url(#jp-gradasi-kulit)"
      />
      <path d="M 14 -22 Q 20 -40 16 -46 Q 12 -48 11 -42 L 10 -26" fill="url(#jp-gradasi-kulit)" />
      <Centang x={0} y={-50} tampil={centang} ukuran={8} />
    </g>
  );
}
