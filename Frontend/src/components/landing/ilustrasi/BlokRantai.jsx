import { motion } from 'motion/react';
import Bayangan from './Bayangan';
import { WARNA as W } from './warna';
import { useGerak, loop, DIAM } from './useGerak';

// Titik (0,0) = tengah bawah deretan. Tiap blok 28×28, jarak antar pusat 40.
// Blok = segel hangat yang mengunci catatan, saling terkait seperti mata rantai.
const SISI = 28;
const JARAK = 40;

function Blok({ menyala }) {
  return (
    <g>
      <rect x={-SISI / 2} y={-SISI} width={SISI} height={SISI} rx="5" fill="url(#jp-gradasi-blok)" />
      <rect x={-SISI / 2 + 3} y={-SISI + 3} width={SISI - 6} height={SISI - 6} rx="3" fill="none" stroke={W.amberMuda} strokeWidth="1.2" opacity="0.85" />
      <ellipse cx="0" cy={-SISI / 2} rx="3.4" ry="6" fill={menyala ? W.hijauTua : W.tanah} transform={`rotate(20 0 ${-SISI / 2})`} />
    </g>
  );
}

function MataRantai({ x }) {
  return (
    <g transform={`translate(${x} ${-SISI / 2})`} fill="none" stroke={W.tanah} strokeWidth="2">
      <rect x="-7" y="-3.5" width="9" height="7" rx="3.5" />
      <rect x="-2" y="-3.5" width="9" height="7" rx="3.5" stroke={W.amber} />
    </g>
  );
}

export default function BlokRantai({ x = 0, y = 0, skala = 1, bergerak = false, jumlah = 3, menyala = -1 }) {
  const aktif = useGerak(bergerak);
  const awal = (-(jumlah - 1) * JARAK) / 2;
  const posisi = Array.from({ length: jumlah }, (_, i) => awal + i * JARAK);

  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <Bayangan lebar={(jumlah - 1) * JARAK + SISI + 10} tinggi={6} />
      {posisi.slice(1).map((px) => (
        <MataRantai key={px} x={px - JARAK / 2} />
      ))}
      {posisi.map((px, i) => (
        <g key={px} transform={`translate(${px} 0)`}>
          {i === menyala && (
            <circle cx="0" cy={-SISI / 2} r={SISI} fill="url(#jp-gradasi-matahari)" opacity="0.7" />
          )}
          <motion.g
            style={{ originX: 0.5, originY: 0.5 }}
            animate={{ scale: i === menyala ? 1.1 : aktif ? [1, 1.04, 1] : 1 }}
            transition={aktif && i !== menyala ? loop(4, i * 0.5) : DIAM}
          >
            <Blok menyala={i === menyala} />
          </motion.g>
        </g>
      ))}
    </g>
  );
}
