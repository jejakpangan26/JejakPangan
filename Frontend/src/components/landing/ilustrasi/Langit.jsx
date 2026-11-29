import { motion } from 'motion/react';
import { WARNA as W } from './warna';
import { useGerak, loop, DIAM } from './useGerak';

// Titik (x,y) = pojok kiri atas. Langit pagi krem → amber muda, bukan biru.
function Awan({ x, y, s }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="0" rx="26" ry="10" fill={W.krem} />
      <ellipse cx="-14" cy="-6" rx="14" ry="10" fill={W.krem} />
      <ellipse cx="10" cy="-9" rx="16" ry="12" fill={W.krem} />
      <ellipse cx="2" cy="6" rx="24" ry="4" fill={W.hijauMuda} opacity="0.6" />
    </g>
  );
}

// `latar={false}`: hanya matahari dan awan, tanpa gradasi langit (dipakai
// sebagai lapis parallax di atas latar langit yang diam).
export default function Langit({ x = 0, y = 0, lebar = 400, tinggi = 200, bergerak = false, matahari = [0.2, 0.3], latar = true }) {
  const aktif = useGerak(bergerak);
  const [mx, my] = matahari;

  return (
    <g transform={`translate(${x} ${y})`}>
      {latar && <rect width={lebar} height={tinggi} fill="url(#jp-gradasi-langit)" />}
      <circle cx={lebar * mx} cy={tinggi * my} r={Math.min(lebar, tinggi) * 0.32} fill="url(#jp-gradasi-matahari)" opacity="0.65" />
      <circle cx={lebar * mx} cy={tinggi * my} r={Math.min(lebar, tinggi) * 0.08} fill={W.amber} />
      <motion.g animate={{ x: aktif ? [0, 14, 0] : 0 }} transition={aktif ? loop(8) : DIAM}>
        <Awan x={lebar * 0.55} y={tinggi * 0.25} s={lebar / 400} />
      </motion.g>
      <motion.g animate={{ x: aktif ? [0, -10, 0] : 0 }} transition={aktif ? loop(7, 1.5) : DIAM}>
        <Awan x={lebar * 0.82} y={tinggi * 0.45} s={(lebar / 400) * 0.7} />
      </motion.g>
    </g>
  );
}
