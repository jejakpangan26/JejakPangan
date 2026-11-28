import { motion } from 'motion/react';
import Bayangan from './Bayangan';
import { WARNA as W } from './warna';
import { useGerak, loop, DIAM } from './useGerak';

// Titik (0,0) = di antara kedua kaki. Tinggi berdiri 100 unit pada skala 1.
// Tanpa detail wajah: bayangan caping menutupi wajah, hanya dagu terlihat.

function Caping() {
  return (
    <g>
      <path d="M -24 -86 Q 0 -103 24 -86 Q 0 -80 -24 -86 Z" fill="url(#jp-gradasi-caping)" />
      <path d="M -24 -86 Q 0 -80 24 -86 Q 0 -83 -24 -86 Z" fill={W.tanah} opacity="0.45" />
      <path d="M -6 -97 L 0 -101 L 6 -97" stroke={W.amberMuda} strokeWidth="1" fill="none" opacity="0.8" />
    </g>
  );
}

function Kepala() {
  return (
    <g>
      <path d="M -3 -78 L 3 -78 L 3 -72 L -3 -72 Z" fill="url(#jp-gradasi-kulit)" />
      <ellipse cx="0" cy="-83" rx="7.5" ry="8" fill="url(#jp-gradasi-kulit)" />
      <ellipse cx="0" cy="-86" rx="8" ry="4" fill={W.tanah} opacity="0.5" />
    </g>
  );
}

function Badan({ lenganDepan }) {
  return (
    <g>
      <path d="M -12 -74 Q -15 -58 -13 -44 L 13 -44 Q 15 -58 12 -74 Q 0 -78 -12 -74 Z" fill="url(#jp-gradasi-baju)" />
      <path d="M -13 -46 L 13 -46 L 12 -42 L -12 -42 Z" fill={W.tanah} />
      <path d="M -12 -72 Q -20 -62 -19 -50" stroke="url(#jp-gradasi-baju)" strokeWidth="7" strokeLinecap="round" fill="none" />
      {lenganDepan}
    </g>
  );
}

function Kaki() {
  return (
    <g>
      <path d="M -12 -44 L -2 -44 L -4 -2 L -11 -2 Z" fill="url(#jp-gradasi-celana)" />
      <path d="M 2 -44 L 12 -44 L 11 -2 L 4 -2 Z" fill="url(#jp-gradasi-celana)" />
      <ellipse cx="-8" cy="-1.5" rx="5" ry="2.2" fill="url(#jp-gradasi-kulit)" />
      <ellipse cx="8" cy="-1.5" rx="5" ry="2.2" fill="url(#jp-gradasi-kulit)" />
    </g>
  );
}

function Arit() {
  return (
    <g>
      {/* Garis lurus vertikal punya bbox lebar 0: gradasi objectBoundingBox tidak dirender, jadi warna polos. */}
      <path d="M 0 0 L 0 -9" stroke={W.tanah} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M 0 -9 Q 10 -14 12 -4 Q 8 -10 0 -7 Z" fill={W.hijauGaris} />
    </g>
  );
}

export default function Petani({ x = 0, y = 0, skala = 1, bergerak = false, pose = 'panen' }) {
  const aktif = useGerak(bergerak);
  const panen = pose === 'panen';

  const lenganBerdiri = (
    <path d="M 12 -72 Q 22 -80 16 -90" stroke="url(#jp-gradasi-kulit)" strokeWidth="5.5" strokeLinecap="round" fill="none" />
  );
  const lenganPanen = (
    <g>
      <path d="M 12 -72 Q 20 -58 18 -44" stroke="url(#jp-gradasi-kulit)" strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <g transform="translate(18 -42) rotate(-20)">
        <Arit />
      </g>
    </g>
  );

  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <Bayangan lebar={42} tinggi={7} />
      <Kaki />
      <motion.g
        style={{ originX: 0.5, originY: 1 }}
        initial={false}
        animate={
          panen
            ? { rotate: aktif ? [22, 28, 22] : 24, y: 0 }
            : { rotate: 0, y: aktif ? [0, -2, 0] : 0 }
        }
        transition={aktif ? loop(4) : DIAM}
      >
        <Badan lenganDepan={panen ? lenganPanen : lenganBerdiri} />
        <Kepala />
        <Caping />
      </motion.g>
    </g>
  );
}
