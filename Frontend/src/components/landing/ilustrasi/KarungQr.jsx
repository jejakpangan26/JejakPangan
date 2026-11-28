import { motion } from 'motion/react';
import Bayangan from './Bayangan';
import { WARNA as W } from './warna';
import { DIAM } from './useGerak';

// Titik (0,0) = tengah bawah karung. Tinggi sekitar 46 unit.
// Pola QR hanya hiasan (tidak bisa dipindai), bukan kode sungguhan.
const TITIK_QR = [
  [7, 1], [9, 1], [7, 3], [1, 7], [3, 7], [5, 7], [9, 7], [7, 9], [9, 9], [5, 5], [3, 9], [9, 5],
];

function LabelQr() {
  return (
    <g transform="translate(-9 -30)">
      <rect width="18" height="18" rx="1.5" fill={W.krem} />
      {[[1, 1], [11, 1], [1, 11]].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="6" height="6" fill={W.hijauTua} />
          <rect x={x + 1.5} y={y + 1.5} width="3" height="3" fill={W.krem} />
        </g>
      ))}
      {TITIK_QR.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="1.6" height="1.6" fill={W.hijauTua} />
      ))}
    </g>
  );
}

export default function KarungQr({ x = 0, y = 0, skala = 1, berlabel = true }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <Bayangan lebar={40} tinggi={6} />
      <path d="M -18 0 Q -22 -24 -14 -38 L 14 -38 Q 22 -24 18 0 Q 0 3 -18 0 Z" fill="url(#jp-gradasi-karung)" />
      <path d="M -14 -38 Q -8 -46 -2 -44 L 2 -44 Q 8 -46 14 -38 Q 0 -35 -14 -38 Z" fill={W.amberMuda} />
      <path d="M -5 -42 L 5 -42" stroke={W.tanah} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M -16 -8 Q 0 -5 16 -8" stroke={W.hijauGaris} strokeWidth="1" fill="none" />
      <motion.g
        style={{ originX: 0.5, originY: 0.5 }}
        initial={false}
        animate={{ opacity: berlabel ? 1 : 0, scale: berlabel ? 1 : 0.6 }}
        transition={DIAM}
      >
        <LabelQr />
      </motion.g>
    </g>
  );
}
