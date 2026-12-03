import { WARNA as W } from './warna';

// Rumpun padi besar di hero (Figma 02 · Landing Page). Tanpa loop gerak
// (hero dilihat setiap kunjungan); hanya bergoyang saat mouse lewat, lewat
// var(--angin) yang diisi useAnginPadi. Dekoratif (aria-hidden); makna hero
// sudah ada di teks dan dua kartu di sebelahnya.
//
// Titik (0,0) = pangkal rumpun. viewBox digeser supaya pangkal di bawah tengah.

// Helai daun: [ujung x, ujung y, lebar badan, gelap?]. Ujung melengkung ke luar.
const DAUN = [
  [-205, -95, 13, 1], [-185, -175, 15, 0], [-140, -250, 16, 1], [-95, -300, 16, 0], [-40, -335, 15, 1],
  [10, -385, 14, 0], [55, -350, 15, 1], [105, -300, 16, 0], [150, -240, 16, 1], [190, -165, 15, 0],
  [210, -90, 13, 1], [-120, -150, 15, 0], [120, -160, 15, 0], [-60, -220, 15, 0], [62, -230, 15, 1],
];

// Tangkai melengkung tinggi; malai menggantung hampir tegak dari puncak.
const TANGKAI = [
  { ax: -175, ay: -255, arah: -1, malai: 135 },
  { ax: -95, ay: -365, arah: -1, malai: 120 },
  { ax: -25, ay: -350, arah: -1, malai: 105 },
  { ax: 60, ay: -375, arah: 1, malai: 115 },
  { ax: 160, ay: -295, arah: 1, malai: 135 },
];

function pathDaun([ux, uy, lebar]) {
  // Kubik: badan lebar di sepertiga bawah, lalu ujung condong ke luar.
  const a1x = ux * 0.05 - lebar * 1.6;
  const a1y = uy * 0.45;
  const a2x = ux * 0.55 - lebar * 0.6;
  const a2y = uy * 0.85;
  const b1x = ux * 0.62 + lebar * 0.6;
  const b1y = uy * 0.8;
  const b2x = ux * 0.18 + lebar * 1.6;
  const b2y = uy * 0.38;
  return `M ${-lebar * 0.6} 0 C ${a1x} ${a1y} ${a2x} ${a2y} ${ux} ${uy} C ${b1x} ${b1y} ${b2x} ${b2y} ${lebar * 0.6} 0 Z`;
}

function malai({ ax, ay, arah, malai: panjang }) {
  const kx = ax + arah * 34;
  const ky = ay - 14;
  const ex = ax + arah * 40;
  const ey = ay + panjang;
  const butir = [];
  const jumlah = Math.round(panjang / 16);
  for (let i = 1; i <= jumlah; i++) {
    const t = 0.12 + (i / jumlah) * 0.86;
    const x = (1 - t) ** 2 * ax + 2 * (1 - t) * t * kx + t * t * ex;
    const y = (1 - t) ** 2 * ay + 2 * (1 - t) * t * ky + t * t * ey;
    const dx = 2 * (1 - t) * (kx - ax) + 2 * t * (ex - kx);
    const dy = 2 * (1 - t) * (ky - ay) + 2 * t * (ey - ky);
    const p = Math.hypot(dx, dy) || 1;
    for (const sisi of [-1, 1]) {
      if (i === jumlah && sisi === 1) continue;
      const geser = sisi * 8;
      const sudut = (Math.atan2(dy, dx) * 180) / Math.PI - 90 + sisi * 32;
      butir.push({ x: x + (-dy / p) * geser, y: y + (dx / p) * geser + (sisi > 0 ? 6 : 0), sudut });
    }
  }
  return { butir, kurva: `M ${ax} ${ay} Q ${kx} ${ky} ${ex} ${ey}` };
}

// Setiap helai berputar dari pangkal rumpun, yaitu titik (0,0) koordinat
// SVG. Dengan transform-box: view-box, transform-origin diukur dari titik
// (0,0) itu, bukan dari pojok viewBox. Rumpun tetap di tempat; hanya daun dan
// tangkai yang condong. `lentur` = seberapa jauh helai itu ikut condong.
function goyang(lentur) {
  return {
    transformBox: 'view-box',
    transformOrigin: '0px 0px',
    transform: `rotate(calc(var(--angin, 0) * ${lentur.toFixed(2)} * 1deg))`,
  };
}

// Helai tinggi lebih lentur; helai rendah di pinggir lebih kaku.
const lenturDaun = ([ux, uy]) => 0.45 + (Math.hypot(ux, uy) / 390) * 0.75;
// Tangkai + malai lebih berat di ujung: berayun paling jauh.
const LENTUR_TANGKAI = 1.25;

export default function PadiHero({ className, refSvg }) {
  return (
    <svg ref={refSvg} viewBox="-235 -410 470 420" overflow="visible" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="jp-padi-hero-daun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={W.daunTerang} />
          <stop offset="1" stopColor={W.daunGelap} />
        </linearGradient>
        <linearGradient id="jp-padi-hero-daun-gelap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={W.daunGelap} />
          <stop offset="1" stopColor={W.hijauTua} />
        </linearGradient>
        <linearGradient id="jp-padi-hero-butir" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={W.amberMuda} />
          <stop offset="0.3" stopColor={W.amber} />
          <stop offset="1" stopColor={W.amber} />
        </linearGradient>
      </defs>

      {TANGKAI.map((t) => (
        <path
          key={`tangkai-${t.ax}`}
          style={goyang(LENTUR_TANGKAI)}
          d={`M ${t.ax * 0.04} 0 Q ${t.ax * 0.15} ${t.ay * 0.75} ${t.ax} ${t.ay}`}
          fill="none"
          stroke={W.daunTerang}
          strokeWidth="4"
          strokeLinecap="round"
        />
      ))}

      {DAUN.map((d) => (
        <path
          key={`daun-${d[0]}-${d[1]}`}
          style={goyang(lenturDaun(d))}
          d={pathDaun(d)}
          fill={d[3] ? 'url(#jp-padi-hero-daun-gelap)' : 'url(#jp-padi-hero-daun)'}
        />
      ))}

      {TANGKAI.map((t) => {
        const { butir, kurva } = malai(t);
        return (
          <g key={`malai-${t.ax}`} style={goyang(LENTUR_TANGKAI)}>
            <path d={kurva} fill="none" stroke={W.daunTerang} strokeWidth="3" strokeLinecap="round" />
            {butir.map((b) => (
              <path
                key={`${b.x.toFixed(2)},${b.y.toFixed(2)}`}
                // Butir bentuk tetes: runcing di pangkal, bulat di ujung.
                d="M 0 -11 C 5 -6 7.5 2 6 7 C 4.5 11.5 -4.5 11.5 -6 7 C -7.5 2 -5 -6 0 -11 Z"
                transform={`translate(${b.x} ${b.y}) rotate(${b.sudut})`}
                fill="url(#jp-padi-hero-butir)"
              />
            ))}
          </g>
        );
      })}

      <ellipse cx="0" cy="3" rx="18" ry="6" fill={W.hijauTua} />
    </svg>
  );
}
