import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { WARNA as W } from './ilustrasi/warna';

// Latar parallax halaman utama: tiga lapis di belakang isi, bergerak lebih
// lambat dari gulir (makin jauh makin lambat):
//   cahaya  -> semburat hangat amber dan hijau (paling jauh)
//   kontur  -> garis-garis sawah terasering
//   butir   -> butir beras dan daun padi yang melayang (paling dekat)
// Tiap lapis berupa ubin yang berulang; geserannya dibungkus modulo tinggi
// ubin, jadi lapisnya cukup setinggi layar + satu ubin, tidak sepanjang
// halaman. Hanya transform (GPU), tanpa listener scroll sendiri.
// "Kurangi gerak": lapis tetap tampil, tetapi diam.

const UBIN = { cahaya: 1200, kontur: 960, butir: 900 };
const LAJU = { cahaya: 0.08, kontur: 0.2, butir: 0.38 };

const dataSvg = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

function svgKontur() {
  const garis = [];
  for (let pita = 0; pita < 4; pita++) {
    const dasar = 130 + pita * 220;
    const tinggi = 26 + pita * 5;
    for (let k = 0; k < 3; k++) {
      const y = dasar + k * 17;
      garis.push(`M -20 ${y} C 320 ${y - tinggi} 520 ${y + tinggi} 820 ${y} S 1310 ${y - tinggi} 1620 ${y}`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 ${UBIN.kontur}" preserveAspectRatio="none"><path d="${garis.join(' ')}" fill="none" stroke="${W.hijauSekunder}" stroke-opacity="0.11" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}

// Posisi tidak pernah mendekati tepi ubin, supaya sambungan antarubin tak terlihat.
const BUTIR = [
  [70, 90, 28],
  [230, 210, -35],
  [520, 120, 62],
  [410, 380, 12],
  [120, 520, -58],
  [580, 560, 40],
  [300, 690, -15],
  [470, 820, 75],
  [90, 800, 20],
];
const DAUN = [
  [560, 300, -30],
  [200, 420, 45],
  [380, 600, 160],
];

function svgButir() {
  const butir = BUTIR.map(
    ([x, y, r]) =>
      `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse rx="7.5" ry="3.4" fill="${W.amber}" fill-opacity="0.42"/><ellipse rx="3" ry="1.2" cx="-1.5" cy="-0.8" fill="${W.amberMuda}" fill-opacity="0.8"/></g>`
  ).join('');
  const daun = DAUN.map(
    ([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M 0 0 C 10 -8 26 -8 38 0 C 26 6 10 6 0 0 Z" fill="${W.daunTerang}" fill-opacity="0.2"/>`
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${UBIN.butir}" viewBox="0 0 640 ${UBIN.butir}">${daun}${butir}</svg>`;
}

const GAYA = {
  cahaya: {
    backgroundImage:
      'radial-gradient(ellipse 38% 26% at 10% 22%, rgb(248 173 45 / 0.16), rgb(248 173 45 / 0) 70%), radial-gradient(ellipse 44% 30% at 92% 70%, rgb(79 100 74 / 0.1), rgb(79 100 74 / 0) 70%)',
    backgroundSize: `100% ${UBIN.cahaya}px`,
  },
  kontur: { backgroundImage: dataSvg(svgKontur()), backgroundSize: `100% ${UBIN.kontur}px` },
  butir: { backgroundImage: dataSvg(svgButir()), backgroundSize: `640px ${UBIN.butir}px` },
};

export default function LatarParallax() {
  const kurangiGerak = useReducedMotion();
  const { scrollY } = useScroll();
  const yCahaya = useTransform(scrollY, (v) => -((v * LAJU.cahaya) % UBIN.cahaya));
  const yKontur = useTransform(scrollY, (v) => -((v * LAJU.kontur) % UBIN.kontur));
  const yButir = useTransform(scrollY, (v) => -((v * LAJU.butir) % UBIN.butir));
  const lapis = (nama, y) => (
    <motion.div
      className="absolute inset-x-0 top-0 bg-repeat will-change-transform"
      style={{ ...GAYA[nama], height: `calc(100% + ${UBIN[nama]}px)`, ...(kurangiGerak ? {} : { y }) }}
    />
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {lapis('cahaya', yCahaya)}
      {lapis('kontur', yKontur)}
      {lapis('butir', yButir)}
    </div>
  );
}
