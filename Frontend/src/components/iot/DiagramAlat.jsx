import { useEffect, useRef } from 'react';
import { dia, highlighters, util, V } from '@joint/core';
import { KOMPONEN } from '../../utils/kembaranAlat';

// Gambar alat RiceGrader yang hidup (JointJS), mengikuti dokumen "Design IoT":
// hopper di rangka berkaki, sensor kadar air menancap di dinding hopper, rumah
// konveyor + kamera di puncak spill way, timbangan di ujung bawah spill way, dan
// box controller berisi ESP32-C3, Raspberry Pi, dan catu daya. Di kanan: jalur
// data ke server IoT pabrik lalu ke JejakPangan.
//
// Diagram hanya untuk dilihat (interactive: false). Warna tiap bagian dari
// utils/kembaranAlat.js; teks lengkap dan navigasi keyboard ada di daftar HTML
// di bawahnya (MonitoringIot.jsx), jadi SVG ini aria-hidden.
//
// Dua tata letak: `lebar` (kontainer >= 860 px, label penunjuk seperti di
// dokumen) dan `sempit` (HP, tersusun ke bawah, tanpa label penunjuk).

const FONT = '"Stack Sans Text", ui-sans-serif, system-ui, sans-serif';
const BATAS_LEBAR = 860;
const PAD = 14;

// Salinan token @theme (src/index.css) untuk atribut SVG.
const W = {
  krem: '#FBFAF8',
  putih: '#FFFFFF',
  logam: '#F1F2EE',
  hijauTua: '#243E1F',
  hijauSekunder: '#4F644A',
  hijauNonaktif: '#9AA596',
  hijauGaris: '#D4D8D1',
  hijauMuda: '#E6E7E2',
  amber: '#F8AD2D',
  amberMuda: '#FAE7C5',
  merah: '#8B3123',
  merahMuda: '#F0E6E3',
};

// Status: warna garis bagian, latar, lencana, dan ikon di dalam lencana.
const NADA = {
  hijau: { garis: W.hijauSekunder, lencana: W.hijauTua, ikon: W.putih, d: 'M -4 0.4 L -1.3 3.2 L 4.2 -2.9' },
  kuning: { garis: W.amber, lencana: W.amber, ikon: W.hijauTua, d: 'M 0 -4.6 V 0.9 M 0 4.2 V 4.3' },
  merah: { garis: W.merah, lencana: W.merah, ikon: W.putih, d: 'M -3.4 -3.4 L 3.4 3.4 M 3.4 -3.4 L -3.4 3.4' },
  abu: { garis: W.hijauNonaktif, lencana: W.hijauNonaktif, ikon: W.putih, d: 'M -3.8 0 H 3.8' },
};

const teksDasar = { fontFamily: FONT, fill: W.hijauTua, textVerticalAnchor: 'middle' };

// ── Bentuk ────────────────────────────────────────────────────────────────

// Bagian mesin: gambarnya dari atribut `d` per bagian (koordinat lokal).
const Bagian = dia.Element.define(
  'jp.Bagian',
  {
    attrs: {
      root: { cursor: 'pointer' },
      bayang: { fill: W.hijauTua, opacity: 0.07, transform: 'translate(4 5)' },
      bentuk: { fill: W.logam, stroke: W.hijauSekunder, strokeWidth: 2, strokeLinejoin: 'round' },
      isi: { fill: { type: 'linearGradient', stops: [{ offset: 0, color: W.amberMuda }, { offset: 1, color: W.amber }], attrs: { x1: 0, y1: 0, x2: 0, y2: 1 } } },
      detail: { fill: 'none', stroke: W.hijauSekunder, strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.7 },
      aksen: { fill: W.amber, stroke: 'none' },
      butir: { fill: W.amber, display: 'none' },
      teks: { ...teksDasar, fontSize: 15, fontWeight: 700, textAnchor: 'middle' },
      subteks: { ...teksDasar, fontSize: 12.5, fontWeight: 500, fill: W.hijauSekunder, textAnchor: 'middle' },
      lencanaBulat: { r: 11, stroke: W.putih, strokeWidth: 2 },
      lencanaIkon: { fill: 'none', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' },
    },
  },
  {
    markup: util.svg`
      <path @selector="bayang"/>
      <path @selector="bentuk"/>
      <path @selector="isi"/>
      <path @selector="detail"/>
      <path @selector="aksen"/>
      <g @selector="butir">
        <circle class="jp-butir" cx="0" cy="0" r="3.2"/>
        <circle class="jp-butir" cx="0" cy="0" r="2.6" style="animation-delay:-0.8s"/>
        <circle class="jp-butir" cx="0" cy="0" r="3" style="animation-delay:-1.6s"/>
      </g>
      <text @selector="teks"/>
      <text @selector="subteks"/>
      <g @selector="lencana">
        <circle @selector="lencanaBulat"/>
        <path @selector="lencanaIkon"/>
      </g>
    `,
  }
);

// Kartu berikon: Server IoT pabrik dan JejakPangan; juga chip di box controller.
const Kartu = dia.Element.define(
  'jp.Kartu',
  {
    attrs: {
      root: { cursor: 'pointer' },
      bayang: { width: 'calc(w)', height: 'calc(h)', rx: 12, ry: 12, fill: W.hijauTua, opacity: 0.07, transform: 'translate(4 5)' },
      latar: { width: 'calc(w)', height: 'calc(h)', rx: 12, ry: 12, fill: W.putih, stroke: W.hijauSekunder, strokeWidth: 2 },
      pin: { fill: 'none', stroke: W.hijauNonaktif, strokeWidth: 2, strokeLinecap: 'round' },
      ikonLatar: { x: 12, y: 'calc(h/2 - 20)', width: 40, height: 40, rx: 10, ry: 10, fill: W.hijauMuda },
      // transform tidak mengenal calc(); posisinya diisi per kartu di bangun().
      ikon: { fill: 'none', stroke: W.hijauTua, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' },
      judul: { ...teksDasar, x: 64, y: 'calc(h/2 - 9)', fontSize: 15, fontWeight: 700 },
      sub: { ...teksDasar, x: 64, y: 'calc(h/2 + 11)', fontSize: 12, fill: W.hijauSekunder },
      lencanaBulat: { r: 11, stroke: W.putih, strokeWidth: 2 },
      lencanaIkon: { fill: 'none', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' },
    },
  },
  {
    markup: util.svg`
      <rect @selector="bayang"/>
      <rect @selector="latar"/>
      <path @selector="pin"/>
      <rect @selector="ikonLatar"/>
      <path @selector="ikon"/>
      <text @selector="judul"/>
      <text @selector="sub"/>
      <g @selector="lencana">
        <circle @selector="lencanaBulat"/>
        <path @selector="lencanaIkon"/>
      </g>
    `,
  }
);

// Label penunjuk seperti di dokumen Design IoT (hanya tata letak lebar).
const Tag = dia.Element.define(
  'jp.Tag',
  {
    attrs: {
      root: { cursor: 'pointer' },
      latar: { width: 'calc(w)', height: 'calc(h)', rx: 9, ry: 9, fill: W.putih, stroke: W.hijauGaris, strokeWidth: 1.25 },
      titik: { cx: 13, cy: 15, r: 5 },
      nama: { ...teksDasar, x: 24, y: 15, fontSize: 13.5, fontWeight: 700 },
      nilai: { ...teksDasar, x: 11, y: 33, fontSize: 12, fill: W.hijauSekunder },
    },
  },
  { markup: util.svg`<rect @selector="latar"/><circle @selector="titik"/><text @selector="nama"/><text @selector="nilai"/>` }
);

// Rangka berkaki dan box controller: latar, tidak bisa dipilih.
const Hiasan = dia.Element.define(
  'jp.Hiasan',
  {
    attrs: {
      root: { pointerEvents: 'none' },
      bayang: { fill: W.hijauTua, opacity: 0.06, transform: 'translate(4 5)' },
      bentuk: { fill: W.logam, stroke: W.hijauNonaktif, strokeWidth: 1.5, strokeLinejoin: 'round' },
      detail: { fill: 'none', stroke: W.hijauNonaktif, strokeWidth: 1.5, strokeLinecap: 'round' },
      teks: { ...teksDasar, fontSize: 12.5, fontWeight: 700, fill: W.hijauSekunder, letterSpacing: 0.4 },
    },
  },
  { markup: util.svg`<path @selector="bayang"/><path @selector="bentuk"/><path @selector="detail"/><text @selector="teks"/>` }
);

const labelAliran = {
  markup: util.svg`<rect @selector="labelLatar"/><text @selector="labelTeks"/>`,
  attrs: {
    labelTeks: { ...teksDasar, fontSize: 11.5, fontWeight: 500, fill: W.hijauSekunder, textAnchor: 'middle' },
    labelLatar: { ref: 'labelTeks', x: 'calc(x - 6)', y: 'calc(y - 3)', width: 'calc(w + 12)', height: 'calc(h + 6)', rx: 6, ry: 6, fill: W.krem, stroke: W.hijauGaris },
  },
};

// `arus`: titik-titik terang yang berjalan di atas garis data selama ada data
// dalam 10 menit terakhir (CSS .jp-diagram path[data-arus]); garis dasarnya
// tetap utuh supaya tidak tertukar dengan garis putus-putus "perintah".
const Aliran = dia.Link.define(
  'jp.Aliran',
  {
    z: 2,
    attrs: {
      garis: { connection: true, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' },
      arus: { connection: true, fill: 'none', stroke: W.amber, strokeWidth: 6, strokeLinecap: 'round', strokeDasharray: '0.1 28', display: 'none' },
    },
  },
  { markup: util.svg`<path @selector="garis"/><path @selector="arus"/>`, defaultLabel: labelAliran }
);

const NAMESPACE = { jp: { Bagian, Kartu, Tag, Hiasan, Aliran } };

const PANAH = { type: 'path', d: 'M 9 -4.5 0 0 9 4.5 z' };
const GAYA_ALIRAN = {
  data: { stroke: W.hijauTua, strokeWidth: 2.5, targetMarker: PANAH },
  kendali: { stroke: W.hijauSekunder, strokeWidth: 2, strokeDasharray: '7 5', targetMarker: PANAH },
  daya: { stroke: W.hijauNonaktif, strokeWidth: 1.75, targetMarker: null },
  beras: { stroke: W.amber, strokeWidth: 4.5, strokeDasharray: '0.1 9', targetMarker: null },
  tunjuk: { stroke: W.hijauNonaktif, strokeWidth: 1.25, targetMarker: { type: 'circle', r: 3.5, fill: W.hijauNonaktif, stroke: W.putih, strokeWidth: 1.5 } },
};

// ── Gambar tiap bagian (koordinat lokal) ──────────────────────────────────

const lingkaran = (cx, cy, r) => `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0`;

function isiHopper(level) {
  if (!level) return '';
  const y = 6 + (1 - level) * 238;
  return `M 5 ${y} H 235 V 247 L 142 324 H 98 L 5 247 Z`;
}

const GAMBAR = {
  hopper: {
    size: { width: 240, height: 330 },
    attrs: {
      bayang: { d: 'M 0 0 H 240 V 250 L 145 330 H 95 L 0 250 Z' },
      bentuk: { d: 'M 0 0 H 240 V 250 L 145 330 H 95 L 0 250 Z', fill: W.putih },
      detail: { d: 'M -7 0 H 247 M 0 250 H 240' },
      teks: { x: 120, y: 30, text: 'Hopper' },
      subteks: { x: 120, y: 52 },
      lencana: { transform: 'translate(22 24)' },
    },
  },
  sensorAir: {
    size: { width: 90, height: 28 },
    attrs: {
      bentuk: { d: 'M 2 4 H 34 V 24 H 2 Z M 34 9 H 88 V 12.5 H 34 Z M 34 15.5 H 88 V 19 H 34 Z' },
      detail: { d: 'M 9 10 H 27 M 9 15 H 22' },
      lencana: { transform: 'translate(0 2)' },
    },
  },
  konveyor: {
    size: { width: 112, height: 52 },
    attrs: {
      bayang: { d: 'M 0 0 H 112 V 52 H 0 Z' },
      bentuk: { d: 'M 0 0 H 112 V 52 H 0 Z' },
      detail: { d: `M 14 36 H 98 M 14 48 H 98 ${lingkaran(14, 42, 6)} ${lingkaran(98, 42, 6)} M 0 24 H 112` },
      aksen: { d: 'M 34 35 a 3 1.6 0 1 0 6 0 a 3 1.6 0 1 0 -6 0 M 52 35 a 3 1.6 0 1 0 6 0 a 3 1.6 0 1 0 -6 0 M 70 35 a 3 1.6 0 1 0 6 0 a 3 1.6 0 1 0 -6 0', display: 'none' },
      lencana: { transform: 'translate(112 52)' },
    },
  },
  kamera: {
    size: { width: 44, height: 38 },
    attrs: {
      bayang: { d: 'M 2 0 H 42 V 24 H 2 Z' },
      bentuk: { d: 'M 2 0 H 42 V 24 H 2 Z M 13 24 H 31 V 38 H 13 Z' },
      detail: { d: `${lingkaran(22, 12, 6)} M 34 6 H 37` },
      lencana: { transform: 'translate(44 0)' },
    },
  },
  motor: {
    size: { width: 46, height: 30 },
    attrs: {
      bayang: { d: 'M 10 3 H 44 V 27 H 10 Z' },
      bentuk: { d: 'M 10 3 H 44 V 27 H 10 Z M 0 11 H 10 V 19 H 0 Z' },
      detail: { d: 'M 18 3 V 27 M 36 3 V 27' },
      lencana: { transform: 'translate(46 0)' },
    },
  },
  spillway: {
    size: { width: 36, height: 366 },
    attrs: {
      bayang: { d: 'M 0 0 H 36 V 338 L 26 366 H 10 L 0 338 Z' },
      bentuk: { d: 'M 0 0 H 36 V 338 L 26 366 H 10 L 0 338 Z' },
      detail: { d: 'M 8 14 V 326' },
      butir: { transform: 'translate(19 16)' },
      lencana: { transform: 'translate(36 150)' },
    },
  },
  timbangan: {
    size: { width: 120, height: 40 },
    attrs: {
      bayang: { d: 'M 0 0 H 120 L 112 12 H 8 Z M 42 12 H 78 V 30 H 42 Z' },
      bentuk: { d: 'M 0 0 H 120 L 112 12 H 8 Z M 42 12 H 78 V 30 H 42 Z M 28 30 H 92 V 38 H 28 Z' },
      detail: { d: 'M 50 21 H 70' },
      lencana: { transform: 'translate(120 2)' },
    },
  },
};

const IKON_KARTU = {
  server: 'M -10 -10 H 10 V -2 H -10 Z M -10 2 H 10 V 10 H -10 Z M -5 -6 H -4.9 M -5 6 H -4.9',
  jejakpangan: 'M 0 11 V -1 M 0 -1 C 0 -7 -5 -10 -10 -10 C -10 -4 -5 -1 0 -1 M 0 3 C 0 -3 5 -6 10 -6 C 10 0 5 3 0 3',
  pi: 'M -8 -8 H 8 V 8 H -8 Z M -3 -3 H 3 V 3 H -3 Z M -8 -3 H -11 M -8 3 H -11 M 8 -3 H 11 M 8 3 H 11 M -3 -8 V -11 M 3 -8 V -11 M -3 8 V 11 M 3 8 V 11',
  esp32: 'M -6 -9 H 6 V 9 H -6 Z M -2 -5 H 2 M -6 -3 H -9 M -6 2 H -9 M 6 -3 H 9 M 6 2 H 9',
  catu: 'M 2 -10 L -6 2 H 0 L -2 10 L 6 -2 H 0 Z',
};

const KARTU = {
  esp32: { size: { width: 92, height: 66 }, judul: 'ESP32-C3', sub: 'kadar air', tengah: true },
  pi: { size: { width: 112, height: 66 }, judul: 'Raspberry Pi', sub: 'olah foto', tengah: true },
  catu: { size: { width: 230, height: 54 }, judul: 'Catu daya', sub: 'listrik untuk ESP32, Pi, motor' },
  server: { size: { width: 214, height: 84 }, judul: 'Server IoT pabrik', sub: 'via Wi-Fi pabrik' },
  jejakpangan: { size: { width: 214, height: 84 }, judul: 'JejakPangan', sub: 'server & database' },
};

// ── Tata letak ────────────────────────────────────────────────────────────
// posisi: pojok kiri atas tiap elemen. aliran: titik belok (koordinat mutlak).

const TATA = {
  lebar: {
    posisi: {
      rangka: [196, 104],
      hopper: [210, 120],
      sensorAir: [160, 262],
      konveyor: [452, 72],
      kamera: [486, 34],
      motor: [564, 84],
      spillway: [490, 124],
      timbangan: [450, 508],
      box: [662, 318],
      esp32: [678, 358],
      pi: [790, 358],
      catu: [678, 444],
      server: [962, 352],
      jejakpangan: [962, 150],
      'tag-sensorAir': [22, 200],
      'tag-kamera': [226, 22],
      'tag-konveyor': [300, 76],
      'tag-motor': [632, 36],
      'tag-spillway': [554, 176],
      'tag-timbangan': [292, 528],
    },
    aliran: {
      beras: [[420, 98]],
      sensorEsp: [[177, 616], [640, 616], [640, 391]],
      kameraPi: [[508, 12], [846, 12]],
      espMotor: [[724, 99]],
      espPi: [],
      catuEsp: [],
      catuPi: [],
      piServer: [],
      serverJp: [],
    },
    tiang: true,
  },
  sempit: {
    posisi: {
      rangka: [44, 104],
      hopper: [58, 120],
      sensorAir: [8, 262],
      konveyor: [300, 72],
      kamera: [334, 34],
      motor: [412, 84],
      spillway: [338, 124],
      timbangan: [298, 508],
      box: [92, 650],
      esp32: [108, 690],
      pi: [220, 690],
      catu: [108, 776],
      server: [244, 914],
      jejakpangan: [8, 914],
    },
    aliran: {
      beras: [[268, 98]],
      sensorEsp: [[25, 723]],
      kameraPi: [[356, 12], [470, 12], [470, 668], [276, 668]],
      espMotor: [[154, 630], [435, 630]],
      espPi: [],
      catuEsp: [],
      catuPi: [],
      piServer: [[392, 723]],
      serverJp: [],
    },
    tiang: false,
  },
};

// Sambungan: [id, jenis, sumber, jangkar sumber, target, jangkar target, label].
// Jangkar = titik relatif pojok kiri atas elemen, supaya ujung garis tepat.
const SAMBUNGAN = [
  ['beras', 'beras', 'hopper', [210, 22], 'konveyor', [0, 26], null],
  ['sensorEsp', 'data', 'sensorAir', [17, 24], 'esp32', [0, 33], 'kadar air'],
  ['kameraPi', 'data', 'kamera', [22, 0], 'pi', [56, 0], 'foto sampel'],
  ['espMotor', 'kendali', 'esp32', [46, 0], 'motor', [46, 15], null],
  ['espPi', 'data', 'esp32', [92, 33], 'pi', [0, 33], null],
  ['catuEsp', 'daya', 'catu', [46, 0], 'esp32', [46, 66], null],
  ['catuPi', 'daya', 'catu', [168, 0], 'pi', [56, 66], null],
  ['piServer', 'data', 'pi', [112, 33], 'server', [0, 42], null],
  ['serverJp', 'data', 'server', [107, 0], 'jejakpangan', [107, 84], 'internet'],
];
// Tata letak sempit memakai jangkar lain untuk beberapa sambungan.
const JANGKAR_SEMPIT = {
  piServer: { target: [148, 0] },
  serverJp: { sumber: [0, 42], target: [214, 42], tanpaLabel: true },
  espMotor: { target: [23, 30] },
};

const BAGIAN_TAG = ['sensorAir', 'kamera', 'konveyor', 'motor', 'spillway', 'timbangan'];
const TUNJUK = {
  sensorAir: [24, 4],
  kamera: [2, 12],
  konveyor: [0, 12],
  motor: [27, 3],
  spillway: [36, 70],
  timbangan: [0, 4],
};
// Rantai denyut saat sampel baru masuk: [sambungan..] per langkah.
const DENYUT = [['sensorEsp', 'kameraPi'], ['espPi'], ['piServer'], ['serverJp']];

// ── Pengukur teks (lebar label penunjuk) ──────────────────────────────────
let kanvasUkur = null;
function lebarTeks(teks, font) {
  kanvasUkur ??= document.createElement('canvas').getContext('2d');
  kanvasUkur.font = font;
  return kanvasUkur.measureText(teks).width;
}

function nilaiTag(b) {
  if (b.id === 'kamera' && b.nilai.length) {
    const pendek = { headRicePct: 'Kepala', brokenGrainPct: 'Patah', menirPct: 'Menir' };
    return b.nilai.map((n) => `${pendek[n.key] ?? n.label} ${n.teks}`).join(' · ');
  }
  if (b.nilai.length) return b.nilai.map((n) => n.teks).join(' · ');
  return b.label;
}

// ── Membangun graf ────────────────────────────────────────────────────────

function bangun(graph) {
  const sel = [];
  sel.push(
    new Hiasan({
      id: 'rangka',
      z: 1,
      size: { width: 266, height: 496 },
      attrs: {
        bayang: { d: '' },
        bentuk: { d: 'M 2 0 H 8 V 496 H 2 Z M 258 0 H 264 V 496 H 258 Z M 8 380 H 258 V 386 H 8 Z', fill: W.hijauGaris },
        detail: { d: 'M -4 496 H 30 M 236 496 H 270' },
      },
    }),
    new Hiasan({
      id: 'box',
      z: 1,
      size: { width: 262, height: 210 },
      attrs: {
        bayang: { d: 'M 0 0 H 262 V 210 H 0 Z' },
        bentuk: { d: 'M 10 0 H 252 Q 262 0 262 10 V 200 Q 262 210 252 210 H 10 Q 0 210 0 200 V 10 Q 0 0 10 0 Z', fill: W.krem, strokeWidth: 2 },
        detail: { d: 'M 124 210 V 282 M 138 210 V 282 M 112 282 H 150' },
        teks: { x: 16, y: 22, text: 'BOX CONTROLLER' },
      },
    })
  );

  for (const [id, g] of Object.entries(GAMBAR)) {
    sel.push(new Bagian({ id, z: 3, komponen: id, size: g.size, attrs: util.merge({}, g.attrs, { root: { title: '' } }) }));
  }
  for (const [id, k] of Object.entries(KARTU)) {
    const { width: w, height: h } = k.size;
    const kecil = k.tengah;
    sel.push(
      new Kartu({
        id,
        z: 3,
        komponen: id,
        size: k.size,
        attrs: {
          ikon: { d: IKON_KARTU[id], transform: kecil ? `translate(${w / 2} 21) scale(0.8)` : `translate(32 ${h / 2})` },
          judul: { text: k.judul, ...(kecil ? { x: 'calc(w/2)', y: 'calc(h - 24)', textAnchor: 'middle', fontSize: 13 } : {}) },
          sub: { text: k.sub, ...(kecil ? { x: 'calc(w/2)', y: 'calc(h - 10)', textAnchor: 'middle', fontSize: 11 } : {}) },
          lencana: { transform: `translate(${w - 2} 2)` },
          ...(kecil
            ? {
                ikonLatar: { x: 'calc(w/2 - 15)', y: 8, width: 30, height: 26, rx: 7, ry: 7 },
                pin: { d: `M 12 -1 H ${w - 12} M 12 ${h + 1} H ${w / 2 - 14} M ${w / 2 + 14} ${h + 1} H ${w - 12}` },
              }
            : {}),
        },
      })
    );
  }
  for (const id of BAGIAN_TAG) {
    sel.push(new Tag({ id: `tag-${id}`, z: 5, komponen: id, size: { width: 120, height: 46 } }));
  }
  graph.addCells(sel);

  // Label sambungan dipasang aturTata() karena bergantung tata letak.
  const links = SAMBUNGAN.map(
    ([id, jenis, sumber, , target]) =>
      new Aliran({ id, jenis, source: { id: sumber }, target: { id: target }, attrs: { garis: GAYA_ALIRAN[jenis] } })
  );
  for (const id of BAGIAN_TAG) {
    links.push(
      new Aliran({
        id: `tunjuk-${id}`,
        jenis: 'tunjuk',
        z: 4,
        source: { id: `tag-${id}` },
        target: { id, anchor: { name: 'topLeft', args: { dx: TUNJUK[id][0], dy: TUNJUK[id][1] } }, connectionPoint: { name: 'anchor' } },
        attrs: { garis: GAYA_ALIRAN.tunjuk },
      })
    );
  }
  graph.addCells(links);
}

function aturTata(graph, nama) {
  const tata = TATA[nama];
  for (const [id, [x, y]] of Object.entries(tata.posisi)) graph.getCell(id)?.position(x, y);
  graph.getCell('box').attr('detail/display', tata.tiang ? null : 'none');

  for (const id of BAGIAN_TAG) {
    const tampil = nama === 'lebar' ? null : 'none';
    graph.getCell(`tag-${id}`).attr('root/display', tampil);
    graph.getCell(`tunjuk-${id}`).attr('root/display', tampil);
  }

  for (const [id, , sumber, jSumber, target, jTarget, label] of SAMBUNGAN) {
    const ubah = nama === 'sempit' ? JANGKAR_SEMPIT[id] ?? {} : {};
    const [sx, sy] = ubah.sumber ?? jSumber;
    const [tx, ty] = ubah.target ?? jTarget;
    const link = graph.getCell(id);
    // Di tata letak sempit, server dan JejakPangan berdampingan rapat: label
    // "internet" tidak muat di antaranya.
    const tampilLabel = label && !(nama === 'sempit' && ubah.tanpaLabel);
    link.labels(tampilLabel ? [{ attrs: { labelTeks: { text: label } }, position: { distance: 0.5 } }] : []);
    link.prop({
      source: { id: sumber, anchor: { name: 'topLeft', args: { dx: sx, dy: sy } }, connectionPoint: { name: 'anchor' } },
      target: { id: target, anchor: { name: 'topLeft', args: { dx: tx, dy: ty } }, connectionPoint: { name: 'anchor' } },
      vertices: (tata.aliran[id] ?? []).map(([x, y]) => ({ x, y })),
      connector: { name: 'jumpover', args: { size: 6, radius: 8, jump: 'arc' } },
    });
  }
}

// Mewarnai bagian dan sambungan sesuai status terbaru.
function terapkan(graph, kembaran) {
  const { bagian, aliran } = kembaran;
  for (const k of KOMPONEN) {
    const b = bagian[k.id];
    const el = graph.getCell(k.id);
    if (!b || !el) continue;
    const nada = NADA[b.nada] ?? NADA.abu;
    const dipantau = b.kode !== 'tidak_dipantau';
    const garis = el.get('type') === 'jp.Kartu' ? 'latar' : 'bentuk';
    el.attr({
      root: { title: `${b.nama}: ${b.label}` },
      [garis]: { stroke: nada.garis, strokeDasharray: dipantau ? null : '5 4', strokeWidth: b.nada === 'merah' || b.nada === 'kuning' ? 2.75 : 2 },
      lencanaBulat: { fill: nada.lencana, 'data-denyut': b.nada === 'merah' ? 'ya' : null },
      lencanaIkon: { d: nada.d, stroke: nada.ikon },
    });
    const tag = graph.getCell(`tag-${k.id}`);
    if (tag) {
      const nilai = nilaiTag(b);
      const lebar = Math.ceil(
        Math.max(26 + lebarTeks(b.nama, `700 13.5px ${FONT}`), 13 + lebarTeks(nilai, `400 12px ${FONT}`)) + 14
      );
      tag.resize(lebar, 46);
      tag.attr({ titik: { fill: nada.lencana }, nama: { text: b.nama }, nilai: { text: nilai }, root: { title: `${b.nama}: ${b.alasan}` } });
    }
  }

  // Hopper: tinggi isi beras dan teks batch.
  const hopper = graph.getCell('hopper');
  const batch = bagian.hopper.kode === 'bekerja';
  hopper.attr({
    isi: { d: isiHopper(batch ? 0.62 : 0.08) },
    subteks: { text: batch ? bagian.hopper.alasan.match(/Batch #\d+/)?.[0] ?? 'Sedang digiling' : 'Tidak ada batch' },
  });
  graph.getCell('spillway').attr('butir/display', batch ? null : 'none');
  graph.getCell('konveyor').attr('aksen/display', batch ? null : 'none');

  const rusak = (id) => bagian[id]?.kode === 'rusak';
  for (const [id, jenis, sumber, , target] of SAMBUNGAN) {
    const gaya = GAYA_ALIRAN[jenis];
    // Jalur terganggu bila pengirimnya rusak, atau penerimanya bagian alat.
    // Masalah di JejakPangan (mis. pencatatan blockchain gagal) bukan tanda
    // kabel internet dari server IoT putus.
    const putus = jenis === 'data' && (rusak(sumber) || (rusak(target) && target !== 'jejakpangan'));
    // Semua atribut ditulis lengkap: attr() menggabungkan, jadi gaya "putus"
    // dari muatan sebelumnya harus ditimpa, bukan dibiarkan.
    const mengalir = jenis === 'data' && !putus && aliran.data === 'aktif';
    graph.getCell(id).attr({
      garis: {
        stroke: putus ? W.merah : gaya.stroke,
        strokeWidth: gaya.strokeWidth,
        strokeDasharray: putus ? '6 6' : (gaya.strokeDasharray ?? null),
        targetMarker: gaya.targetMarker,
        'data-beras': jenis === 'beras' && aliran.beras === 'aktif' ? 'aktif' : null,
        opacity: (jenis === 'data' && aliran.data === 'mati' && !putus) || (jenis === 'beras' && aliran.beras !== 'aktif') ? 0.4 : 1,
      },
      arus: { display: mengalir ? null : 'none', 'data-arus': mengalir ? 'aktif' : null },
    });
  }
}

function sorot(paper, graph, id, nama, warna) {
  dia.HighlighterView.removeAll(paper, nama);
  if (!id) return;
  for (const cellId of [id, `tag-${id}`]) {
    const cell = graph.getCell(cellId);
    const view = cell && cell.attr('root/display') !== 'none' ? cell.findView(paper) : null;
    if (!view) continue;
    const selector = cell.get('type') === 'jp.Bagian' ? 'bentuk' : 'latar';
    // Di dalam view sel itu sendiri (bukan layer belakang): chip di box
    // controller akan tertutup latar box bila sorotannya di belakang.
    highlighters.mask.add(view, selector, nama, {
      padding: 5,
      attrs: { stroke: warna, 'stroke-width': nama === 'pilih' ? 3.5 : 2.5, 'stroke-linejoin': 'round', opacity: 0.95 },
    });
  }
}

function kirimDenyut(paper, graph) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  DENYUT.forEach((langkah, i) => {
    setTimeout(() => {
      for (const id of langkah) {
        const view = graph.getCell(id)?.findView(paper);
        if (!view || !view.el.isConnected) continue;
        const token = V('circle', { r: 5.5, fill: W.amber, stroke: W.putih, 'stroke-width': 2 });
        view.sendToken(token.node, { duration: 700 });
      }
    }, i * 650);
  });
}

// ── Komponen React ────────────────────────────────────────────────────────

export default function DiagramAlat({ kembaran, terpilih, onPilih }) {
  const wadahRef = useRef(null);
  const jointRef = useRef(null);
  const onPilihRef = useRef(onPilih);
  const sampelRef = useRef(undefined);

  useEffect(() => {
    onPilihRef.current = onPilih;
  });

  useEffect(() => {
    const wadah = wadahRef.current;
    // Paper memakai elemennya sendiri: paper.remove() saat unmount (StrictMode
    // memanggil efek dua kali) tidak boleh ikut membuang div milik React.
    const host = document.createElement('div');
    wadah.appendChild(host);

    const graph = new dia.Graph({}, { cellNamespace: NAMESPACE });
    const paper = new dia.Paper({
      el: host,
      model: graph,
      cellViewNamespace: NAMESPACE,
      width: 10,
      height: 10,
      gridSize: 1,
      async: false,
      frozen: true,
      interactive: false,
      sorting: dia.Paper.sorting.APPROX,
      background: { color: 'transparent' },
      // Bawaannya preventDefault saat disentuh, yang membuat halaman tidak bisa
      // digulir di HP ketika jari berada di atas diagram.
      preventDefaultBlankAction: false,
      preventDefaultViewAction: false,
    });
    bangun(graph);
    let tata = null;
    const paskan = () => {
      const lebar = wadah.clientWidth;
      if (!lebar) return;
      const baru = lebar >= BATAS_LEBAR ? 'lebar' : 'sempit';
      if (baru !== tata) {
        tata = baru;
        aturTata(graph, baru);
      }
      const area = paper.getContentArea();
      const skala = Math.min(1, (lebar - PAD * 2) / area.width);
      paper.setDimensions(lebar, Math.ceil(area.height * skala + PAD * 2));
      paper.transformToFitContent({ padding: PAD, maxScale: 1, horizontalAlign: 'middle', verticalAlign: 'middle' });
    };
    paper.unfreeze();
    jointRef.current = { paper, graph, paskan };

    paper.on('element:pointerclick', (view) => {
      const id = view.model.get('komponen');
      if (id) onPilihRef.current?.(id);
    });
    paper.on('element:mouseenter', (view) => {
      const id = view.model.get('komponen');
      if (id) sorot(paper, graph, id, 'arah', W.hijauGaris);
    });
    paper.on('element:mouseleave', () => dia.HighlighterView.removeAll(paper, 'arah'));

    const amati = new ResizeObserver(() => paskan());
    amati.observe(wadah);
    // Lebar label penunjuk diukur dengan font merek; ukur ulang setelah font siap.
    document.fonts?.ready
      .then(() => {
        if (jointRef.current?.paper === paper && jointRef.current.kembaran) {
          terapkan(graph, jointRef.current.kembaran);
          paskan();
        }
      })
      .catch(() => {
        // Font gagal dimuat: label tetap memakai ukuran dari font cadangan.
      });

    return () => {
      amati.disconnect();
      paper.remove();
      graph.clear();
      jointRef.current = null;
    };
  }, []);

  useEffect(() => {
    const j = jointRef.current;
    if (!j || !kembaran) return;
    j.kembaran = kembaran;
    terapkan(j.graph, kembaran);
    j.paskan();
    // Sampel baru sejak muatan sebelumnya: kirim denyut di sepanjang jalur data.
    const id = kembaran.sampel?.id ?? null;
    if (sampelRef.current !== undefined && id !== null && id !== sampelRef.current) kirimDenyut(j.paper, j.graph);
    sampelRef.current = id;
  }, [kembaran]);

  useEffect(() => {
    const j = jointRef.current;
    if (j) sorot(j.paper, j.graph, terpilih, 'pilih', W.amber);
  }, [terpilih, kembaran]);

  return <div ref={wadahRef} className="jp-diagram w-full" aria-hidden="true" />;
}
