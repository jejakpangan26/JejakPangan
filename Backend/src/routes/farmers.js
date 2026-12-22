import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { parseOrThrow } from '../lib/validate.js';
import { paginationSchema, toOffset, buildMeta } from '../lib/pagination.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ambilFarmer, bentukFarmer, buatFarmer, daftarFarmer, ubahFarmer } from '../services/farmers.js';

export const farmersRouter = Router();

// Data petani berisi nama dan kontak orang sungguhan: hanya Admin Pabrik (yang
// mendatanya) dan Admin Sistem yang boleh membaca. PRD v1.2 F-02.
const AKSES = requireRole('mill_operator', 'admin');

const lokasi = z
  .object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  })
  .nullable();

const skemaBuat = z.object({
  farmerName: z.string().trim().min(1, 'Nama petani wajib diisi').max(255),
  contact: z.string().regex(/^0\d{8,14}$/, 'Nomor HP harus diawali 0, 9-15 digit').nullable().optional(),
  consentRecorded: z.boolean().default(false),
  fieldLocation: lokasi.optional(),
  regionCode: z.string().max(20).nullable().optional(),
  villageName: z.string().max(100).nullable().optional(),
});

const skemaUbah = skemaBuat
  .extend({ consentRecorded: z.boolean().optional(), isActive: z.boolean().optional() })
  .partial();

const skemaCari = z.object({
  q: z.string().max(100).optional(),
  includeInactive: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});

farmersRouter.post('/farmers', requireAuth, AKSES, async (req, res) => {
  const data = parseOrThrow(skemaBuat, req.body);
  const farmer = await buatFarmer(data, req.user);
  return ok(res, bentukFarmer(farmer), `Petani terdaftar dengan ID ${farmer.farmer_id}`, 201);
});

farmersRouter.get('/farmers', requireAuth, AKSES, async (req, res) => {
  const page = parseOrThrow(paginationSchema, req.query);
  const filter = parseOrThrow(skemaCari, req.query);
  const { rows, total } = await daftarFarmer(filter, toOffset(page), req.user);
  return ok(res, { items: rows.map(bentukFarmer), meta: buildMeta(page, total) });
});

farmersRouter.get('/farmers/:farmerId', requireAuth, AKSES, async (req, res) => {
  return ok(res, bentukFarmer(await ambilFarmer(req.params.farmerId, req.user)));
});

farmersRouter.patch('/farmers/:farmerId', requireAuth, AKSES, async (req, res) => {
  const data = parseOrThrow(skemaUbah, req.body);
  return ok(res, bentukFarmer(await ubahFarmer(req.params.farmerId, data, req.user)), 'Data petani diperbarui');
});
