import { useEffect, useRef } from 'react';
import { dia, highlighters, util, V } from '@joint/core';

// Gambar alat RiceGrader yang hidup (JointJS), mengikuti dokumen "Implementasi
// IoT" (revisi Nov 2026) dan dilihat dari samping. Konveyor berkaki dengan box
// kamera di atas belt, box elektronik (STM32, Raspberry Pi, step down, driver
// BTS) di bawah belt, catu daya 24V dan panel tombol di bawahnya, karung beras
// hasil giling di kiri, lalu jalur data ke broker MQTT dan JejakPangan.
// Opsi sedang menambah separator di ujung kiri konveyor (motor PG36 + driver
// kedua) dan motor konveyornya PG45 dengan timing belt.
//
// Diagram hanya untuk dilihat (interactive: false). Warna tiap bagian dari
// utils/kembaranAlat.js; teks lengkap dan navigasi keyboard ada di daftar HTML
// di bawahnya (PanelKembaran.jsx), jadi SVG ini aria-hidden.
//
// Dua tata letak per opsi: `lebar` (kontainer >= 860 px, label penunjuk seperti
// di dokumen) dan `sempit` (HP: jalur data di atas, box elektronik di bawah alat,
// tanpa label penunjuk). Graf disusun ulang setiap tata letak berganti.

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
      // Garis tepi tak terlihat untuk sorotan, bila `bentuk` terdiri dari beberapa potongan.
      tepi: { fill: 'transparent', stroke: 'none', d: '' },
      bentuk: { fill: W.logam, stroke: W.hijauSekunder, strokeWidth: 2, strokeLinejoin: 'round' },
      isi: { fill: { type: 'linearGradient', stops: [{ offset: 0, color: W.amberMuda }, { offset: 1, color: W.amber }], attrs: { x1: 0, y1: 0, x2: 0, y2: 1 } } },
      detail: { fill: 'none', stroke: W.hijauSekunder, strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.7 },
      aksen: { fill: W.amber, stroke: 'none' },
      teks: { ...teksDasar, fontSize: 15, fontWeight: 700, textAnchor: 'middle' },
      subteks: { ...teksDasar, fontSize: 12.5, fontWeight: 500, fill: W.hijauSekunder, textAnchor: 'middle' },
      lencanaBulat: { r: 11, stroke: W.putih, strokeWidth: 2 },
      lencanaIkon: { fill: 'none', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' },
    },
  },
  {
    markup: util.svg`
      <path @selector="bayang"/>
      <path @selector="tepi"/>
      <path @selector="bentuk"/>
      <path @selector="isi"/>
      <path @selector="detail"/>
      <path @selector="aksen"/>
      <text @selector="teks"/>
      <text @selector="subteks"/>
      <g @selector="lencana">
        <circle @selector="lencanaBulat"/>
        <path @selector="lencanaIkon"/>
      </g>
    `,
  }
);

// Kartu berikon: broker MQTT, JejakPangan, catu daya, dan chip di box elektronik.
const Kartu = dia.Element.define(
  'jp.Kartu',
  {
    attrs: {
      root: { cursor: 'pointer' },
      bayang: { width: 'calc(w)', height: 'calc(h)', rx: 12, ry: 12, fill: W.hijauTua, opacity: 0.07, transform: 'translate(4 5)' },
      latar: { width: 'calc(w)', height: 'calc(h)', rx: 12, ry: 12, fill: W.putih, stroke: W.hijauSekunder, strokeWidth: 2 },
      pin: { fill: 'none', stroke: W.hijauNonaktif, strokeWidth: 2, strokeLinecap: 'round' },
      ikonLatar: { x: 12, y: 'calc(h/2 - 20)', width: 40, height: 40, rx: 10, ry: 10, fill: W.hijauMuda },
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

// Label penunjuk seperti di dokumen (hanya tata letak lebar).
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

// Rangka berkaki, pipa dari mesin giling, dan box elektronik: latar, tidak bisa dipilih.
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
const kotakBulat = (w, h, r) => `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;

// Konveyor: belt dan dua roller sejauh `p` (pusat ke pusat). Pusat roller kiri
// di (27, 27); belt setebal 26 (y 14 sampai 40).
function gambarKonveyor(p) {
  const a = 27;
  const b = 27 + p;
  const belt = `M ${a} 14 H ${b} A 13 13 0 0 1 ${b} 40 H ${a} A 13 13 0 0 1 ${a} 14 Z`;
  return {
    size: { width: p + 54, height: 54 },
    attrs: {
      bayang: { d: belt },
      bentuk: { d: belt },
      // Roller dan profil aluminium di antara belt atas dan bawah.
      detail: { d: `${lingkaran(a, 27, 7.5)} ${lingkaran(b, 27, 7.5)} M ${a + 17} 21.5 H ${b - 17} V 32.5 H ${a + 17} Z M ${a + 24} 27 H ${b - 24}` },
      // Butir sampel di atas belt selama batch digiling (CSS data-beras).
      aksen: { d: `M ${a + 30} 9.5 H ${b - 4}`, fill: 'none', stroke: W.amber, strokeWidth: 4.5, strokeLinecap: 'round', strokeDasharray: '0.1 9', display: 'none' },
      lencana: { transform: `translate(${a + 24} 40)` },
    },
  };
}

// Kaki rangka (profil aluminium) sejauh `jarak` (pusat ke pusat), setinggi `tinggi`.
function gambarRangka(jarak, tinggi) {
  const w = jarak + 10;
  return {
    size: { width: w, height: tinggi },
    attrs: {
      bayang: { d: '' },
      bentuk: { d: `M 0 0 H 10 V ${tinggi} H 0 Z M ${w - 10} 0 H ${w} V ${tinggi} H ${w - 10} Z`, fill: W.hijauGaris },
      detail: { d: `M -9 ${tinggi} H 19 M ${w - 19} ${tinggi} H ${w + 9}` },
    },
  };
}

// Box kamera akrilik hitam selebar `w`, digambar terbuka: kamera di tengah atas
// menghadap ke belt, lampu LED di kiri-kanannya, tiang penyangga di sudut.
function gambarKamera(w) {
  const c = w / 2;
  const kotak = `M 0 0 H ${w} V 88 H 0 Z`;
  return {
    size: { width: w, height: 88 },
    attrs: {
      bayang: { d: kotak },
      bentuk: { d: kotak, fill: W.putih },
      isi: { d: `M ${c - 6} 31 H ${c + 6} L ${w - 16} 86 H 16 Z`, opacity: 0.32 },
      detail: {
        d: `M ${c - 13} 7 H ${c + 13} V 22 H ${c - 13} Z ${lingkaran(c, 26, 4)} M 3 3 H 13 V 13 H 3 Z M ${w - 13} 3 H ${w - 3} V 13 H ${w - 13} Z M 8 13 V 88 M ${w - 8} 13 V 88`,
      },
      aksen: { d: `M 18 7 H 40 V 11 H 18 Z M ${w - 40} 7 H ${w - 18} V 11 H ${w - 40} Z` },
      lencana: { transform: `translate(${w} 0)` },
    },
  };
}

// Pipa keluaran mesin giling: masuk dari kiri, turun di x = w - 12 sampai y = h.
function gambarGiling(w, h) {
  return {
    size: { width: w, height: h },
    attrs: {
      bayang: { d: '' },
      bentuk: { d: `M 0 0 H ${w - 14} Q ${w} 0 ${w} 14 V ${h} H ${w - 24} V 24 H 0 Z`, fill: W.putih },
      detail: { d: `M ${w - 29} ${h} H ${w + 5}` },
      teks: { x: 2, y: -8, text: 'DARI MESIN\nGILING', textVerticalAnchor: 'bottom' },
    },
  };
}

// braket: jarak ke belt di atasnya (0 = box tidak tergantung di bawah belt).
// xJudul: posisi judul, digeser bila ada garis yang masuk dari atas di kiri.
function gambarBox(w, h, braket, xJudul = 16) {
  return {
    size: { width: w, height: h },
    attrs: {
      bayang: { d: kotakBulat(w, h, 10) },
      bentuk: { d: kotakBulat(w, h, 10), fill: W.krem, strokeWidth: 2 },
      detail: { d: braket > 0 ? `M 44 0 V ${-braket} M ${w - 44} 0 V ${-braket}` : '' },
      teks: { x: xJudul, y: 20, text: 'BOX ELEKTRONIK' },
    },
  };
}

// Bagian berukuran tetap.
const GAMBAR = {
  karung: {
    size: { width: 140, height: 150 },
    attrs: {
      bayang: { d: 'M 12 22 Q 0 40 2 70 L 4 134 Q 4 150 22 150 H 118 Q 136 150 136 134 L 138 70 Q 140 40 128 22 Z' },
      bentuk: {
        d: 'M 8 8 H 132 V 22 H 8 Z M 12 22 Q 0 40 2 70 L 4 134 Q 4 150 22 150 H 118 Q 136 150 136 134 L 138 70 Q 140 40 128 22 Z',
        fill: W.putih,
      },
      detail: { d: 'M 24 112 H 116 M 24 120 H 116' },
      // Agak ke kiri: probe sensor kadar air menancap di sisi kanan karung.
      teks: { x: 62, y: 44, text: 'Karung beras' },
      subteks: { x: 62, y: 64 },
      lencana: { transform: 'translate(10 10)' },
    },
  },
  sensorAir: {
    size: { width: 30, height: 112 },
    attrs: {
      bayang: { d: kotakBulat(30, 40, 4) },
      bentuk: { d: `${kotakBulat(30, 40, 4)} M 12 40 H 18 V 106 L 15 112 L 12 106 Z` },
      detail: { d: 'M 6 7 H 24 V 18 H 6 Z M 9 28 H 12 M 18 28 H 21' },
      lencana: { transform: 'translate(30 0)' },
    },
  },
  separator: {
    size: { width: 200, height: 88 },
    attrs: {
      bayang: { d: 'M 0 0 H 200 V 88 H 0 Z' },
      tepi: { d: 'M 0 0 H 200 V 88 H 0 Z' },
      // Box terbuka di atas. Lubang di dinding kiri (y 52-70): sisa beras ke
      // karung. Lubang di dasar kanan (x 148-176): sampel jatuh ke belt.
      bentuk: { d: 'M 0 0 H 8 V 52 H 0 Z M 0 70 H 8 V 72 H 148 V 88 H 0 Z M 176 72 H 192 V 0 H 200 V 88 H 176 Z' },
      isi: { d: 'M 12 72 Q 70 50 128 72 Z', display: 'none' },
      detail: { d: `${lingkaran(100, 40, 4.5)} M 103 43 L 128 66 M 0 52 L -10 55 M 0 70 L -10 73 M 192 50 L 172 72` },
      teks: { x: 100, y: 20, text: 'Separator' },
      lencana: { transform: 'translate(200 0)' },
    },
  },
  motorSeparator: {
    size: { width: 52, height: 22 },
    attrs: {
      bayang: { d: 'M 8 1 H 50 V 21 H 8 Z' },
      bentuk: { d: 'M 0 8 H 8 V 14 H 0 Z M 8 1 H 49 Q 52 1 52 4 V 18 Q 52 21 49 21 H 8 Z' },
      detail: { d: 'M 24 1 V 21 M 28 1 V 21' },
      lencana: { transform: 'translate(52 0)' },
    },
  },
  // Motor PG36 seporos dengan roller lewat coupling (digambar terurai ke kanan):
  // coupling, gearbox, lalu badan motor berujung bulat.
  motorKecil: {
    size: { width: 92, height: 32 },
    attrs: {
      bayang: { d: 'M 12 2 H 80 A 12 14 0 0 1 80 30 H 12 Z' },
      bentuk: { d: 'M 0 11 H 12 V 21 H 0 Z M 12 2 H 80 A 12 14 0 0 1 80 30 H 12 Z' },
      detail: { d: 'M 40 2 V 30 M 46 2 V 30 M 18 9 H 34 M 18 23 H 34' },
      lencana: { transform: 'translate(92 0)' },
    },
  },
  // Motor PG45 di bawah ujung rangka. Pulley motor di (14, 22), 64 di bawah
  // pulley roller (14, -42); keduanya dihubungkan timing belt.
  motorSedang: {
    size: { width: 122, height: 44 },
    attrs: {
      bayang: { d: 'M 30 2 H 108 A 14 20 0 0 1 108 42 H 30 Z' },
      bentuk: { d: 'M 14 18 H 30 V 26 H 14 Z M 30 2 H 108 A 14 20 0 0 1 108 42 H 30 Z' },
      detail: { d: `${lingkaran(14, 22, 9)} ${lingkaran(14, -42, 9)} M 5 -42 V 22 M 23 -42 V 22 M 62 2 V 42 M 68 2 V 42 M 36 12 H 56 M 36 32 H 56` },
      lencana: { transform: 'translate(122 2)' },
    },
  },
  panel: {
    size: { width: 64, height: 48 },
    attrs: {
      bayang: { d: kotakBulat(64, 48, 6) },
      bentuk: { d: kotakBulat(64, 48, 6) },
      // Saklar on-off di kiri, tombol darurat (merah di atas dudukan kuning) di kanan.
      isi: { d: lingkaran(43, 24, 14) },
      detail: { d: 'M 10 13 H 22 V 35 H 10 Z M 16 17 V 25' },
      aksen: { d: lingkaran(43, 24, 9), fill: W.merah },
      lencana: { transform: 'translate(64 0)' },
    },
  },
};

const IKON_KARTU = {
  broker: 'M -10 7 H 8 A 6 6 0 0 0 8 -5 A 8 8 0 0 0 -7 -4 A 5.5 5.5 0 0 0 -10 7 Z',
  jejakpangan: 'M 0 11 V -1 M 0 -1 C 0 -7 -5 -10 -10 -10 C -10 -4 -5 -1 0 -1 M 0 3 C 0 -3 5 -6 10 -6 C 10 0 5 3 0 3',
  pi: 'M -8 -8 H 8 V 8 H -8 Z M -3 -3 H 3 V 3 H -3 Z M -8 -3 H -11 M -8 3 H -11 M 8 -3 H 11 M 8 3 H 11 M -3 -8 V -11 M 3 -8 V -11 M -3 8 V 11 M 3 8 V 11',
  stm32: 'M -6 -9 H 6 V 9 H -6 Z M -2 -5 H 2 M -6 -3 H -9 M -6 2 H -9 M 6 -3 H 9 M 6 2 H 9',
  stepdown: 'M -9 -9 H 9 M -9 9 H 9 M 0 -6 V 5 M -4 1 L 0 5 L 4 1',
  driver: 'M -9 -9 H 9 V -4 H -9 Z M -7 -4 V 9 M -2.3 -4 V 9 M 2.3 -4 V 9 M 7 -4 V 9',
  catu: 'M 2 -10 L -6 2 H 0 L -2 10 L 6 -2 H 0 Z',
};
IKON_KARTU.driverSeparator = IKON_KARTU.driver;

const CHIP = { width: 112, height: 62 };
const KARTU = {
  stm32: { size: CHIP, judul: 'STM32', sub: 'sensor & motor', chip: true },
  pi: { size: CHIP, judul: 'Raspberry Pi', sub: 'olah foto', chip: true },
  stepdown: { size: CHIP, judul: 'Step down', sub: 'turunkan 24V', chip: true },
  driver: { size: CHIP, judul: 'Driver BTS', sub: 'motor konveyor', chip: true },
  driverSeparator: { size: CHIP, judul: 'Driver BTS', sub: 'motor separator', chip: true },
  catu: { size: { width: 176, height: 48 }, judul: 'Catu daya', sub: '24V · stopkontak' },
  broker: { size: { width: 214, height: 76 }, judul: 'Broker MQTT', sub: 'EMQX Cloud' },
  jejakpangan: { size: { width: 214, height: 76 }, judul: 'JejakPangan', sub: 'server & database' },
};

// ── Tata letak per opsi ───────────────────────────────────────────────────
// konveyor: [x pusat roller kiri, y pusat roller, jarak antar-roller].
// giling: [x, y, w, h] pipa mesin giling. box: [x, y, w, h].
// posisi: pojok kiri atas elemen. tag: pojok kiri atas label penunjuk.
// aliran: titik belok (koordinat mutlak). jangkar: ganti jangkar sambungan.

const TATA = {
  kecil: {
    lebar: {
      konveyor: [262, 249, 520],
      lantai: 570,
      kamera: [470, 124],
      giling: [0, 330, 92, 56],
      box: [352, 300, 272, 192],
      posisi: {
        karung: [40, 418],
        sensorAir: [150, 354],
        stm32: [368, 334],
        pi: [496, 334],
        stepdown: [368, 414],
        driver: [496, 414],
        catu: [368, 518],
        panel: [560, 518],
        jejakpangan: [930, 0],
        broker: [930, 132],
      },
      tag: { sensorAir: [128, 276], konveyor: [322, 178], kamera: [452, 86], motor: [796, 180], panel: [636, 460] },
      aliran: {
        sampel: [[110, 200], [300, 200]],
        piBroker: [[650, 365], [650, 170]],
        stDriver: [[458, 405], [518, 405]],
        driverMotor: [[844, 445]],
      },
    },
    sempit: {
      konveyor: [176, 249, 200],
      lantai: 556,
      kamera: [214, 124],
      giling: [0, 330, 68, 56],
      box: [96, 596, 272, 192],
      posisi: {
        karung: [16, 404],
        sensorAir: [126, 342],
        stm32: [112, 630],
        pi: [240, 630],
        stepdown: [112, 710],
        driver: [240, 710],
        catu: [112, 812],
        panel: [304, 812],
        jejakpangan: [0, 0],
        broker: [262, 0],
      },
      aliran: {
        sampel: [[86, 200], [214, 200]],
        sensorSt: [[180, 353]],
        piBroker: [[370, 661]],
        stDriver: [[202, 701], [262, 701]],
        driverMotor: [[438, 741]],
      },
      jangkar: {
        sensorSt: { target: [68, 0] },
        piBroker: { target: [108, 76] },
        brokerJp: { sumber: [0, 38], target: [214, 38] },
      },
      tanpaLabel: ['brokerJp'],
    },
  },
  sedang: {
    lebar: {
      konveyor: [262, 249, 600],
      lantai: 570,
      kamera: [580, 180],
      giling: [0, 32, 240, 70],
      box: [362, 300, 400, 192],
      judulBox: 144,
      posisi: {
        separator: [128, 120],
        motorSeparator: [328, 142],
        karung: [60, 418],
        sensorAir: [170, 354],
        driverSeparator: [378, 334],
        stm32: [506, 334],
        pi: [634, 334],
        stepdown: [378, 414],
        driver: [634, 414],
        catu: [378, 518],
        panel: [666, 518],
        jejakpangan: [1010, 0],
        broker: [1010, 132],
      },
      tag: { sensorAir: [110, 276], konveyor: [404, 186], kamera: [560, 86], motor: [990, 290], panel: [742, 460], motorSeparator: [336, 88] },
      aliran: {
        sisa: [[100, 181]],
        sensorSt: [[340, 365], [340, 405], [530, 405]],
        piBroker: [[776, 365], [776, 170]],
        stDriver: [[594, 405], [650, 405]],
        driverMotor: [[924, 445]],
        driverSepMotor: [[434, 280], [354, 280]],
      },
    },
    sempit: {
      // Alat digeser 80 ke bawah supaya pipa mesin giling tidak tertutup kartu jalur data.
      konveyor: [159, 329, 230],
      lantai: 636,
      kamera: [281, 112],
      giling: [0, 122, 138, 68],
      box: [29, 676, 400, 192],
      judulBox: 144,
      posisi: {
        separator: [26, 200],
        motorSeparator: [226, 222],
        karung: [0, 484],
        sensorAir: [110, 422],
        driverSeparator: [45, 710],
        stm32: [173, 710],
        pi: [301, 710],
        stepdown: [45, 790],
        driver: [301, 790],
        catu: [45, 892],
        panel: [333, 892],
        jejakpangan: [0, 0],
        broker: [296, 0],
      },
      aliran: {
        sisa: [[14, 261]],
        sensorSt: [[166, 433], [166, 781], [197, 781]],
        piBroker: [[504, 741]],
        stDriver: [[261, 781], [317, 781]],
        driverMotor: [[451, 821]],
        driverSepMotor: [[101, 370], [252, 370]],
      },
      jangkar: {
        sampel: { target: [56, 14] },
        sisa: { target: [14, 10] },
        piBroker: { target: [208, 76] },
        brokerJp: { sumber: [0, 38], target: [214, 38] },
      },
      tanpaLabel: ['brokerJp'],
    },
  },
};

// Sambungan: [id, jenis, sumber, jangkar sumber, target, jangkar target, label, posisi label].
// Jangkar = titik relatif pojok kiri atas elemen, supaya ujung garis tepat.
const SAMBUNGAN = {
  kecil: [
    ['berasGiling', 'beras', 'giling', null, 'karung', [40, 10]],
    ['sampel', 'beras', 'karung', [70, 10], 'konveyor', [65, 14], 'diambil petugas', { distance: -100 }],
    ['sensorSt', 'data', 'sensorAir', [30, 11], 'stm32', [0, 31], 'kadar air', { distance: 0.42 }],
    ['kameraPi', 'data', 'kamera', null, 'pi', [36, 0], 'foto sampel', { distance: 0.5 }],
    ['stPi', 'data', 'stm32', [112, 31], 'pi', [0, 31]],
    ['piBroker', 'data', 'pi', [112, 31], 'broker', [0, 38], 'internet', { distance: -130 }],
    ['brokerJp', 'data', 'broker', [107, 0], 'jejakpangan', [107, 76], 'jembatan', { distance: 0.5 }],
    ['stDriver', 'kendali', 'stm32', [90, 62], 'driver', [22, 0]],
    ['driverMotor', 'kendali', 'driver', [112, 31], 'motor', [46, 32]],
    ['catuStepdown', 'daya', 'catu', [56, 0], 'stepdown', [56, 62]],
    ['catuPanel', 'daya', 'catu', [176, 24], 'panel', [0, 24]],
    ['panelDriver', 'daya', 'panel', [32, 0], 'driver', [96, 62]],
  ],
  sedang: [
    ['berasGiling', 'beras', 'giling', null, 'separator', [100, 0]],
    ['sampel', 'beras', 'separator', [162, 88], 'konveyor', [55, 14], 'sampel', { distance: 0.5, offset: { x: -34, y: 0 } }],
    ['sisa', 'beras', 'separator', [0, 61], 'karung', [40, 10], 'sisa dikemas', { distance: 62 }],
    ['sensorSt', 'data', 'sensorAir', [30, 11], 'stm32', [24, 62], 'kadar air', { distance: 60 }],
    ['kameraPi', 'data', 'kamera', null, 'pi', [36, 0], 'foto sampel', { distance: 0.5 }],
    ['stPi', 'data', 'stm32', [112, 31], 'pi', [0, 31]],
    ['piBroker', 'data', 'pi', [112, 31], 'broker', [0, 38], 'internet', { distance: -130 }],
    ['brokerJp', 'data', 'broker', [107, 0], 'jejakpangan', [107, 76], 'jembatan', { distance: 0.5 }],
    ['stDriverSep', 'kendali', 'stm32', [0, 31], 'driverSeparator', [112, 31]],
    ['driverSepMotor', 'kendali', 'driverSeparator', [56, 0], 'motorSeparator', [26, 22]],
    ['stDriver', 'kendali', 'stm32', [88, 62], 'driver', [16, 0]],
    ['driverMotor', 'kendali', 'driver', [112, 31], 'motor', [76, 42]],
    ['catuStepdown', 'daya', 'catu', [56, 0], 'stepdown', [56, 62]],
    ['catuPanel', 'daya', 'catu', [240, 24], 'panel', [0, 24]],
    ['panelDriver', 'daya', 'panel', [32, 0], 'driver', [64, 62]],
  ],
};

// Catu daya opsi sedang lebih lebar: membentang di bawah step down dan kolom tengah.
const UKURAN_KHUSUS = { sedang: { catu: { width: 240, height: 48 } } };
const SUB_KHUSUS = { sedang: { driver: 'konveyor', driverSeparator: 'separator' } };

// Rantai denyut saat sampel baru masuk: [sambungan..] per langkah.
const DENYUT = [['sensorSt', 'kameraPi'], ['stPi'], ['piBroker'], ['brokerJp']];

// Bagian yang diberi label penunjuk di tata letak lebar: titik tunjuknya.
const TUNJUK = {
  sensorAir: [15, 0],
  konveyor: [130, 14],
  kamera: [62, 0],
  motor: [60, 2],
  panel: [56, 6],
  motorSeparator: [40, 1],
};
const TUNJUK_KHUSUS = { sedang: { konveyor: [230, 14], kamera: [90, 0], motor: [90, 4] } };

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

function hiasan(id, g, posisi, z = 1) {
  return new Hiasan({ id, z, position: { x: posisi[0], y: posisi[1] }, size: g.size, attrs: g.attrs });
}

function bagian(id, g, posisi) {
  return new Bagian({ id, z: 3, komponen: id, position: { x: posisi[0], y: posisi[1] }, size: g.size, attrs: util.merge({}, g.attrs, { root: { title: '' } }) });
}

function kartu(id, k, posisi, sub) {
  const { width: w, height: h } = k.size;
  return new Kartu({
    id,
    z: 3,
    komponen: id,
    position: { x: posisi[0], y: posisi[1] },
    size: k.size,
    attrs: {
      ikon: { d: IKON_KARTU[id], transform: k.chip ? `translate(${w / 2} 21) scale(0.8)` : `translate(32 ${h / 2})` },
      judul: { text: k.judul, ...(k.chip ? { x: 'calc(w/2)', y: 'calc(h - 22)', textAnchor: 'middle', fontSize: 13 } : {}) },
      sub: { text: sub ?? k.sub, ...(k.chip ? { x: 'calc(w/2)', y: 'calc(h - 9)', textAnchor: 'middle', fontSize: 11 } : {}) },
      lencana: { transform: `translate(${w - 2} 2)` },
      ...(k.chip
        ? {
            ikonLatar: { x: 'calc(w/2 - 15)', y: 7, width: 30, height: 26, rx: 7, ry: 7 },
            pin: { d: `M 12 -1 H ${w - 12} M 12 ${h + 1} H ${w / 2 - 14} M ${w / 2 + 14} ${h + 1} H ${w - 12}` },
          }
        : {}),
    },
  });
}

function bangun(graph, varian, nama, idBagian) {
  const tata = TATA[varian][nama];
  const [x0, y0, p] = tata.konveyor;
  const ada = new Set(idBagian);
  const sel = [];

  // Latar: pipa mesin giling, kaki rangka, box elektronik.
  const [gx, gy, gw, gh] = tata.giling;
  sel.push(hiasan('giling', gambarGiling(gw, gh), [gx, gy]));
  sel.push(hiasan('rangka', gambarRangka(p - 60, tata.lantai - (y0 + 13)), [x0 + 25, y0 + 13]));
  const [bx, by, bw, bh] = tata.box;
  sel.push(hiasan('box', gambarBox(bw, bh, nama === 'lebar' ? by - (y0 + 13) : 0, tata.judulBox), [bx, by]));

  // Mesin dan sensor.
  sel.push(bagian('konveyor', gambarKonveyor(p), [x0 - 27, y0 - 27]));
  const [kx, kw] = tata.kamera;
  sel.push(bagian('kamera', gambarKamera(kw), [kx, y0 - 13 - 2 - 88]));
  sel.push(
    varian === 'sedang'
      ? bagian('motor', GAMBAR.motorSedang, [x0 + p - 14, y0 + 42])
      : bagian('motor', GAMBAR.motorKecil, [x0 + p + 16, y0 - 16])
  );
  for (const id of ['karung', 'sensorAir', 'separator', 'motorSeparator', 'panel']) {
    if (ada.has(id)) sel.push(bagian(id, GAMBAR[id], tata.posisi[id]));
  }

  // Kartu: chip di box elektronik, catu daya, jalur data.
  for (const [id, k] of Object.entries(KARTU)) {
    if (!ada.has(id)) continue;
    const ukuran = UKURAN_KHUSUS[varian]?.[id];
    sel.push(kartu(id, ukuran ? { ...k, size: ukuran } : k, tata.posisi[id], SUB_KHUSUS[varian]?.[id]));
  }

  // Label penunjuk (lebar saja). Lebarnya diatur terapkan() sesuai teks.
  const tagIds = Object.keys(tata.tag ?? {}).filter((id) => ada.has(id));
  for (const id of tagIds) {
    const [tx, ty] = tata.tag[id];
    sel.push(new Tag({ id: `tag-${id}`, z: 5, komponen: id, position: { x: tx, y: ty }, size: { width: 120, height: 46 } }));
  }

  const jumpover = { name: 'jumpover', args: { size: 6, radius: 8, jump: 'arc' } };
  const ujung = (id, [dx, dy]) => ({ id, anchor: { name: 'topLeft', args: { dx, dy } }, connectionPoint: { name: 'anchor' } });
  // Ujung pipa giling dan kabel kamera ikut ukuran gambarnya.
  const dinamis = { berasGiling: { sumber: [gw - 12, gh] }, kameraPi: { sumber: [kw / 2, 88] } };
  const links = SAMBUNGAN[varian].map(([id, jenis, sumber, jSumber, target, jTarget, label, posLabel]) => {
    const ubah = { ...dinamis[id], ...tata.jangkar?.[id] };
    const tampilLabel = label && !tata.tanpaLabel?.includes(id);
    return new Aliran({
      id,
      jenis,
      source: ujung(sumber, ubah.sumber ?? jSumber),
      target: ujung(target, ubah.target ?? jTarget),
      vertices: (tata.aliran[id] ?? []).map(([x, y]) => ({ x, y })),
      connector: jumpover,
      attrs: { garis: GAYA_ALIRAN[jenis] },
      labels: tampilLabel ? [{ attrs: { labelTeks: { text: label } }, position: posLabel ?? { distance: 0.5 } }] : [],
    });
  });
  for (const id of tagIds) {
    const [dx, dy] = TUNJUK_KHUSUS[varian]?.[id] ?? TUNJUK[id];
    links.push(
      new Aliran({
        id: `tunjuk-${id}`,
        jenis: 'tunjuk',
        z: 4,
        source: { id: `tag-${id}` },
        target: ujung(id, [dx, dy]),
        attrs: { garis: GAYA_ALIRAN.tunjuk },
      })
    );
  }

  graph.resetCells([...sel, ...links]);
}

// Mewarnai bagian dan sambungan sesuai status terbaru.
function terapkan(graph, kembaran) {
  const { bagian: semua, aliran, varian } = kembaran;
  for (const b of Object.values(semua)) {
    const el = graph.getCell(b.id);
    if (!el) continue;
    const nada = NADA[b.nada] ?? NADA.abu;
    const dipantau = b.kode !== 'tidak_dipantau';
    const garis = el.get('type') === 'jp.Kartu' ? 'latar' : 'bentuk';
    el.attr({
      root: { title: `${b.nama}: ${b.label}` },
      [garis]: { stroke: nada.garis, strokeDasharray: dipantau ? null : '5 4', strokeWidth: b.nada === 'merah' || b.nada === 'kuning' ? 2.75 : 2 },
      lencanaBulat: { fill: nada.lencana, 'data-denyut': b.nada === 'merah' ? 'ya' : null },
      lencanaIkon: { d: nada.d, stroke: nada.ikon },
    });
    const tag = graph.getCell(`tag-${b.id}`);
    if (tag) {
      const nilai = nilaiTag(b);
      const lebar = Math.ceil(
        Math.max(26 + lebarTeks(b.nama, `700 13.5px ${FONT}`), 13 + lebarTeks(nilai, `400 12px ${FONT}`)) + 14
      );
      tag.resize(lebar, 46);
      tag.attr({ titik: { fill: nada.lencana }, nama: { text: b.nama }, nilai: { text: nilai }, root: { title: `${b.nama}: ${b.alasan}` } });
    }
  }

  // Karung: tinggi isi beras dan teks batch; butir sampel di belt dan separator.
  const batch = semua.karung?.kode === 'bekerja';
  const level = batch ? 0.6 : 0.1;
  const y = 30 + (1 - level) * 110;
  graph.getCell('karung')?.attr({
    isi: { d: `M 7 ${y} H 133 L 132 134 Q 132 146 118 146 H 22 Q 8 146 8 134 Z` },
    subteks: { text: batch ? semua.karung.alasan.match(/Batch #\d+/)?.[0] ?? 'Sedang digiling' : 'Tidak ada batch' },
  });
  graph.getCell('konveyor')?.attr('aksen', { display: batch ? null : 'none', 'data-beras': batch ? 'aktif' : null });
  graph.getCell('separator')?.attr('isi/display', batch ? null : 'none');

  const rusak = (id) => semua[id]?.kode === 'rusak';
  for (const [id, jenis, sumber, , target] of SAMBUNGAN[varian]) {
    const link = graph.getCell(id);
    if (!link) continue;
    const gaya = GAYA_ALIRAN[jenis];
    // Jalur terganggu bila pengirimnya rusak, atau penerimanya bagian alat.
    // Masalah di JejakPangan (mis. pencatatan blockchain gagal) bukan tanda
    // jalur dari broker putus.
    const putus = jenis === 'data' && (rusak(sumber) || (rusak(target) && target !== 'jejakpangan'));
    // Semua atribut ditulis lengkap: attr() menggabungkan, jadi gaya "putus"
    // dari muatan sebelumnya harus ditimpa, bukan dibiarkan.
    const mengalir = jenis === 'data' && !putus && aliran.data === 'aktif';
    link.attr({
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
    const view = cell?.findView(paper);
    if (!view) continue;
    const selector = cell.get('type') !== 'jp.Bagian' ? 'latar' : cell.attr('tepi/d') ? 'tepi' : 'bentuk';
    // Di dalam view sel itu sendiri (bukan layer belakang): chip di box
    // elektronik akan tertutup latar box bila sorotannya di belakang.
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
// `varian` tetap selama komponen hidup: PanelKembaran memasang ulang komponen
// ini (key) saat opsi rancangan diganti.

export default function DiagramAlat({ varian, kembaran, terpilih, onPilih }) {
  const wadahRef = useRef(null);
  const jointRef = useRef(null);
  const onPilihRef = useRef(onPilih);
  const terpilihRef = useRef(terpilih);
  const sampelRef = useRef(undefined);

  useEffect(() => {
    onPilihRef.current = onPilih;
    terpilihRef.current = terpilih;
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
    let tata = null;
    const paskan = () => {
      const lebar = wadah.clientWidth;
      const j = jointRef.current;
      if (!lebar || !j?.kembaran) return;
      const baru = lebar >= BATAS_LEBAR ? 'lebar' : 'sempit';
      if (baru !== tata) {
        tata = baru;
        bangun(graph, varian, baru, Object.keys(j.kembaran.bagian));
        terapkan(graph, j.kembaran);
        sorot(paper, graph, terpilihRef.current, 'pilih', W.amber);
      }
      const area = paper.getContentArea();
      const skala = Math.min(1, (lebar - PAD * 2) / area.width);
      paper.setDimensions(lebar, Math.ceil(area.height * skala + PAD * 2));
      paper.transformToFitContent({ padding: PAD, maxScale: 1, horizontalAlign: 'middle', verticalAlign: 'middle' });
    };
    paper.unfreeze();
    jointRef.current = { paper, graph, paskan, kembaran: null };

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
  }, [varian]);

  useEffect(() => {
    const j = jointRef.current;
    if (!j || !kembaran) return;
    j.kembaran = kembaran;
    if (j.graph.getCells().length) terapkan(j.graph, kembaran);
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
