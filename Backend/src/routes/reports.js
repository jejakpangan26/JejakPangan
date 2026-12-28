import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { parseOrThrow } from '../lib/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query } from '../db/pool.js';
import { tulisCsv } from '../lib/csv.js';
import { pdfLaporanBulanan, pdfLaporanPenolakan } from '../services/laporanPdf.js';

export const reportsRouter = Router();

const STATUS = ['draft', 'queued', 'milling', 'iot_complete', 'on_chain_minted', 'distributed', 'rejected'];
const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

function kirimCsv(res, nama, header, baris) {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${nama}"`);
  return res.send(tulisCsv(header, baris));
}

function kirimPdf(res, nama, isi) {
  res.set('Content-Type', 'application/pdf');
  res.set('Content-Disposition', `attachment; filename="${nama}"`);
  return res.send(isi);
}

// Data milik batch yang di-burn dan batch uji tidak ikut dihitung di mana pun:
// tidak di jumlah batch, pindaian, alert, maupun hasil IoT.
const DIHITUNG = (alias) =>
  `NOT EXISTS (SELECT 1 FROM batches bb WHERE bb.batch_id = ${alias}.batch_id AND (bb.status = 'burned' OR bb.is_test))`;

// Ringkasan untuk panel utama dashboard admin (F-09).
reportsRouter.get('/reports/summary', requireAuth, requireRole('admin'), async (_req, res) => {
  const [status, penolakan, scan, anomali, iot, pendaftaran] = await Promise.all([
    query(`SELECT status, count(*)::int AS n FROM batches WHERE NOT is_test GROUP BY status`),
    query(`SELECT rejection_source, count(*)::int AS n FROM batches WHERE status = 'rejected' AND NOT is_test
            GROUP BY rejection_source`),
    query(`
      SELECT
        count(*) FILTER (WHERE (scanned_at AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date)::int     AS hari_ini,
        count(*) FILTER (WHERE (scanned_at AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date - 1)::int AS kemarin,
        count(*) FILTER (WHERE verified)::int AS terverifikasi,
        count(DISTINCT batch_id)::int         AS batch_pernah_discan,
        count(*)::int                         AS total
      FROM scan_logs s
      WHERE ${DIHITUNG('s')}`),
    query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE acknowledged_at IS NULL)::int AS belum
             FROM alerts a WHERE ${DIHITUNG('a')}`),
    query(`SELECT (SELECT count(*)::int FROM iot_readings r WHERE ${DIHITUNG('r')}) AS readings,
                  (SELECT count(*)::int FROM iot_results r WHERE ${DIHITUNG('r')}) AS results`),
    query(`SELECT count(*)::int AS menunggu FROM users WHERE status = 'pending'`),
  ]);

  const perStatus = Object.fromEntries(status.rows.map((r) => [r.status, r.n]));
  const perPenolakan = Object.fromEntries(penolakan.rows.map((r) => [r.rejection_source ?? 'unknown', r.n]));

  return ok(res, {
    batch: {
      total: status.rows.filter((r) => r.status !== 'burned').reduce((a, r) => a + r.n, 0),
      // Hanya informasi untuk admin; batch ini tidak termasuk total di atas.
      burned: perStatus.burned ?? 0,
      // Semua status selalu muncul walau nol, supaya kartu di dashboard tidak
      // hilang-timbul tergantung isi data.
      byStatus: Object.fromEntries(STATUS.map((s) => [camel(s), perStatus[s] ?? 0])),
      rejectedBy: {
        quality: perPenolakan.quality ?? 0,
        distributor: perPenolakan.distributor ?? 0,
        cancelled: perPenolakan.cancelled ?? 0,
      },
    },
    scan: {
      today: scan.rows[0].hari_ini,
      yesterday: scan.rows[0].kemarin,
      total: scan.rows[0].total,
      verified: scan.rows[0].terverifikasi,
      batchesScanned: scan.rows[0].batch_pernah_discan,
    },
    alerts: { total: anomali.rows[0].total, unacknowledged: anomali.rows[0].belum },
    iot: { totalReadings: iot.rows[0].readings, totalResults: iot.rows[0].results },
    // Pendaftaran mandiri Admin Pabrik yang menunggu persetujuan.
    registrations: { pending: pendaftaran.rows[0].menunggu },
  });
});

const skemaBulan = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month harus format YYYY-MM').optional(),
  format: z.enum(['json', 'csv', 'pdf']).default('json'),
});

const bulanIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' }).format(new Date());

// F-11: laporan bulanan batch. ?format=csv langsung bisa dibuka di Excel,
// ?format=pdf untuk dicetak atau dibagikan.
reportsRouter.get('/reports/monthly', requireAuth, requireRole('admin'), async (req, res) => {
  const { month = bulanIni(), format } = parseOrThrow(skemaBulan, req.query);

  const { rows } = await query(
    `SELECT b.token_id, b.batch_id, b.farmer_id, f.village_name, b.rice_variety, b.harvest_date,
            b.weight_kg, b.final_weight_kg, b.unit_count, b.quality_class, b.milling_type, b.status, b.rejection_source,
            b.tx_hash, b.iot_data_flag, b.created_at,
            (SELECT count(*)::int FROM scan_logs s WHERE s.batch_id = b.batch_id) AS jumlah_scan
       FROM batches b LEFT JOIN farmers f ON f.farmer_id = b.farmer_id
      WHERE to_char(b.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') = $1
        AND b.status <> 'burned' AND NOT b.is_test
      ORDER BY b.created_at DESC, b.token_id DESC`,
    [month]
  );

  if (format === 'csv') {
    return kirimCsv(
      res,
      `jejakpangan-batch-${month}.csv`,
      ['token_id', 'batch_id', 'farmer_id', 'desa', 'varietas', 'tanggal_panen', 'berat_input_kg', 'berat_akhir_kg',
       'jumlah_kemasan', 'kelas_mutu', 'jenis_giling', 'status', 'ditolak_oleh', 'tx_hash', 'data_iot', 'jumlah_scan', 'dibuat'],
      rows.map((r) => [r.token_id, r.batch_id, r.farmer_id, r.village_name, r.rice_variety, r.harvest_date, r.weight_kg,
        r.final_weight_kg, r.unit_count, r.quality_class, r.milling_type, r.status, r.rejection_source, r.tx_hash, r.iot_data_flag,
        r.jumlah_scan, r.created_at?.toISOString?.() ?? r.created_at])
    );
  }

  if (format === 'pdf') {
    return kirimPdf(res, `jejakpangan-batch-${month}.pdf`, pdfLaporanBulanan({ month, rows }));
  }

  return ok(res, {
    month,
    total: rows.length,
    items: rows.map((r) => ({
      tokenId: Number(r.token_id),
      batchId: r.batch_id,
      farmerId: r.farmer_id,
      villageName: r.village_name,
      riceVariety: r.rice_variety,
      harvestDate: r.harvest_date,
      weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
      finalWeightKg: r.final_weight_kg === null ? null : Number(r.final_weight_kg),
      unitCount: r.unit_count,
      qualityClass: r.quality_class,
      millingType: r.milling_type,
      status: r.status,
      rejectionSource: r.rejection_source,
      txHash: r.tx_hash,
      iotDataFlag: r.iot_data_flag,
      scanCount: r.jumlah_scan,
      createdAt: r.created_at,
    })),
  });
});

// F-11: laporan penolakan (mutu, distributor, pembatalan).
reportsRouter.get('/reports/rejections', requireAuth, requireRole('admin'), async (req, res) => {
  const { month = bulanIni(), format } = parseOrThrow(skemaBulan, req.query);
  const { rows } = await query(
    `SELECT b.token_id, b.batch_id, b.rice_variety, b.rejection_source, b.rejection_reason, b.quality_class, b.milling_type,
            e.created_at AS ditolak_pada, u.name AS oleh
       FROM batches b
       LEFT JOIN LATERAL (
         SELECT created_at, actor_id FROM batch_events
          WHERE batch_id = b.batch_id AND event_type IN ('rejected','cancelled')
          ORDER BY created_at DESC LIMIT 1) e ON TRUE
       LEFT JOIN users u ON u.id = e.actor_id
      WHERE b.status = 'rejected' AND NOT b.is_test
        AND to_char(coalesce(e.created_at, b.updated_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM') = $1
      ORDER BY coalesce(e.created_at, b.updated_at) DESC, b.token_id DESC`,
    [month]
  );

  if (format === 'csv') {
    return kirimCsv(
      res,
      `jejakpangan-penolakan-${month}.csv`,
      ['token_id', 'batch_id', 'varietas', 'sumber', 'alasan', 'kelas_mutu', 'ditolak_pada', 'oleh'],
      rows.map((r) => [r.token_id, r.batch_id, r.rice_variety, r.rejection_source, r.rejection_reason, r.quality_class,
        r.ditolak_pada?.toISOString?.() ?? r.ditolak_pada, r.oleh])
    );
  }

  if (format === 'pdf') {
    return kirimPdf(res, `jejakpangan-penolakan-${month}.pdf`, pdfLaporanPenolakan({ month, rows }));
  }

  return ok(res, {
    month,
    total: rows.length,
    items: rows.map((r) => ({
      tokenId: Number(r.token_id),
      batchId: r.batch_id,
      riceVariety: r.rice_variety,
      source: r.rejection_source,
      reason: r.rejection_reason,
      qualityClass: r.quality_class,
      rejectedAt: r.ditolak_pada,
      rejectedBy: r.oleh,
    })),
  });
});
