import { crc32 } from 'node:zlib';
import QRCode from 'qrcode';
import { verifyUrl } from './batches.js';

// QR Code label kemasan (PRD v1.2 F-04):
//   - isi: <PUBLIC_VERIFY_BASE_URL>/v/<kode acak 16 karakter>
//   - error correction M, maksimal versi 4
//   - PNG 300 dpi untuk cetak, SVG untuk web
//
// Kode 16 karakter, bukan UUID: URL-nya 42 byte. Dengan UUID menjadi 62 byte,
// tepat di batas QR versi 4-M, dan lewat batas begitu domainnya lebih panjang. QR versi lebih tinggi
// punya modul lebih kecil dan lebih sulit terbaca di label 2 x 2 cm.

export const DPI = 300;
const OPSI = { errorCorrectionLevel: 'M', margin: 4 };

export function qrVersion(text) {
  return QRCode.create(text, { errorCorrectionLevel: 'M' }).version;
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

export async function qrPng(kode, { sizeCm = 3 } = {}) {
  const text = verifyUrl(kode);
  const width = Math.round((sizeCm / 2.54) * DPI);
  const png = await QRCode.toBuffer(text, { ...OPSI, type: 'png', width });
  return { buffer: withDpi(png), text, version: qrVersion(text), widthPx: width };
}

export async function qrSvg(kode) {
  const text = verifyUrl(kode);
  const svg = await QRCode.toString(text, { ...OPSI, type: 'svg' });
  return { svg, text, version: qrVersion(text) };
}
