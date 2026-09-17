import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { parseOrThrow } from '../lib/validate.js';
import { paginationSchema, toOffset, buildMeta } from '../lib/pagination.js';
import { requireIotKey } from '../middleware/iotKey.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query, withTransaction } from '../db/pool.js';
import { validateMetrics, loadDefinitions } from '../services/metrics.js';

export const iotRouter = Router();

const skemaPayload = z.object({
  // Kunci idempotensi dari gateway. Saat buffer offline di-replay setelah
  // koneksi pulih (AC-11), payload yang sama tidak boleh menghasilkan baris
  // ganda. Gateway cukup memakai id yang stabil, misalnya
  // "<device>-<timestamp>".
  ingestId: z.string().min(1).max(64),
  deviceId: z.string().min(1).max(64),
  // Waktu sensor MEMBACA, bukan waktu payload sampai. AC-11 mensyaratkan ini:
  // data yang ter-buffer 10 menit harus tetap membawa timestamp aslinya.
  recordedAt: z.string().datetime({ message: 'recordedAt harus ISO 8601, contoh 2026-09-13T10:15:00Z' }),
  batchId: z.string().uuid().nullable().optional(),
  metrics: z.record(z.string(), z.union([z.number(), z.string()])),
  // Hasil sampling kamera dikirim ke endpoint yang sama, ditandai dengan
  // kind='sample' dan jumlah butir yang diperiksa.
  kind: z.enum(['reading', 'sample']).default('reading'),
  grainCount: z.coerce.number().int().positive().nullable().optional(),
  imageCid: z.string().max(128).nullable().optional(),
});

async function batchAktif() {
  const { rows } = await query(`SELECT batch_id FROM batches WHERE status='milling' ORDER BY milling_started_at DESC LIMIT 1`);
  return rows[0]?.batch_id ?? null;
}

// ─── F-07: gateway mengirim data sensor ────────────────────────────────
iotRouter.post('/iot/readings', requireIotKey, async (req, res) => {
  const data = parseOrThrow(skemaPayload, req.body);
  const { metrics, anomalies, isAnomaly } = await validateMetrics(data.metrics);

  // Gateway boleh menyebut batchId sendiri, tapi kalau tidak, backend yang
  // menentukan dari batch yang sedang berstatus 'milling'.
  const batchId = data.batchId ?? (await batchAktif());

  // no.09: reading yang datang saat tidak ada batch aktif TIDAK dibuang
  // diam-diam. Justru ini sinyal paling awal kalau ada yang salah di lapangan
  // -- alat menyala tapi tidak ada yang menekan "Mulai Giling", misalnya.
  if (!batchId) {
    await query(
      `INSERT INTO orphan_readings (device_id, payload, reason) VALUES ($1,$2,$3)`,
      [data.deviceId, JSON.stringify(data), 'tidak_ada_batch_aktif']
    );
    return ok(
      res,
      { stored: false, reason: 'tidak_ada_batch_aktif' },
      'Data diterima tapi belum ada batch yang sedang digiling. Disimpan sebagai orphan reading.',
      202
    );
  }

  const tabel = data.kind === 'sample' ? 'grain_samples' : 'iot_readings';
  const kolomWaktu = data.kind === 'sample' ? 'sampled_at' : 'recorded_at';

  const hasil = await withTransaction(async (c) => {
    const sql =
      data.kind === 'sample'
        ? `INSERT INTO grain_samples (batch_id, ingest_id, grain_count, metrics, image_cid, is_anomaly, sampled_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (ingest_id) DO NOTHING RETURNING id`
        : `INSERT INTO iot_readings (batch_id, device_id, ingest_id, metrics, is_anomaly, recorded_at)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (ingest_id) DO NOTHING RETURNING id`;

    const params =
      data.kind === 'sample'
        ? [batchId, data.ingestId, data.grainCount ?? null, JSON.stringify(metrics), data.imageCid ?? null, isAnomaly, data.recordedAt]
        : [batchId, data.deviceId, data.ingestId, JSON.stringify(metrics), isAnomaly, data.recordedAt];

    const { rows } = await c.query(sql, params);
    const baru = rows.length > 0;

    // F-08: alert hanya dibuat untuk data yang benar-benar baru, supaya replay
    // buffer offline tidak membanjiri dashboard dengan alert duplikat.
    if (baru && isAnomaly) {
      for (const a of anomalies) {
        await c.query(
          `INSERT INTO alerts (batch_id, alert_type, metric_key, actual_value, threshold_value, message)
           VALUES ($1,'metric_anomaly',$2,$3,$4,$5)`,
          [batchId, a.metricKey, a.actual, a.threshold, a.message]
        );
      }
    }

    return { baru };
  });

  return ok(
    res,
    {
      stored: hasil.baru,
      duplicate: !hasil.baru,
      batchId,
      table: tabel,
      timeField: kolomWaktu,
      isAnomaly,
      anomalies,
    },
    hasil.baru
      ? isAnomaly
        ? 'Data tersimpan dan ditandai anomali.'
        : 'Data tersimpan.'
      : 'Data dengan ingestId ini sudah pernah diterima — diabaikan.',
    hasil.baru ? 201 : 200
  );
});

// ─── Time-series per batch (dashboard admin) ───────────────────────────
iotRouter.get('/iot/readings/:batchId', requireAuth, requireRole('admin'), async (req, res) => {
  const page = parseOrThrow(paginationSchema, req.query);
  const { limit, offset } = toOffset(page);

  const { rows } = await query(
    `SELECT id, device_id, metrics, is_anomaly, recorded_at, received_at, count(*) OVER() AS total_baris
       FROM iot_readings WHERE batch_id=$1
      ORDER BY recorded_at DESC LIMIT $2 OFFSET $3`,
    [req.params.batchId, limit, offset]
  );

  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;

  return ok(res, {
    items: rows.map(({ total_baris, ...r }) => ({
      id: r.id,
      deviceId: r.device_id,
      metrics: r.metrics,
      isAnomaly: r.is_anomaly,
      recordedAt: r.recorded_at,
      receivedAt: r.received_at,
    })),
    meta: buildMeta(page, total),
  });
});

iotRouter.get('/iot/samples/:batchId', requireAuth, requireRole('admin'), async (req, res) => {
  const { rows } = await query(
    `SELECT id, grain_count, metrics, image_cid, is_anomaly, sampled_at
       FROM grain_samples WHERE batch_id=$1 ORDER BY sampled_at DESC LIMIT 200`,
    [req.params.batchId]
  );
  return ok(res, rows.map((r) => ({
    id: r.id,
    grainCount: r.grain_count,
    metrics: r.metrics,
    imageCid: r.image_cid,
    isAnomaly: r.is_anomaly,
    sampledAt: r.sampled_at,
  })));
});

// ─── Kesehatan gateway ─────────────────────────────────────────────────
iotRouter.get('/iot/status', requireAuth, requireRole('admin'), async (_req, res) => {
  const { rows: terakhir } = await query(
    `SELECT device_id, max(received_at) AS terakhir, count(*)::int AS jumlah
       FROM iot_readings GROUP BY device_id ORDER BY terakhir DESC`
  );

  const { rows: aktif } = await query(`SELECT batch_id, milling_started_at FROM batches WHERE status='milling' LIMIT 1`);
  const { rows: orphan } = await query(`SELECT count(*)::int AS n FROM orphan_readings WHERE received_at > now() - interval '24 hours'`);
  const { rows: alert } = await query(`SELECT count(*)::int AS n FROM alerts WHERE acknowledged_at IS NULL`);

  // F-08: tidak ada reading lebih dari 5 menit saat batch aktif dianggap
  // sensor mati.
  const gateways = terakhir.map((g) => {
    const jedaDetik = (Date.now() - new Date(g.terakhir).getTime()) / 1000;
    return {
      deviceId: g.device_id,
      lastSeenAt: g.terakhir,
      secondsSinceLastReading: Math.round(jedaDetik),
      online: jedaDetik < 300,
      totalReadings: g.jumlah,
    };
  });

  return ok(res, {
    gateways,
    anyOnline: gateways.some((g) => g.online),
    batchAktif: aktif[0]?.batch_id ?? null,
    millingStartedAt: aktif[0]?.milling_started_at ?? null,
    orphanReadings24h: orphan[0].n,
    unacknowledgedAlerts: alert[0].n,
  });
});

// ─── Alert (F-08) ──────────────────────────────────────────────────────
iotRouter.get('/alerts', requireAuth, requireRole('admin'), async (req, res) => {
  const page = parseOrThrow(paginationSchema, req.query);
  const { limit, offset } = toOffset(page);
  const hanyaBaru = req.query.unacknowledged === 'true';

  const { rows } = await query(
    `SELECT a.*, count(*) OVER() AS total_baris
       FROM alerts a
      ${hanyaBaru ? 'WHERE a.acknowledged_at IS NULL' : ''}
      ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
    [limit, offset]
  );

  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;

  return ok(res, {
    items: rows.map(({ total_baris, ...a }) => ({
      id: a.id,
      batchId: a.batch_id,
      alertType: a.alert_type,
      metricKey: a.metric_key,
      actualValue: a.actual_value === null ? null : Number(a.actual_value),
      thresholdValue: a.threshold_value === null ? null : Number(a.threshold_value),
      message: a.message,
      acknowledgedAt: a.acknowledged_at,
      createdAt: a.created_at,
    })),
    meta: buildMeta(page, total),
  });
});

iotRouter.post('/alerts/:id/acknowledge', requireAuth, requireRole('admin'), async (req, res) => {
  const { rows } = await query(
    `UPDATE alerts SET acknowledged_at=now(), acknowledged_by=$2
      WHERE id=$1 AND acknowledged_at IS NULL RETURNING id, acknowledged_at`,
    [req.params.id, req.user.id]
  );
  if (rows.length === 0) {
    return ok(res, null, 'Alert tidak ditemukan atau sudah pernah ditandai.');
  }
  return ok(res, { id: rows[0].id, acknowledgedAt: rows[0].acknowledged_at }, 'Alert ditandai sudah dilihat.');
});

// ─── Definisi metrik ───────────────────────────────────────────────────
// Dipakai Frontend untuk merender panel IoT secara generik, dan dipakai tim
// IoT sebagai rujukan nama field yang sah. Kalau daftar sensor berubah,
// endpoint ini ikut berubah tanpa ada kode yang disentuh.
iotRouter.get('/metrics/definitions', async (_req, res) => {
  const defs = await loadDefinitions({ force: true });
  return ok(
    res,
    [...defs.values()].map((d) => ({
      key: d.metric_key,
      label: d.label,
      unit: d.unit,
      decimals: d.decimals,
      validRange: { min: d.minValid, max: d.maxValid },
      anomalyRange: { min: d.anomalyMin, max: d.anomalyMax },
      source: d.source,
      includeInHash: d.include_in_hash,
      isActive: d.is_active,
      notes: d.notes,
    }))
  );
});
