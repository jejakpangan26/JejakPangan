// Isi dan ukuran label kemasan (D12). Dipakai bersama oleh lembar cetak
// (components/pabrik/detail/BagianLain.jsx) dan unduhan PNG
// (services/labelPng.js), supaya keduanya selalu sama.
import { formatDate, formatWeight } from './format';
import { jenisBatch, LABEL_PENDEK } from './mesin';

export const LABEL_MM = { lebar: 90, tinggi: 50, tepi: 3, qr: 38 };
export const DPI = 300;

export function mmKePx(mm, dpi = DPI) {
  return Math.round((mm / 25.4) * dpi);
}

export function ptKePx(pt, dpi = DPI) {
  return Math.round((pt / 72) * dpi);
}

export function isiLabel(batch) {
  return {
    varietas: batch?.riceVariety ?? '-',
    jenis: LABEL_PENDEK[jenisBatch(batch)] ?? '',
    berat: formatWeight(batch?.packageSizeKg),
    panen: formatDate(batch?.harvestDate),
    catatan: `Pindai untuk cek asal beras · ID #${batch?.tokenId ?? '-'}`,
  };
}

export function namaBerkasLabel(batch) {
  return `label-jejakpangan-${batch?.tokenId ?? 'batch'}.png`;
}

// ── PNG 300 dpi ────────────────────────────────────────────────────────
// canvas.toBlob tidak menyimpan resolusi, sehingga percetakan membacanya
// sebagai 72/96 dpi dan labelnya tercetak kebesaran. Potongan "pHYs"
// disisipkan setelah IHDR supaya ukuran fisiknya tetap 90 x 50 mm.

const TABEL_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABEL_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Salinan PNG dengan potongan pHYs (dpi) setelah IHDR. Potongan pHYs lama dibuang. */
export function sisipkanDpi(png, dpi = DPI) {
  const data = png instanceof Uint8Array ? png : new Uint8Array(png);
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const potongan = [];
  let i = 8; // tanda tangan PNG
  while (i < data.length) {
    const panjang = dv.getUint32(i);
    const jenis = String.fromCharCode(...data.subarray(i + 4, i + 8));
    const akhir = i + 12 + panjang;
    if (jenis !== 'pHYs') potongan.push({ jenis, bytes: data.subarray(i, akhir) });
    i = akhir;
  }

  const ppm = Math.round(dpi / 0.0254);
  const phys = new Uint8Array(21);
  const pv = new DataView(phys.buffer);
  pv.setUint32(0, 9);
  phys.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  pv.setUint32(8, ppm);
  pv.setUint32(12, ppm);
  phys[16] = 1; // satuan: meter
  pv.setUint32(17, crc32(phys.subarray(4, 17)));

  const bagian = [data.subarray(0, 8)];
  for (const p of potongan) {
    bagian.push(p.bytes);
    if (p.jenis === 'IHDR') bagian.push(phys);
  }
  const hasil = new Uint8Array(bagian.reduce((n, b) => n + b.length, 0));
  let o = 0;
  for (const b of bagian) {
    hasil.set(b, o);
    o += b.length;
  }
  return hasil;
}

/** dpi dari potongan pHYs, atau null bila tidak ada. Untuk pengujian. */
export function bacaDpi(png) {
  const data = png instanceof Uint8Array ? png : new Uint8Array(png);
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let i = 8;
  while (i < data.length) {
    const panjang = dv.getUint32(i);
    const jenis = String.fromCharCode(...data.subarray(i + 4, i + 8));
    if (jenis === 'pHYs') return Math.round(dv.getUint32(i + 8) * 0.0254);
    i += 12 + panjang;
  }
  return null;
}
