import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { ok, fail } from '../lib/response.js';
import { conflict } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import { baseUrl } from '../lib/upload.js';
import { verifikasiKode, verifikasiNomor } from '../services/verify.js';
import { ambilBatchDariKode, STATUS_TERCATAT } from '../services/batches.js';
import { qrPng, qrSvg } from '../services/qr.js';

export const verifyRouter = Router();

// Menahan pengambilan data massal. Longgar untuk konsumen: satu halaman hanya
// memanggil sekali, dan banyak HP bisa berbagi satu IP operator seluler.
const pembatasVerifikasi = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => fail(res, 429, 'TOO_MANY_ATTEMPTS', 'Terlalu banyak pengecekan dari jaringan ini. Coba lagi 1 menit lagi.'),
});

// Jangan di-cache klien maupun proxy: status verifikasi harus mencerminkan
// keadaan saat ini.
const kirimVerifikasi = (res, hasil) => ok(res.set('Cache-Control', 'no-store'), hasil, hasil.badge.label);

// F-05 — PUBLIK. Tanpa login, tanpa instalasi aplikasi, tanpa meminta data
// pribadi konsumen. :kode adalah kode acak yang tercetak di QR kemasan.
verifyRouter.get('/verify/kode/:kode', pembatasVerifikasi, async (req, res) =>
  kirimVerifikasi(res, await verifikasiKode(req.params.kode, { baseUrl: baseUrl(req), userAgent: req.get('user-agent') }))
);

// Per nomor batch (QR yang tercetak sebelum 28 Des 2026, atau diketik manual):
// hanya status, karena nomornya berurutan.
verifyRouter.get('/verify/:batchId', pembatasVerifikasi, async (req, res) => kirimVerifikasi(res, await verifikasiNomor(req.params.batchId)));

// F-04 — QR label kemasan. Tanpa login karena <img src> di Frontend tidak bisa
// mengirim token, tapi alamatnya memakai kode acak: lewat nomor batch, siapa
// pun bisa mengambil gambar QR lalu membaca kodenya.
const skemaQr = z.object({
  format: z.enum(['png', 'svg']).default('png'),
  // PRD F-04: ukuran cetak minimal 2 x 2 cm.
  sizeCm: z.coerce.number().min(2).max(10).default(3),
  download: z.enum(['true', 'false']).optional(),
});

verifyRouter.get('/qr/:kode', async (req, res) => {
  const { format, sizeCm, download } = parseOrThrow(skemaQr, req.query);
  const batch = await ambilBatchDariKode(req.params.kode);
  if (batch.status === 'burned') {
    throw conflict(`Batch #${batch.token_id} sudah di-burn. QR-nya tidak berlaku lagi.`);
  }
  // PRD F-04: QR hanya untuk batch yang hash-nya sudah di blockchain.
  if (!STATUS_TERCATAT.includes(batch.status)) {
    throw conflict(`Batch #${batch.token_id} belum tercatat di blockchain, QR belum bisa dibuat.`);
  }

  const nama = `jejakpangan-batch-${batch.token_id}.${format}`;
  if (download === 'true') res.set('Content-Disposition', `attachment; filename="${nama}"`);
  res.set('Cache-Control', 'public, max-age=86400');

  if (format === 'svg') {
    const { svg, version } = await qrSvg(batch.kode_verifikasi);
    res.set('X-QR-Version', String(version));
    return res.type('image/svg+xml').send(svg);
  }

  const { buffer, version } = await qrPng(batch.kode_verifikasi, { sizeCm });
  res.set('X-QR-Version', String(version));
  return res.type('image/png').send(buffer);
});
