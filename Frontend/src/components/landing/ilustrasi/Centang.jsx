import { motion } from 'motion/react';
import { WARNA as W } from './warna';
import { DIAM } from './useGerak';

// Lencana selesai: lingkaran amber + centang yang tergambar.
export default function Centang({ x = 0, y = 0, tampil = false, ukuran = 9 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
    <motion.g initial={false} animate={{ opacity: tampil ? 1 : 0 }} transition={DIAM}>
      <circle r={ukuran} fill={W.amber} />
      <motion.path
        d={`M ${-ukuran * 0.45} 0 L ${-ukuran * 0.1} ${ukuran * 0.35} L ${ukuran * 0.5} ${-ukuran * 0.35}`}
        stroke={W.hijauTua}
        strokeWidth={ukuran * 0.22}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        initial={false}
        animate={{ pathLength: tampil ? 1 : 0 }}
        transition={{ duration: 0.45, ease: 'easeOut', delay: tampil ? 0.1 : 0 }}
      />
    </motion.g>
    </g>
  );
}
