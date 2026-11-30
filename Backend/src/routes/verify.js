import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { conflict, notFound } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import { baseUrl } from '../lib/upload.js';
import { verifikasiBatch } from '../services/verify.js';
import { ambilBatch, STATUS_TERCATAT } from '../services/batches.js';
import { qrPng, qrSvg } from '../services/qr.js';

export const verifyRouter = Router();

// F-05 — PUBLIK. Tanpa login, tanpa instalasi aplikasi, tanpa meminta data
// pribadi konsumen. :batchId adalah tokenId yang tercetak di QR; UUID lama
// tetap diterima supaya QR uji coba sebelumnya tidak mati.
verifyRouter.get('/verify/:batchId', async (req, res) => {
  const hasil = await verifikasiBatch(req.params.batchId, {
    baseUrl: baseUrl(req),
    userAgent: req.get('user-agent'),
  });

  // Jangan di-cache klien maupun proxy: status verifikasi harus mencerminkan
  // keadaan saat ini.
  res.set('Cache-Control', 'no-store');

  return ok(res, hasil, hasil.badge.label);
});

// F-04 — QR label kemasan. Publik: isinya hanya URL verifikasi yang memang
// untuk dibagikan, dan <img src> di Frontend tidak bisa mengirim token.
const skemaQr = z.object({
  format: z.enum(['png', 'svg']).default('png'),
  // PRD F-04: ukuran cetak minimal 2 x 2 cm.
  sizeCm: z.coerce.number().min(2).max(10).default(3),
  download: z.enum(['true', 'false']).optional(),
});

verifyRouter.get('/qr/:tokenId', async (req, res) => {
  const { format, sizeCm, download } = parseOrThrow(skemaQr, req.query);
  if (!/^[1-9]\d{0,17}$/.test(req.params.tokenId)) throw notFound('QR tidak ditemukan');

  const batch = await ambilBatch(req.params.tokenId);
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
    const { svg, version } = await qrSvg(batch.token_id);
    res.set('X-QR-Version', String(version));
    return res.type('image/svg+xml').send(svg);
  }

  const { buffer, version } = await qrPng(batch.token_id, { sizeCm });
  res.set('X-QR-Version', String(version));
  return res.type('image/png').send(buffer);
});
