import { motion } from 'motion/react';
import Bayangan from './Bayangan';
import { WARNA as W } from './warna';
import { useGerak, putar, DIAM } from './useGerak';

// Titik (0,0) = tengah bawah bangunan. Tinggi sekitar 140 unit (dengan atap).
// Roda di sisi kanan berputar; dinding diberi tekstur dan tidak pernah dianimasikan.

const JARI = Array.from({ length: 8 }, (_, i) => (i * 360) / 8);

function Roda() {
  return (
    <g>
      <circle r="32" fill="none" stroke="url(#jp-gradasi-kayu)" strokeWidth="5" />
      <circle r="24" fill="none" stroke={W.tanah} strokeWidth="1.5" opacity="0.6" />
      {JARI.map((sudut) => (
        <g key={sudut} transform={`rotate(${sudut})`}>
          <line x1="0" y1="0" x2="0" y2="-30" stroke={W.tanah} strokeWidth="2.4" />
          <rect x="-6" y="-38" width="12" height="7" rx="1.5" fill="url(#jp-gradasi-kayu)" />
        </g>
      ))}
      <circle r="5" fill={W.hijauTua} />
      <circle r="2" fill={W.amberMuda} />
    </g>
  );
}

export default function Penggilingan({ x = 0, y = 0, skala = 1, bergerak = false }) {
  const aktif = useGerak(bergerak);

  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <Bayangan lebar={190} tinggi={12} x={10} />
      <g filter="url(#jp-noise)">
        <rect x="-60" y="-74" width="120" height="74" fill="url(#jp-gradasi-dinding)" />
        <rect x="-60" y="-14" width="120" height="14" fill="url(#jp-gradasi-kayu)" opacity="0.85" />
      </g>
      <path d="M -72 -72 L 0 -126 L 72 -72 Z" fill="url(#jp-gradasi-atap)" />
      <path d="M -72 -72 L 72 -72 L 66 -66 L -66 -66 Z" fill={W.tanah} opacity="0.55" />
      <rect x="22" y="-142" width="12" height="34" fill="url(#jp-gradasi-dinding)" />
      <rect x="20" y="-146" width="16" height="5" fill={W.tanah} />
      <rect x="-16" y="-50" width="30" height="50" rx="2" fill={W.tanah} />
      <rect x="-13" y="-47" width="24" height="47" fill={W.hijauTua} opacity="0.85" />
      <rect x="-48" y="-56" width="22" height="18" rx="2" fill={W.amberMuda} />
      <path d="M -48 -47 L -26 -47 M -37 -56 L -37 -38" stroke={W.tanah} strokeWidth="1.5" />
      <rect x="28" y="-56" width="20" height="18" rx="2" fill={W.amberMuda} opacity="0.9" />
      <rect x="64" y="-46" width="16" height="10" fill={W.tanah} />
      <g transform="translate(92 -40)">
        <motion.g
          style={{ originX: 0.5, originY: 0.5 }}
          animate={{ rotate: aktif ? 360 : 0 }}
          transition={aktif ? putar(6) : DIAM}
        >
          <Roda />
        </motion.g>
      </g>
    </g>
  );
}
