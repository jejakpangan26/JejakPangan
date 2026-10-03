import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { parseOrThrow } from '../lib/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { cariWilayah } from '../services/wilayah.js';

export const geoRouter = Router();

const skemaTitik = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

// Nama wilayah untuk kartu lokasi sawah (L08 dan layar lain yang menampilkan
// koordinat). Wajib login supaya kuota Nominatim tidak dipakai pihak luar.
geoRouter.get('/geo/wilayah', requireAuth, async (req, res) => {
  const { lat, lng } = parseOrThrow(skemaTitik, req.query, 'Koordinat tidak valid');
  return ok(res, await cariWilayah(lat, lng));
});
