import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { badRequest, conflict } from '../lib/errors.js';
import { parseOrThrow } from '../lib/validate.js';
import { paginationSchema, toOffset, buildMeta } from '../lib/pagination.js';
import { addDays, todayJakarta } from '../lib/dates.js';
import { baseUrl, MAKS_BYTE_PER_BATCH, MAKS_FOTO_PER_BATCH, periksaFoto, unggahFoto } from '../lib/upload.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query, withTransaction } from '../db/pool.js';
import { ipfs } from '../services/ipfs/index.js';
import { chain } from '../services/chain/index.js';
import * as svc from '../services/batches.js';
import { cancelBatch, hapusBatchUji, inputQuality, registerBatch, requestFinish } from '../services/milling.js';
import { JENIS_GILING, JENIS_GILING_KEYS, MESIN } from '../services/mesin.js';
import { commitBatch } from '../services/commit.js';
import { burnBatch } from '../services/burn.js';
import { acceptBatch, rejectBatch, ALASAN_TOLAK, KONDISI_TERIMA } from '../services/handoff.js';
import { BATAS_STANDAR, QUALITY_PARAMS, QUALITY_CLASS_LABEL, SAMPLE_PARAM } from '../services/quality.js';

export const batchesRouter = Router();

const OPERATOR = ['mill_operator', 'admin'];

// Varietas dikunci sebagai enum sesuai PRD F-01.
export const VARIETAS = ['IR64', 'Ciherang', 'Pandan Wangi', 'Rojolele', 'Mentik Wangi', 'Lainnya'];

// Angka opsional dari form: string kosong berarti 'tidak diisi', bukan 0.
// z.coerce.number() mengubah '' menjadi 0 -- untuk koordinat, itu berarti
// lokasi sawah tercatat di Teluk Guinea.
const angkaOpsional = (schema) => z.preprocess((v) => (v === '' ? null : v), schema.nullable().optional());

const tanggalPanen = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal panen harus format YYYY-MM-DD')
  // Tanggal dibandingkan dalam WIB, bukan UTC -- lihat lib/dates.js.
  .refine((d) => d <= todayJakarta(), 'Tanggal panen tidak boleh di masa depan')
  // PRD F-01: maksimal 30 hari ke belakang, mencegah backdating.
  .refine((d) => d >= addDays(todayJakarta(), -30), 'Tanggal panen tidak boleh lebih dari 30 hari yang lalu');

const skemaDaftar = z.object({
  // Mesin giling dipilih sendiri oleh Admin Pabrik (services/mesin.js); tanpa
  // nilai bawaan, supaya batch tidak diam-diam masuk mesin yang salah.
  millingType: z.enum(JENIS_GILING_KEYS, {
    message: 'Pilih mesin giling: dengan pemutihan atau tanpa pemutihan',
  }),
  farmerId: z.string().regex(/^PTN-[0-9A-Z]{8}$/, 'farmerId tidak valid (contoh: PTN-7K2M9QXA)'),
  riceVariety: z.enum(VARIETAS, { message: `Varietas harus salah satu dari: ${VARIETAS.join(', ')}` }),
  harvestDate: tanggalPanen,
  weightKg: z.coerce.number().min(1, 'Berat minimal 1 kg').max(5000, 'Berat maksimal 5.000 kg per batch'),
  // Ukuran satu kemasan; jumlah kemasan (amount token ERC-1155) dihitung dari
  // berat akhir setelah giling. Isi unitCount kalau jumlahnya sudah pasti.
  packageSizeKg: z.coerce.number().positive('Ukuran kemasan harus lebih dari 0').max(100, 'Ukuran kemasan maksimal 100 kg'),
  unitCount: angkaOpsional(z.coerce.number().int().min(1).max(100_000)),
  locationLat: angkaOpsional(z.coerce.number().min(-90).max(90)),
  locationLng: angkaOpsional(z.coerce.number().min(-180).max(180)),
  notes: z.string().max(500, 'Catatan maksimal 500 karakter').nullable().optional(),
  millName: z.string().max(255).nullable().optional(),
  partnerBatchNo: z.string().max(100).nullable().optional(),
  // Batch uji: lihat lib/batchUji.js. Hanya boolean asli, supaya teks "false"
  // tidak terbaca sebagai true.
  isTest: z.boolean().optional(),
});

const STATUS = ['draft', 'queued', 'milling', 'iot_complete', 'on_chain_minted', 'distributed', 'rejected', 'burned'];

const skemaFilter = z.object({
  status: z.enum(STATUS).optional(),
  riceVariety: z.string().optional(),
  millingType: z.enum(JENIS_GILING_KEYS).optional(),
  farmerId: z.string().max(20).optional(),
  dariTanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sampaiTanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  q: z.string().max(100).optional(),
  isTest: z.enum(['true', 'false']).optional(),
});

const skemaMutu = z
  .object({
    ...Object.fromEntries(QUALITY_PARAMS.map((p) => [p.key, angkaOpsional(z.coerce.number())])),
    [SAMPLE_PARAM.key]: angkaOpsional(
      z.coerce
        .number()
        .int('Jumlah butir harus bilangan bulat')
        .min(1, 'Jumlah butir minimal 1')
        .max(1_000_000, 'Jumlah butir maksimal 1.000.000')
    ),
  })
  .strict()
  .transform((o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)))
  .refine((o) => Object.keys(o).length > 0, 'Isi minimal satu parameter mutu');

const skemaBatal = z.object({ reason: z.string().trim().min(3, 'Alasan pembatalan wajib diisi').max(500) });

const skemaBurn = z.object({
  reason: z.string().trim().min(3, 'Alasan burn wajib diisi').max(500),
  // Nomor batch diketik ulang oleh admin sebagai konfirmasi (services/burn.js).
  confirmTokenId: z.coerce.number({ message: 'Ketik nomor batch untuk konfirmasi' }).int().positive(),
});

const cidOpsional = z.string().regex(/^[a-zA-Z0-9]{10,128}$/, 'CID foto tidak valid').nullable().optional();

const skemaTerima = z.object({
  condition: z.enum(KONDISI_TERIMA, { message: `Kondisi harus ${KONDISI_TERIMA.join(', ')}` }),
  notes: z.string().max(500).nullable().optional(),
  photoCid: cidOpsional,
});

const skemaTolak = z
  .object({
    reason: z.enum(ALASAN_TOLAK, { message: `Alasan harus salah satu dari: ${ALASAN_TOLAK.join(' | ')}` }),
    notes: z.string().max(500).nullable().optional(),
    photoCid: cidOpsional,
  })
  .refine((d) => d.reason !== 'Kondisi lainnya' || (d.notes && d.notes.trim().length > 0), {
    message: 'Kalau memilih "Kondisi lainnya", catatan wajib diisi',
    path: ['notes'],
  });

async function detail(req, batch) {
  const [farmer, photos, riwayat, posisi] = await Promise.all([
    svc.ambilFarmerUntuk(batch),
    svc.ambilFoto(batch.batch_id),
    svc.riwayatBatch(batch.batch_id),
    svc.posisiAntrean(batch),
  ]);
  return {
    ...svc.bentukBatch(batch, { role: req.user.role, farmer, photos, queuePosition: posisi, baseUrl: baseUrl(req) }),
    history: riwayat,
  };
}

// ─── Referensi untuk dropdown Frontend ─────────────────────────────────
batchesRouter.get('/reference', (_req, res) =>
  ok(res, {
    varieties: VARIETAS,
    rejectReasons: ALASAN_TOLAK,
    receiptConditions: KONDISI_TERIMA,
    // graded=false: ditampilkan dan bisa diisi, tapi bukan syarat kelas mutu.
    qualityParams: [
      ...QUALITY_PARAMS.map(({ key, label, unit, decimals }) => ({
        key,
        label,
        unit,
        decimals,
        graded: true,
        // Batas SNI 6128:2020 paling longgar (Medium II) dan batas tingkat di bawahnya.
        standard: BATAS_STANDAR[key],
      })),
      { key: SAMPLE_PARAM.key, label: SAMPLE_PARAM.label, unit: SAMPLE_PARAM.unit, decimals: SAMPLE_PARAM.decimals, graded: false },
    ],
    qualityClasses: Object.entries(QUALITY_CLASS_LABEL).map(([value, label]) => ({ value, label })),
    // Pilihan mesin di form daftar batch; jenis beras mengikuti mesinnya.
    machines: MESIN.map((m) => ({
      id: m.id,
      label: m.label,
      millingType: m.millingType,
      millingTypeLabel: JENIS_GILING[m.millingType].label,
      gradedBySni: JENIS_GILING[m.millingType].dinilaiSni,
    })),
    statuses: STATUS.map((s) => ({ value: s, label: svc.LABEL_STATUS[s] })),
  })
);

// ─── F-01: Admin Pabrik mendaftarkan batch -> antrean giling ───────────
batchesRouter.post('/batches', requireAuth, requireRole(...OPERATOR), async (req, res) => {
  const data = parseOrThrow(skemaDaftar, req.body);
  const { batch, started } = await registerBatch(data, req.user);
  return ok(
    res,
    { ...(await detail(req, batch)), started },
    started
      ? `Batch ${svc.labelBatch(batch)} dijalankan. Mulai giling sekarang.`
      : `Mesin sedang menggiling batch lain. Batch ${svc.labelBatch(batch)} masuk antrean.`,
    201
  );
});

batchesRouter.get('/batches', requireAuth, async (req, res) => {
  const page = parseOrThrow(paginationSchema, req.query);
  const filter = parseOrThrow(skemaFilter, req.query);
  const { items, total } = await svc.daftarBatch(filter, toOffset(page), req.user);
  const base = baseUrl(req);
  return ok(res, {
    items: items.map(({ row, farmer }) => svc.bentukBatch(row, { role: req.user.role, farmer, baseUrl: base })),
    meta: buildMeta(page, total),
  });
});

// :id menerima UUID atau tokenId (angka dari QR).
batchesRouter.get('/batches/:id', requireAuth, async (req, res) => {
  const batch = await svc.ambilBatch(req.params.id);
  svc.pastikanBolehLihat(batch, req.user);
  return ok(res, await detail(req, batch));
});

// ─── F-02: foto kemasan ke IPFS ────────────────────────────────────────
batchesRouter.post(
  '/batches/:id/photos',
  requireAuth,
  requireRole(...OPERATOR),
  unggahFoto.array('photos', MAKS_FOTO_PER_BATCH),
  async (req, res) => {
    const batch = await svc.ambilBatch(req.params.id);
    svc.pastikanBolehLihat(batch, req.user);
    // Foto ikut masuk metadata IPFS yang dikunci on-chain, jadi harus diunggah
    // sebelum batch dicatat.
    if (!['queued', 'milling', 'iot_complete'].includes(batch.status) || batch.metadata_cid) {
      throw conflict('Foto hanya bisa ditambahkan sebelum batch dicatat ke blockchain.');
    }

    const foto = periksaFoto(req.files);
    const { rows: ada } = await query(
      `SELECT count(*)::int AS n, coalesce(sum(size_bytes), 0)::bigint AS total FROM batch_photos WHERE batch_id = $1`,
      [batch.batch_id]
    );
    if (ada[0].n + foto.length > MAKS_FOTO_PER_BATCH) {
      throw badRequest(`Maksimal ${MAKS_FOTO_PER_BATCH} foto per batch. Saat ini sudah ada ${ada[0].n}.`);
    }
    const ukuranBaru = foto.reduce((a, f) => a + f.file.size, 0);
    if (Number(ada[0].total) + ukuranBaru > MAKS_BYTE_PER_BATCH) {
      throw badRequest('Total ukuran foto per batch maksimal 20 MB');
    }

    const hasil = [];
    for (const [i, { file, mimeType }] of foto.entries()) {
      const pinned = await ipfs.pinFile(file.buffer, { filename: file.originalname, mimeType, uploadedBy: req.user.id });
      hasil.push({ cid: pinned.cid, mimeType, sizeBytes: file.size, position: ada[0].n + i, simulated: pinned.simulated === true });
    }

    await withTransaction(async (c) => {
      for (const h of hasil) {
        await c.query(
          `INSERT INTO batch_photos (batch_id, ipfs_cid, position, mime_type, size_bytes)
           VALUES ($1,$2,$3,$4,$5) ON CONFLICT (batch_id, ipfs_cid) DO NOTHING`,
          [batch.batch_id, h.cid, h.position, h.mimeType, h.sizeBytes]
        );
      }
    });

    const base = baseUrl(req);
    return ok(
      res,
      { photos: hasil.map((h) => ({ ...h, url: ipfs.gatewayUrl(h.cid, base) })), ipfsMode: ipfs.mode },
      `${hasil.length} foto berhasil diunggah`,
      201
    );
  }
);

batchesRouter.get('/batches/:id/photos', requireAuth, async (req, res) => {
  const batch = await svc.ambilBatch(req.params.id);
  svc.pastikanBolehLihat(batch, req.user);
  const rows = await svc.ambilFoto(batch.batch_id);
  const base = baseUrl(req);
  return ok(
    res,
    rows.map((r) => ({ cid: r.ipfs_cid, url: ipfs.gatewayUrl(r.ipfs_cid, base), position: r.position, mimeType: r.mime_type, sizeBytes: r.size_bytes }))
  );
});

// ─── Penggilingan ──────────────────────────────────────────────────────
function bentukFinalisasi(f) {
  return {
    finalized: f.finalized,
    outcome: f.outcome ?? null,
    waitingFor: f.finalized ? null : f.reason,
    missingParams: f.missing ?? [],
  };
}

// Aksi operator hanya untuk batch milik operator itu (admin: semua).
async function pastikanMilik(req) {
  svc.pastikanBolehLihat(await svc.ambilBatch(req.params.id), req.user);
}

batchesRouter.post('/batches/:id/milling/finish', requireAuth, requireRole(...OPERATOR), async (req, res) => {
  await pastikanMilik(req);
  const f = await requestFinish(req.params.id, req.user);
  const batch = await svc.ambilBatch(req.params.id);
  let pesan = 'Permintaan selesai giling diterima. Menunggu hasil akhir dari IoT.';
  if (f.finalized) {
    pesan = batch.is_test
      ? 'Penggilingan selesai. Batch uji tidak dicatat ke blockchain.'
      : 'Penggilingan selesai. Hasil uji mutu sedang dicatat ke blockchain.';
  }
  return ok(res, { ...(await detail(req, batch)), finalization: bentukFinalisasi(f) }, pesan);
});

// Input manual QA untuk parameter yang tidak dikirim RiceGrader (mis. benda
// asing), dan butir beras yang diuji bila IoT tidak mengirimnya.
batchesRouter.patch('/batches/:id/quality', requireAuth, requireRole(...OPERATOR), async (req, res) => {
  const params = parseOrThrow(skemaMutu, req.body);
  await pastikanMilik(req);
  const f = await inputQuality(req.params.id, params, req.user);
  const batch = await svc.ambilBatch(req.params.id);
  return ok(res, { ...(await detail(req, batch)), finalization: bentukFinalisasi(f) }, 'Parameter mutu disimpan.');
});

batchesRouter.post('/batches/:id/cancel', requireAuth, requireRole(...OPERATOR), async (req, res) => {
  const { reason } = parseOrThrow(skemaBatal, req.body);
  await pastikanMilik(req);
  const batch = await cancelBatch(req.params.id, reason, req.user);
  return ok(res, await detail(req, batch), `Batch ${svc.labelBatch(batch)} dibatalkan.`);
});

// Menghapus batch uji beserta data ikutannya. Batch biasa selalu ditolak (409).
batchesRouter.delete('/batches/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const batch = await hapusBatchUji(req.params.id, req.user);
  return ok(res, { batchId: batch.batch_id, tokenId: Number(batch.token_id) }, `Batch uji #${batch.token_id} dihapus.`);
});

// ─── F-03: catat ke blockchain (manual / coba ulang) ───────────────────
// Dalam alur normal ini terjadi otomatis setelah uji mutu selesai.
batchesRouter.post('/batches/:id/commit', requireAuth, requireRole(...OPERATOR), async (req, res) => {
  await pastikanMilik(req);
  const { batch, chain: hasil } = await commitBatch(req.params.id, { actorId: req.user.id, trigger: 'manual' });
  return ok(
    res,
    { ...(await detail(req, batch)), chainResult: hasil },
    hasil.simulated
      ? 'Batch dikunci dalam MODE SIMULASI — belum tercatat di blockchain sungguhan.'
      : 'Batch berhasil dicatat ke blockchain.'
  );
});

// Burn: membatalkan permanen batch yang sudah tercatat on-chain tapi belum
// diterima distributor, misalnya batch uji gladi. Hanya Admin Sistem.
batchesRouter.post('/batches/:id/burn', requireAuth, requireRole('admin'), async (req, res) => {
  const { reason, confirmTokenId } = parseOrThrow(skemaBurn, req.body);
  const { batch, chain: hasil } = await burnBatch(req.params.id, { reason, confirmTokenId, actorId: req.user.id });
  return ok(
    res,
    { ...(await detail(req, batch)), chainResult: hasil },
    hasil.simulated
      ? `Batch #${batch.token_id} di-burn dalam MODE SIMULASI.`
      : `Batch #${batch.token_id} di-burn. Token sudah dikirim ke alamat mati dan batch tidak berlaku lagi.`
  );
});

batchesRouter.get('/batches/:id/tx', requireAuth, async (req, res) => {
  const batch = await svc.ambilBatch(req.params.id);
  svc.pastikanBolehLihat(batch, req.user);
  const dariRantai = await chain.verifyBatch(batch.token_id);
  const status = batch.tx_hash ? await chain.getTxStatus(batch.tx_hash) : null;
  return ok(res, {
    batchId: batch.batch_id,
    tokenId: Number(batch.token_id),
    status: batch.status,
    txHash: batch.tx_hash,
    txStatus: status,
    explorerUrl: chain.explorerTxUrl(batch.tx_hash),
    onChain: dariRantai.exists,
    onChainHash: dariRantai.hash,
    network: chain.describe().network,
    simulated: chain.mode === 'simulated',
  });
});

// ─── F-06 & F-10: distributor menerima atau menolak ────────────────────
batchesRouter.post('/batches/:id/accept', requireAuth, requireRole('distributor'), async (req, res) => {
  const data = parseOrThrow(skemaTerima, req.body);
  const { batch, chain: hasil } = await acceptBatch(req.params.id, data, req.user);
  return ok(res, { ...(await detail(req, batch)), chainResult: hasil }, 'Penerimaan batch dikonfirmasi dan tercatat.');
});

batchesRouter.post('/batches/:id/reject', requireAuth, requireRole('distributor'), async (req, res) => {
  const data = parseOrThrow(skemaTolak, req.body);
  const { batch, chain: hasil } = await rejectBatch(req.params.id, data, req.user);
  return ok(res, { ...(await detail(req, batch)), chainResult: hasil }, 'Batch ditolak dan penolakan tercatat di blockchain.');
});
