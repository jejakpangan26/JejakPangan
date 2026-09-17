import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { badRequest } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import { paginationSchema, toOffset, buildMeta } from '../lib/pagination.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query, withTransaction } from '../db/pool.js';
import { ipfs } from '../services/ipfs/index.js';
import * as svc from '../services/batches.js';

export const batchesRouter = Router();

// Varietas dikunci sebagai enum sesuai PRD F-01. Form Frontend saat ini masih
// input teks bebas -- daftar ini yang harus dipakai untuk mengisi dropdown-nya,
// dan tersedia lewat GET /api/v1/metrics/varieties.
export const VARIETAS = ['IR64', 'Ciherang', 'Pandan Wangi', 'Rojolele', 'Mentik Wangi', 'Lainnya'];

const tanggalHariIni = () => new Date().toISOString().slice(0, 10);

const skemaBuatBatch = z.object({
  farmerName: z.string().trim().min(1, 'Nama petani wajib diisi').max(255, 'Nama maksimal 255 karakter'),
  riceVariety: z.enum(VARIETAS, { message: `Varietas harus salah satu dari: ${VARIETAS.join(', ')}` }),
  harvestDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal panen harus format YYYY-MM-DD')
    .refine((d) => d <= tanggalHariIni(), 'Tanggal panen tidak boleh di masa depan')
    .refine((d) => {
      // PRD F-01: tidak boleh lebih dari 30 hari ke belakang, untuk mencegah
      // backdating batch lama supaya terlihat baru.
      const batas = new Date();
      batas.setDate(batas.getDate() - 30);
      return d >= batas.toISOString().slice(0, 10);
    }, 'Tanggal panen tidak boleh lebih dari 30 hari yang lalu'),
  weightKg: z.coerce
    .number()
    .min(1, 'Berat minimal 1 kg')
    .max(5000, 'Berat maksimal 5.000 kg per batch'),
  // Lokasi dikirim sebagai dua angka terpisah, bukan satu string "lat, lng".
  // Backend tidak semestinya mengurai format tampilan.
  locationLat: z.coerce.number().min(-90).max(90).nullable().optional(),
  locationLng: z.coerce.number().min(-180).max(180).nullable().optional(),
  notes: z.string().max(500, 'Catatan maksimal 500 karakter').nullable().optional(),
  millName: z.string().max(255).nullable().optional(),
  partnerBatchNo: z.string().max(100).nullable().optional(),
});

const skemaFilter = z.object({
  status: z.enum(['pending', 'milling', 'hashed', 'on_chain', 'in_transit', 'delivered', 'rejected']).optional(),
  riceVariety: z.string().optional(),
  dariTanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sampaiTanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const skemaTerima = z.object({
  condition: z.enum(['Baik', 'Cukup', 'Rusak'], { message: 'Kondisi harus Baik, Cukup, atau Rusak' }),
  notes: z.string().max(500).nullable().optional(),
  photoCid: z.string().max(128).nullable().optional(),
});

export const ALASAN_TOLAK = [
  'Beras berbau tidak normal / apek',
  'Ditemukan kutu atau kontaminan',
  'Berat tidak sesuai yang tertera',
  'Kemasan rusak / QR Code tidak terbaca',
  'Kondisi lainnya',
];

const skemaTolak = z
  .object({
    reason: z.enum(ALASAN_TOLAK, { message: `Alasan harus salah satu dari: ${ALASAN_TOLAK.join(' | ')}` }),
    notes: z.string().max(500).nullable().optional(),
    photoCid: z.string().max(128).nullable().optional(),
  })
  .refine((d) => d.reason !== 'Kondisi lainnya' || (d.notes && d.notes.trim().length > 0), {
    message: 'Kalau memilih "Kondisi lainnya", catatan wajib diisi',
    path: ['notes'],
  });

function bentukBatch(b) {
  return {
    batchId: b.batch_id,
    farmerName: b.farmer_name,
    riceVariety: b.rice_variety,
    harvestDate: b.harvest_date,
    weightKg: Number(b.weight_kg),
    locationLat: b.location_lat === null ? null : Number(b.location_lat),
    locationLng: b.location_lng === null ? null : Number(b.location_lng),
    ipfsCid: b.ipfs_cid,
    status: b.status,
    statusLabel: svc.LABEL_STATUS[b.status] ?? b.status,
    grade: b.grade,
    gradingRulesetVersion: b.grading_ruleset_version,
    dataHash: b.data_hash,
    hashVersion: b.hash_version,
    txHash: b.tx_hash,
    iotDataFlag: b.iot_data_flag,
    notes: b.notes,
    millName: b.mill_name,
    partnerBatchNo: b.partner_batch_no,
    millingStartedAt: b.milling_started_at,
    millingFinishedAt: b.milling_finished_at,
    createdAt: b.created_at,
    updatedAt: b.updated_at,
    // Frontend tidak perlu tahu aturan transisi status; cukup baca ini untuk
    // menentukan tombol mana yang ditampilkan.
    aksiTersedia: svc.TRANSISI[b.status] ?? [],
  };
}

// ─── F-01 ──────────────────────────────────────────────────────────────
batchesRouter.post('/batches', requireAuth, requireRole('farmer'), async (req, res) => {
  const data = parseOrThrow(skemaBuatBatch, req.body);
  const batch = await svc.buatBatch(data, req.user);
  return ok(res, bentukBatch(batch), 'Batch berhasil dibuat', 201);
});

batchesRouter.get('/batches', requireAuth, async (req, res) => {
  const page = parseOrThrow(paginationSchema, req.query);
  const filter = parseOrThrow(skemaFilter, req.query);

  // Petani hanya melihat batch miliknya; admin melihat semua. Pembatasan ini
  // dipaksakan di server, bukan diserahkan ke Frontend.
  const scope = req.user.role === 'admin' ? {} : { farmerId: req.user.id };

  const { rows, total } = await svc.daftarBatch({ ...filter, ...scope }, toOffset(page));
  return ok(res, { items: rows.map(bentukBatch), meta: buildMeta(page, total) });
});

batchesRouter.get('/batches/:id', requireAuth, async (req, res) => {
  const batch = await svc.ambilBatch(req.params.id);
  if (req.user.role !== 'admin' && req.user.role !== 'distributor') {
    svc.pastikanPemilik(batch, req.user);
  }
  const riwayat = await svc.riwayatBatch(req.params.id);
  return ok(res, { ...bentukBatch(batch), riwayat });
});

// ─── F-02: unggah foto ke IPFS ─────────────────────────────────────────
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
});

const FORMAT_DITERIMA = ['image/jpeg', 'image/png', 'image/webp'];

batchesRouter.post(
  '/batches/:id/photos',
  requireAuth,
  requireRole('farmer'),
  upload.array('photos', 5),
  async (req, res) => {
    const batch = await svc.ambilBatch(req.params.id);
    svc.pastikanPemilik(batch, req.user);

    const files = req.files ?? [];
    if (files.length === 0) {
      throw badRequest('Tidak ada foto yang dikirim. Gunakan field "photos" (multipart/form-data).');
    }

    const salahFormat = files.filter((f) => !FORMAT_DITERIMA.includes(f.mimetype));
    if (salahFormat.length > 0) {
      throw badRequest(
        'Ada foto dengan format yang tidak didukung',
        salahFormat.map((f) => ({ field: f.originalname, message: `Format ${f.mimetype} tidak didukung. Gunakan JPG, PNG, atau WEBP.` }))
      );
    }

    const { rows: sudahAda } = await query(`SELECT count(*)::int AS n FROM batch_photos WHERE batch_id=$1`, [req.params.id]);
    if (sudahAda[0].n + files.length > 5) {
      throw badRequest(`Maksimal 5 foto per batch. Saat ini sudah ada ${sudahAda[0].n}.`);
    }

    const hasil = [];
    for (const [i, f] of files.entries()) {
      const pinned = await ipfs.pinFile(f.buffer, { filename: f.originalname, mimeType: f.mimetype });
      hasil.push({
        cid: pinned.cid,
        url: ipfs.gatewayUrl(pinned.cid, `${req.protocol}://${req.get('host')}`),
        filename: f.originalname,
        sizeBytes: pinned.size,
        simulated: pinned.simulated === true,
        position: sudahAda[0].n + i,
      });
    }

    await withTransaction(async (c) => {
      for (const h of hasil) {
        await c.query(
          `INSERT INTO batch_photos (batch_id, ipfs_cid, position, mime_type, size_bytes)
           VALUES ($1,$2,$3,$4,$5) ON CONFLICT (batch_id, ipfs_cid) DO NOTHING`,
          [req.params.id, h.cid, h.position, files[0].mimetype, h.sizeBytes]
        );
      }
      // Foto pertama jadi foto utama yang ikut masuk hash blockchain.
      if (!batch.ipfs_cid) {
        await c.query(`UPDATE batches SET ipfs_cid=$2, updated_at=now() WHERE batch_id=$1`, [req.params.id, hasil[0].cid]);
      }
    });

    return ok(res, { photos: hasil, ipfsMode: ipfs.mode }, `${hasil.length} foto berhasil diunggah`, 201);
  }
);

batchesRouter.get('/batches/:id/photos', requireAuth, async (req, res) => {
  const { rows } = await query(
    `SELECT ipfs_cid, position, mime_type, size_bytes, created_at
       FROM batch_photos WHERE batch_id=$1 ORDER BY position`,
    [req.params.id]
  );
  const base = `${req.protocol}://${req.get('host')}`;
  return ok(
    res,
    rows.map((r) => ({
      cid: r.ipfs_cid,
      url: ipfs.gatewayUrl(r.ipfs_cid, base),
      position: r.position,
      mimeType: r.mime_type,
      sizeBytes: r.size_bytes,
      createdAt: r.created_at,
    }))
  );
});

// ─── Penanda giling (butir no.09) ──────────────────────────────────────
batchesRouter.post('/batches/:id/milling/start', requireAuth, requireRole('farmer'), async (req, res) => {
  const batch = await svc.mulaiGiling(req.params.id, req.user);
  return ok(res, bentukBatch(batch), 'Penggilingan dimulai. Data sensor akan dicatat otomatis.');
});

batchesRouter.post('/batches/:id/milling/finish', requireAuth, requireRole('farmer'), async (req, res) => {
  const { batch, grading, metrics } = await svc.selesaiGiling(req.params.id, req.user);
  return ok(
    res,
    { ...bentukBatch(batch), grading, metrics: Object.values(metrics) },
    'Penggilingan selesai. Hash batch sudah dihitung dan siap dikunci ke blockchain.'
  );
});

// ─── F-03 ──────────────────────────────────────────────────────────────
batchesRouter.post('/batches/:id/commit', requireAuth, requireRole('farmer'), async (req, res) => {
  const { batch, chain: hasil } = await svc.commitBatch(req.params.id, req.user);
  return ok(
    res,
    { ...bentukBatch(batch), chain: hasil },
    hasil.simulated
      ? 'Batch dikunci dalam MODE SIMULASI — belum tercatat di blockchain sungguhan.'
      : 'Batch berhasil dikunci ke blockchain.'
  );
});

batchesRouter.get('/batches/:id/tx', requireAuth, async (req, res) => {
  const batch = await svc.ambilBatch(req.params.id);
  const { chain } = await import('../services/chain/index.js');
  const dariRantai = await chain.verifyBatch(req.params.id);
  return ok(res, {
    batchId: batch.batch_id,
    txHash: batch.tx_hash,
    status: batch.status,
    onChain: dariRantai.exists,
    network: dariRantai.simulated ? 'simulated' : 'polygon',
    simulated: dariRantai.simulated === true,
  });
});

// ─── F-06 & F-10 ───────────────────────────────────────────────────────
batchesRouter.post('/batches/:id/accept', requireAuth, requireRole('distributor'), async (req, res) => {
  const data = parseOrThrow(skemaTerima, req.body);
  const { batch, chain: hasil } = await svc.terimaBatch(req.params.id, data, req.user);
  return ok(res, { ...bentukBatch(batch), chain: hasil }, 'Penerimaan batch dikonfirmasi.');
});

batchesRouter.post('/batches/:id/reject', requireAuth, requireRole('distributor'), async (req, res) => {
  const data = parseOrThrow(skemaTolak, req.body);
  const { batch, chain: hasil } = await svc.tolakBatch(req.params.id, data, req.user);
  return ok(res, { ...bentukBatch(batch), chain: hasil }, 'Batch ditolak. Petani akan diberi tahu beserta alasannya.');
});

export { bentukBatch };
