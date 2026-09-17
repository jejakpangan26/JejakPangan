import { Router } from 'express';
import { ok } from '../lib/response.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query } from '../db/pool.js';

export const reportsRouter = Router();

// Ringkasan untuk panel utama dashboard admin (F-09).
reportsRouter.get('/reports/summary', requireAuth, requireRole('admin'), async (_req, res) => {
  const [status, scan, anomali, iot] = await Promise.all([
    query(`SELECT status, count(*)::int AS n FROM batches GROUP BY status`),
    query(`
      SELECT
        count(*) FILTER (WHERE scanned_at::date = current_date)::int              AS hari_ini,
        count(*) FILTER (WHERE scanned_at::date = current_date - 1)::int          AS kemarin,
        count(*) FILTER (WHERE verified)::int                                     AS terverifikasi,
        count(DISTINCT batch_id)::int                                             AS batch_pernah_discan,
        count(*)::int                                                             AS total
      FROM scan_logs`),
    query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE acknowledged_at IS NULL)::int AS belum FROM alerts`),
    query(`SELECT count(*)::int AS readings, (SELECT count(*)::int FROM grain_samples) AS samples FROM iot_readings`),
  ]);

  const perStatus = Object.fromEntries(status.rows.map((r) => [r.status, r.n]));
  const totalBatch = status.rows.reduce((a, r) => a + r.n, 0);

  return ok(res, {
    batch: {
      total: totalBatch,
      // Semua status selalu muncul walau nol, supaya kartu di dashboard tidak
      // hilang-timbul tergantung isi data.
      pending: perStatus.pending ?? 0,
      milling: perStatus.milling ?? 0,
      hashed: perStatus.hashed ?? 0,
      onChain: perStatus.on_chain ?? 0,
      inTransit: perStatus.in_transit ?? 0,
      delivered: perStatus.delivered ?? 0,
      rejected: perStatus.rejected ?? 0,
    },
    scan: {
      hariIni: scan.rows[0].hari_ini,
      kemarin: scan.rows[0].kemarin,
      total: scan.rows[0].total,
      terverifikasi: scan.rows[0].terverifikasi,
      batchPernahDiscan: scan.rows[0].batch_pernah_discan,
    },
    alert: { total: anomali.rows[0].total, belumDitangani: anomali.rows[0].belum },
    iot: { totalReadings: iot.rows[0].readings, totalSamples: iot.rows[0].samples },
  });
});

// F-11: laporan bulanan. CSV dipilih lewat ?format=csv supaya bisa langsung
// dibuka di Excel untuk lampiran laporan PKM.
reportsRouter.get('/reports/monthly', requireAuth, requireRole('admin'), async (req, res) => {
  const bulan = String(req.query.month ?? new Date().toISOString().slice(0, 7));

  const { rows } = await query(
    `SELECT b.batch_id, b.farmer_name, b.rice_variety, b.harvest_date, b.weight_kg,
            b.status, b.grade, b.tx_hash, b.iot_data_flag, b.created_at,
            (SELECT count(*)::int FROM scan_logs s WHERE s.batch_id = b.batch_id) AS jumlah_scan
       FROM batches b
      WHERE to_char(b.created_at, 'YYYY-MM') = $1
      ORDER BY b.created_at`,
    [bulan]
  );

  if (req.query.format === 'csv') {
    const header = 'batch_id,petani,varietas,tanggal_panen,berat_kg,status,mutu,tx_hash,data_iot,jumlah_scan,dibuat';
    const escape = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const baris = rows.map((r) =>
      [r.batch_id, r.farmer_name, r.rice_variety, r.harvest_date, r.weight_kg, r.status,
       r.grade, r.tx_hash, r.iot_data_flag, r.jumlah_scan, r.created_at].map(escape).join(',')
    );
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="jejakpangan-${bulan}.csv"`);
    return res.send([header, ...baris].join('\n'));
  }

  return ok(res, { month: bulan, total: rows.length, items: rows });
});
