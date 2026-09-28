import multer from 'multer';
import { badRequest } from './errors.js';

// PRD F-02: JPG/PNG/WEBP, maksimal 5 MB per foto, 5 foto per batch, total 20 MB.
export const MAKS_BYTE_PER_FOTO = 5 * 1024 * 1024;
export const MAKS_FOTO_PER_BATCH = 5;
export const MAKS_BYTE_PER_BATCH = 20 * 1024 * 1024;

export const unggahFoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAKS_BYTE_PER_FOTO, files: MAKS_FOTO_PER_BATCH },
});

// Tipe file ditentukan dari isi (magic bytes), bukan dari Content-Type yang
// dikirim klien -- yang terakhir bisa diisi apa saja.
function tipeDariIsi(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/** Memastikan semua file adalah foto yang diterima; mengembalikan tipe aslinya. */
export function periksaFoto(files) {
  if (!files || files.length === 0) {
    throw badRequest('Tidak ada foto yang dikirim. Gunakan multipart/form-data dengan field "photos".');
  }
  const salah = [];
  const hasil = files.map((f) => {
    const tipe = tipeDariIsi(f.buffer);
    if (!tipe) salah.push({ field: f.originalname, message: 'Bukan foto JPG, PNG, atau WEBP' });
    return { file: f, mimeType: tipe };
  });
  if (salah.length > 0) throw badRequest('Ada file yang bukan foto yang didukung', salah);
  return hasil;
}

export const baseUrl = (req) => `${req.protocol}://${req.get('host')}`;
