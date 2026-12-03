import { motion } from 'motion/react';
import Bayangan from './Bayangan';
import { WARNA as W } from './warna';
import { useGerak, loop, DIAM } from './useGerak';

// Titik (0,0) = pangkal rumpun di tanah. Tinggi sekitar 70 unit pada skala 1.
// [ujung x, tinggi, condong pangkal]: helai daun panjang yang mengipas dari pangkal.
const DAUN = [
  [-34, 46, -8], [-26, 60, -5], [-14, 68, -2], [-2, 72, 0], [12, 70, 2], [24, 62, 4], [34, 50, 7], [-40, 34, -10], [40, 38, 10],
];

function pathDaun([ujungX, tinggi, condong]) {
  const h = -tinggi;
  return `M -4 0 C ${condong - 4} ${h * 0.45} ${ujungX * 0.8 - 3} ${h * 0.8} ${ujungX} ${h} C ${ujungX * 0.8 + 3} ${h * 0.74} ${condong + 5} ${h * 0.4} 4 0 Z`;
}

// Butir di sepanjang kurva kuadrat dari ujung tangkai yang merunduk.
function butirMalai(awalX, awalY, arah, matang) {
  const ujungX = awalX + arah * 16;
  const ujungY = awalY + (matang ? 18 : -4);
  const kontrolX = awalX + arah * 12;
  const kontrolY = awalY - (matang ? 4 : 10);
  const hasil = [];
  for (let i = 1; i <= 7; i++) {
    const t = i / 7.5;
    const x = (1 - t) ** 2 * awalX + 2 * (1 - t) * t * kontrolX + t * t * ujungX;
    const y = (1 - t) ** 2 * awalY + 2 * (1 - t) * t * kontrolY + t * t * ujungY;
    const dx = 2 * (1 - t) * (kontrolX - awalX) + 2 * t * (ujungX - kontrolX);
    const dy = 2 * (1 - t) * (kontrolY - awalY) + 2 * t * (ujungY - kontrolY);
    const panjang = Math.hypot(dx, dy) || 1;
    const sudut = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    const sisi = i % 2 === 0 ? 2.2 : -2.2;
    hasil.push({ x: x + (-dy / panjang) * sisi, y: y + (dx / panjang) * sisi, sudut });
  }
  return { hasil, kurva: `M ${awalX} ${awalY} Q ${kontrolX} ${kontrolY} ${ujungX} ${ujungY}` };
}

const TANGKAI = [
  { x: -8, tinggi: 60, arah: -1 },
  { x: 2, tinggi: 68, arah: 1 },
  { x: 12, tinggi: 58, arah: 1 },
];

export default function RumpunPadi({ x = 0, y = 0, skala = 1, bergerak = false, matang = false, fase = 0 }) {
  const aktif = useGerak(bergerak);
  const isiButir = matang ? 'url(#jp-gradasi-padi-kuning)' : 'url(#jp-gradasi-padi-muda)';

  return (
    <g transform={`translate(${x} ${y}) scale(${skala})`}>
      <Bayangan lebar={44} tinggi={7} />
      <motion.g
        style={{ originX: 0.5, originY: 1 }}
        animate={{ rotate: aktif ? [-3, 3, -3] : 0 }}
        transition={aktif ? loop(3.5, fase) : DIAM}
      >
        {DAUN.map((d, i) => (
          <path key={d.join(',')} d={pathDaun(d)} fill="url(#jp-gradasi-padi-hijau)" opacity={i % 2 ? 0.92 : 1} />
        ))}
        {TANGKAI.map((t) => {
          const { hasil, kurva } = butirMalai(t.x + t.arah * 3, -t.tinggi, t.arah, matang);
          return (
            <g key={`${t.x},${t.tinggi}`}>
              <path d={`M ${t.x} 0 Q ${t.x} ${-t.tinggi * 0.6} ${t.x + t.arah * 3} ${-t.tinggi}`} stroke={W.hijauSekunder} strokeWidth="1.6" fill="none" />
              <path d={kurva} stroke={matang ? W.tanah : W.hijauSekunder} strokeWidth="1.1" fill="none" />
              {hasil.map((b) => (
                <ellipse key={`${b.x.toFixed(2)},${b.y.toFixed(2)}`} cx={b.x} cy={b.y} rx="2.1" ry="3.8" transform={`rotate(${b.sudut} ${b.x} ${b.y})`} fill={isiButir} />
              ))}
            </g>
          );
        })}
      </motion.g>
    </g>
  );
}
