import { motion } from 'motion/react';
import Bayangan from './Bayangan';
import Centang from './Centang';
import { WARNA as W } from './warna';
import { useGerak, loop, putar, DIAM } from './useGerak';

// Titik (0,0) = tanah di tengah truk. Menghadap kanan (arah perjalanan).
// Lebar sekitar 140, tinggi sekitar 70 unit.

function Ban({ x }) {
  return (
    <g transform={`translate(${x} -11)`}>
      <circle r="11" fill={W.hijauTua} />
      <circle r="5" fill={W.hijauGaris} />
      <rect x="-1" y="-5" width="2" height="10" fill={W.hijauTua} />
    </g>
  );
}

export default function TrukDistributor({ x = 0, y = 0, skala = 1, bergerak = false, centang = false }) {
  const aktif = useGerak(bergerak);

  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <Bayangan lebar={150} tinggi={9} />
      <motion.g animate={{ y: aktif ? [0, -1.5, 0] : 0 }} transition={aktif ? loop(0.7) : DIAM}>
        <rect x="-70" y="-62" width="88" height="46" rx="4" fill="url(#jp-gradasi-dinding)" />
        <rect x="-70" y="-62" width="88" height="6" rx="3" fill={W.hijauGaris} />
        <path d="M -62 -56 Q -52 -72 -40 -56 Z" fill="url(#jp-gradasi-karung)" />
        <path d="M -44 -56 Q -32 -74 -20 -56 Z" fill="url(#jp-gradasi-karung)" />
        <path d="M -24 -56 Q -12 -70 0 -56 Z" fill="url(#jp-gradasi-karung)" />
        <path d="M 20 -16 L 20 -50 L 46 -50 Q 58 -46 66 -30 L 68 -16 Z" fill="url(#jp-gradasi-kendaraan)" />
        <path d="M 26 -46 L 44 -46 Q 52 -42 58 -32 L 26 -32 Z" fill={W.amberMuda} opacity="0.9" />
        <rect x="-72" y="-18" width="142" height="7" rx="2" fill={W.hijauTua} />
        <circle cx="66" cy="-22" r="2.2" fill={W.amber} />
      </motion.g>
      {[-44, 46].map((bx) => (
        <motion.g key={bx} style={{ originX: 0.5, originY: 0.5 }} animate={{ rotate: aktif ? 360 : 0 }} transition={aktif ? putar(1.2) : DIAM}>
          <Ban x={bx} />
        </motion.g>
      ))}
      <Centang x={-26} y={-82} tampil={centang} />
    </g>
  );
}
