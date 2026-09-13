import { Router } from 'express';
import { ok } from '../lib/response.js';
import { verifikasiBatch } from '../services/verify.js';

export const verifyRouter = Router();

// F-05 — PUBLIK. Tanpa login, tanpa instalasi aplikasi, tanpa meminta data
// pribadi konsumen. Ini satu-satunya endpoint yang dipanggil dari halaman
// hasil scan QR.
verifyRouter.get('/verify/:batchId', async (req, res) => {
  const hasil = await verifikasiBatch(req.params.batchId, {
    baseUrl: `${req.protocol}://${req.get('host')}`,
    userAgent: req.get('user-agent'),
  });

  // Jangan di-cache di sisi klien maupun proxy: status verifikasi harus
  // mencerminkan keadaan saat ini, bukan keadaan lima menit lalu.
  res.set('Cache-Control', 'no-store');

  return ok(res, hasil, hasil.verified ? 'Batch terverifikasi' : 'Batch belum terverifikasi');
});
