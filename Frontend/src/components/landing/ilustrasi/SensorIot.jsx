import { motion } from 'motion/react';
import { WARNA as W } from './warna';
import { useGerak, loop, DIAM } from './useGerak';

// Titik (0,0) = tengah bawah dudukan sensor. Tinggi sekitar 26 unit.
// Gelombang sinyal = "diukur, bukan ditebak".

const GELOMBANG = [10, 17];

export default function SensorIot({ x = 0, y = 0, skala = 1, memancar = false }) {
  const aktif = useGerak(memancar);

  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <rect x="-3" y="-6" width="6" height="6" fill={W.tanah} />
      <rect x="-10" y="-20" width="20" height="14" rx="3" fill="url(#jp-gradasi-kendaraan)" />
      <rect x="-7" y="-17" width="9" height="5" rx="1" fill={W.hijauMuda} opacity="0.8" />
      <circle cx="6" cy="-14" r="2" fill={memancar ? W.amber : W.amberMuda} />
      <line x1="7" y1="-20" x2="11" y2="-27" stroke={W.hijauTua} strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="11" cy="-27" r="1.6" fill={W.amber} />
      {memancar &&
        GELOMBANG.map((r, i) => (
          <motion.path
            key={r}
            d={`M ${11 + r * 0.5} ${-27 - r * 0.85} A ${r} ${r} 0 0 1 ${11 + r} ${-27}`}
            stroke={W.amber}
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
            initial={false}
            animate={{ opacity: aktif ? [0, 1, 0] : 0.9 }}
            transition={aktif ? loop(1.6, i * 0.4, 'easeOut') : DIAM}
          />
        ))}
    </g>
  );
}
