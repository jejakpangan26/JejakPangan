import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import QRCode from 'qrcode';
import { bacaPng, tulisPng } from '../lib/png.js';
import { verifyUrl } from './batches.js';

// QR Code label kemasan (PRD v1.2 F-04):
//   - isi: <PUBLIC_VERIFY_BASE_URL>/v/<kode acak 16 karakter>
//   - error correction Q, maksimal versi 4
//   - logo JejakPangan di tengah
//   - PNG 300 dpi untuk cetak, SVG untuk web
//
// Kode 16 karakter, bukan UUID: URL-nya 42 byte, muat di versi 4-Q (46 byte).
// QR versi lebih tinggi punya modul lebih kecil dan lebih sulit terbaca di
// label 2 x 2 cm.
//
// Logo: modul di tengah dikosongkan (bukan ditimpa gambar) seluas kira-kira
// 5% simbol, lalu logo digambar di lubang itu. Data yang hilang dipulihkan
// error correction Q (sampai ~25% codeword per blok), jadi QR tetap terbaca.
// Lubangnya selalu di tengah: jauh dari finder, timing, dan alignment pattern.
//
// Logo tidak membuat QR mustahil disalin -- gambar apa pun bisa difoto ulang.
// Yang tidak bisa dipalsukan adalah isinya: kode 16 karakter acak yang hanya
// diterbitkan server untuk batch yang sudah tercatat di blockchain, dan halaman
// verifikasi yang mencocokkan ulang hash dengan data on-chain.

export const DPI = 300;
const ECC = 'Q';
const MARGIN = 4; // quiet zone, dalam modul
const TINTA = '#000000';
const LATAR = '#ffffff';

export function qrVersion(text) {
  return QRCode.create(text, { errorCorrectionLevel: ECC }).version;
}

let logo;
function ambilLogo() {
  if (!logo) {
    const buf = readFileSync(new URL('../assets/logo-jejakpangan.png', import.meta.url));
    logo = { ...bacaPng(buf), dataUri: `data:image/png;base64,${buf.toString('base64')}` };
  }
  return logo;
}

/**
 * Matriks QR dengan lubang logo di tengah. Semua ukuran dalam modul, dihitung
 * dari tepi gambar (sudah termasuk quiet zone).
 */
export function susunQr(text) {
  const { modules, version } = QRCode.create(text, { errorCorrectionLevel: ECC });
  const n = modules.size;
  // Sisi lubang ganjil supaya pas di tengah (n selalu ganjil): 7 modul untuk versi 4.
  const lubang = Math.max(5, Math.round(n * 0.22) | 1);
  const awal = (n - lubang) / 2;
  const diLubang = (r, c) => r >= awal && r < awal + lubang && c >= awal && c < awal + lubang;
  const gelap = (r, c) => modules.data[r * n + c] === 1 && !diLubang(r, c);

  // Logo dalam kotak lubang dengan jeda 0,75 modul ke modul terdekat, rasio aslinya dijaga.
  const { lebar, tinggi } = ambilLogo();
  const kotak = lubang - 1.5;
  const skala = kotak / Math.max(lebar, tinggi);
  const lw = lebar * skala;
  const lh = tinggi * skala;
  const pusat = MARGIN + n / 2;
  return {
    version,
    n,
    total: n + 2 * MARGIN,
    gelap,
    logo: { x: pusat - lw / 2, y: pusat - lh / 2, w: lw, h: lh },
  };
}

/**
 * Menyisipkan chunk pHYs (resolusi fisik) setelah IHDR. Tanpa chunk ini PNG
 * tidak punya DPI, dan aplikasi cetak menebak ukurannya sendiri -- label yang
 * seharusnya 3 cm bisa tercetak 8 cm atau 1 cm.
 */
export function withDpi(png, dpi = DPI) {
  const ppm = Math.round(dpi / 0.0254);
  const data = Buffer.alloc(9);
  data.writeUInt32BE(ppm, 0);
  data.writeUInt32BE(ppm, 4);
  data.writeUInt8(1, 8); // satuan: meter

  const type = Buffer.from('pHYs', 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([type, data])) >>> 0, 0);

  // Signature PNG (8 byte) + chunk IHDR (4 panjang + 4 tipe + 13 data + 4 CRC).
  const akhirIhdr = 8 + 25;
  return Buffer.concat([png.subarray(0, akhirIhdr), len, type, data, crc, png.subarray(akhirIhdr)]);
}

/** Logo ditempel di atas latar putih; tiap piksel tujuan = rata-rata piksel sumber yang tertutupinya. */
function tempelLogo(rgb, lebarGambar, kotakPx) {
  const src = ambilLogo();
  const x0 = Math.round(kotakPx.x);
  const y0 = Math.round(kotakPx.y);
  const w = Math.round(kotakPx.w);
  const h = Math.round(kotakPx.h);
  const fx = src.lebar / w;
  const fy = src.tinggi / h;
  for (let ty = 0; ty < h; ty += 1) {
    const sy0 = Math.floor(ty * fy);
    const sy1 = Math.max(sy0 + 1, Math.floor((ty + 1) * fy));
    for (let tx = 0; tx < w; tx += 1) {
      const sx0 = Math.floor(tx * fx);
      const sx1 = Math.max(sx0 + 1, Math.floor((tx + 1) * fx));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let jumlah = 0;
      for (let sy = sy0; sy < sy1; sy += 1) {
        for (let sx = sx0; sx < sx1; sx += 1) {
          const p = sy * src.lebar + sx;
          const al = src.alfa ? src.alfa[p] : 255;
          r += src.rgb[p * 3] * al;
          g += src.rgb[p * 3 + 1] * al;
          b += src.rgb[p * 3 + 2] * al;
          a += al;
          jumlah += 1;
        }
      }
      const sisa = 255 - a / jumlah; // bagian latar putih yang masih terlihat
      const d = ((y0 + ty) * lebarGambar + (x0 + tx)) * 3;
      rgb[d] = Math.round(r / (255 * jumlah) + sisa);
      rgb[d + 1] = Math.round(g / (255 * jumlah) + sisa);
      rgb[d + 2] = Math.round(b / (255 * jumlah) + sisa);
    }
  }
}

export async function qrPng(kode, { sizeCm = 3 } = {}) {
  const text = verifyUrl(kode);
  const width = Math.round((sizeCm / 2.54) * DPI);
  const qr = susunQr(text);
  const skala = width / qr.total;

  const rgb = Buffer.alloc(width * width * 3, 0xff);
  for (let py = 0; py < width; py += 1) {
    const r = Math.floor(py / skala) - MARGIN;
    if (r < 0 || r >= qr.n) continue;
    for (let px = 0; px < width; px += 1) {
      const c = Math.floor(px / skala) - MARGIN;
      if (c >= 0 && c < qr.n && qr.gelap(r, c)) rgb.fill(0, (py * width + px) * 3, (py * width + px) * 3 + 3);
    }
  }
  const { x, y, w, h } = qr.logo;
  tempelLogo(rgb, width, { x: x * skala, y: y * skala, w: w * skala, h: h * skala });

  const png = tulisPng({ lebar: width, tinggi: width, rgb });
  return { buffer: withDpi(png), text, version: qr.version, widthPx: width };
}

export async function qrSvg(kode) {
  const text = verifyUrl(kode);
  const qr = susunQr(text);

  // Modul gelap yang berurutan dalam satu baris digabung menjadi satu persegi panjang.
  let d = '';
  for (let r = 0; r < qr.n; r += 1) {
    for (let c = 0; c < qr.n; c += 1) {
      if (!qr.gelap(r, c)) continue;
      let akhir = c;
      while (akhir + 1 < qr.n && qr.gelap(r, akhir + 1)) akhir += 1;
      d += `M${c + MARGIN} ${r + MARGIN}h${akhir - c + 1}v1h-${akhir - c + 1}z`;
      c = akhir;
    }
  }
  const angka = (v) => Number(v.toFixed(3));
  const { x, y, w, h } = qr.logo;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qr.total} ${qr.total}" role="img">` +
    `<title>QR verifikasi JejakPangan</title>` +
    `<rect width="${qr.total}" height="${qr.total}" fill="${LATAR}"/>` +
    `<path fill="${TINTA}" shape-rendering="crispEdges" d="${d}"/>` +
    `<image href="${ambilLogo().dataUri}" x="${angka(x)}" y="${angka(y)}" width="${angka(w)}" height="${angka(h)}"/>` +
    `</svg>`;
  return { svg, text, version: qr.version };
}
