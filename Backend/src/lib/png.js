import { crc32, deflateSync, inflateSync } from 'node:zlib';

// Pembaca dan penulis PNG minimal, tanpa dependensi. Pembacanya untuk
// menyisipkan logo ke PDF (lib/pdf.js) dan ke QR (services/qr.js). Hanya mendukung yang dipakai aset kita: 8 bit per kanal, RGB
// atau RGBA, tanpa interlace. Hasilnya kanal warna dan kanal alfa terpisah,
// karena PDF menyimpan transparansi sebagai gambar abu-abu tersendiri (SMask).

const TANDA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** @returns {{ lebar: number, tinggi: number, rgb: Buffer, alfa: Buffer | null }} */
export function bacaPng(buf) {
  if (!buf.subarray(0, 8).equals(TANDA)) throw new Error('Bukan berkas PNG');
  let lebar = 0;
  let tinggi = 0;
  let jenisWarna = -1;
  const idat = [];
  for (let pos = 8; pos < buf.length; ) {
    const panjang = buf.readUInt32BE(pos);
    const jenis = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + panjang);
    if (jenis === 'IHDR') {
      lebar = data.readUInt32BE(0);
      tinggi = data.readUInt32BE(4);
      jenisWarna = data[9];
      if (data[8] !== 8 || data[12] !== 0 || ![2, 6].includes(jenisWarna)) {
        throw new Error('PNG harus 8 bit RGB/RGBA tanpa interlace');
      }
    } else if (jenis === 'IDAT') idat.push(data);
    else if (jenis === 'IEND') break;
    pos += 12 + panjang;
  }

  const bpp = jenisWarna === 6 ? 4 : 3;
  const baris = lebar * bpp;
  const mentah = inflateSync(Buffer.concat(idat));
  const piksel = Buffer.alloc(tinggi * baris);
  for (let y = 0; y < tinggi; y += 1) {
    const filter = mentah[y * (baris + 1)];
    const src = y * (baris + 1) + 1;
    const dst = y * baris;
    for (let i = 0; i < baris; i += 1) {
      const a = i >= bpp ? piksel[dst + i - bpp] : 0;
      const b = y > 0 ? piksel[dst - baris + i] : 0;
      const c = i >= bpp && y > 0 ? piksel[dst - baris + i - bpp] : 0;
      const x = mentah[src + i];
      let v;
      if (filter === 0) v = x;
      else if (filter === 1) v = x + a;
      else if (filter === 2) v = x + b;
      else if (filter === 3) v = x + ((a + b) >> 1);
      else if (filter === 4) v = x + paeth(a, b, c);
      else throw new Error(`Filter PNG ${filter} tidak dikenal`);
      piksel[dst + i] = v & 0xff;
    }
  }

  if (bpp === 3) return { lebar, tinggi, rgb: piksel, alfa: null };
  const rgb = Buffer.alloc(lebar * tinggi * 3);
  const alfa = Buffer.alloc(lebar * tinggi);
  for (let p = 0; p < lebar * tinggi; p += 1) {
    rgb[p * 3] = piksel[p * 4];
    rgb[p * 3 + 1] = piksel[p * 4 + 1];
    rgb[p * 3 + 2] = piksel[p * 4 + 2];
    alfa[p] = piksel[p * 4 + 3];
  }
  return { lebar, tinggi, rgb, alfa };
}

function chunk(jenis, data) {
  const kepala = Buffer.alloc(8);
  kepala.writeUInt32BE(data.length, 0);
  kepala.write(jenis, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([kepala.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([kepala, data, crc]);
}

/** Menulis PNG 8 bit RGB tanpa interlace dari piksel RGB mentah. */
export function tulisPng({ lebar, tinggi, rgb }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lebar, 0);
  ihdr.writeUInt32BE(tinggi, 4);
  ihdr[8] = 8; // bit per kanal
  ihdr[9] = 2; // RGB
  const baris = lebar * 3;
  const mentah = Buffer.alloc(tinggi * (baris + 1));
  for (let y = 0; y < tinggi; y += 1) {
    // byte filter 0 (tanpa filter) di awal tiap baris
    rgb.copy(mentah, y * (baris + 1) + 1, y * baris, (y + 1) * baris);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(mentah, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
