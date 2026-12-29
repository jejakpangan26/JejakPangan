import { Router } from 'express';
import { z } from 'zod';
import { ok } from '../lib/response.js';
import { parseOrThrow } from '../lib/validate.js';
import { paginationSchema, toOffset, buildMeta } from '../lib/pagination.js';
import { requireIotKey } from '../middleware/iotKey.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query } from '../db/pool.js';
import { loadDefinitions } from '../services/metrics.js';
import { PARAM_TIDAK_DIPAKAI, tanpaParamLama } from '../services/quality.js';
import { activeBatchFor, ingestReading, ingestResult, ingestStatus } from '../services/iot.js';
import { ambilMonitor } from '../services/iotMonitor.js';
import { JENIS_ALERT_SCAN } from '../services/scanAnomali.js';
import { ambilBatch, pastikanBolehLihat } from '../services/batches.js';
import { mqttStatus } from '../services/mqtt.js';
import { config } from '../config.js';

export const iotRouter = Router();

const PEMANTAU = requireRole('admin', 'mill_operator');

// ═══════════════════════════════════════════════════════════════════════
// Jembatan HTTP untuk gateway (PRD §6.2 "MQTT bridge"). Isinya sama persis
// dengan jalur MQTT -- keduanya memanggil services/iot.js. deviceId dikirim
// di body karena tidak ada topik yang membawanya.
// ═══════════════════════════════════════════════════════════════════════

iotRouter.post('/iot/readings', requireIotKey, async (req, res) => {
  const hasil = await ingestReading(req.body?.deviceId, req.body);
  const status = hasil.stored ? 201 : hasil.duplicate ? 200 : 202;
  const pesan = hasil.stored
    ? hasil.isAnomaly
      ? 'Data tersimpan dan ditandai anomali.'
      : 'Data tersimpan.'
    : hasil.duplicate
      ? 'Data dengan ingestId ini sudah pernah diterima — diabaikan.'
      : `Data diterima tapi tidak dipakai (${hasil.reason}). Disimpan sebagai orphan reading.`;
  return ok(res, hasil, pesan, status);
});

iotRouter.post('/iot/results', requireIotKey, async (req, res) => {
  const hasil = await ingestResult(req.body?.deviceId, req.body);
  const { finalization, ...sisa } = hasil;
  const status = hasil.stored ? 201 : hasil.duplicate ? 200 : 202;
  return ok(
    res,
    {
      ...sisa,
      finalization: finalization
        ? { finalized: finalization.finalized, outcome: finalization.outcome ?? null, waitingFor: finalization.reason ?? null, missingParams: finalization.missing ?? [] }
        : null,
    },
    hasil.stored ? 'Hasil IoT diterima.' : hasil.duplicate ? 'Hasil ini sudah pernah diterima.' : `Hasil tidak dipakai (${hasil.reason}).`,
    status
  );
});

iotRouter.post('/iot/status', requireIotKey, async (req, res) => {
  return ok(res, await ingestStatus(req.body?.deviceId, req.body), 'Status perangkat dicatat.');
});

// Alternatif polling untuk perangkat yang tidak bisa subscribe MQTT: batch
// mana yang sedang aktif di perangkat ini (setara topik retained .../state).
iotRouter.get('/iot/devices/:deviceId/state', requireIotKey, async (req, res) => {
  return ok(res, { deviceId: req.params.deviceId, activeBatch: await activeBatchFor(req.params.deviceId) });
});

// ─── Pemantauan (dashboard admin & Admin Pabrik) ───────────────────────
iotRouter.get('/iot/readings/:batchId', requireAuth, PEMANTAU, async (req, res) => {
  const batch = await ambilBatch(req.params.batchId);
  pastikanBolehLihat(batch, req.user);
  const page = parseOrThrow(paginationSchema, req.query);
  const { limit, offset } = toOffset(page);

  const { rows } = await query(
    `SELECT id, device_id, metrics, is_anomaly, recorded_at, received_at, count(*) OVER() AS total_baris
       FROM iot_readings WHERE batch_id = $1
      ORDER BY recorded_at DESC LIMIT $2 OFFSET $3`,
    [batch.batch_id, limit, offset]
  );
  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;

  return ok(res, {
    items: rows.map((r) => ({
      id: Number(r.id),
      deviceId: r.device_id,
      metrics: r.metrics,
      isAnomaly: r.is_anomaly,
      recordedAt: r.recorded_at,
      receivedAt: r.received_at,
    })),
    meta: buildMeta(page, total),
  });
});

iotRouter.get('/iot/results/:batchId', requireAuth, PEMANTAU, async (req, res) => {
  const batch = await ambilBatch(req.params.batchId);
  pastikanBolehLihat(batch, req.user);
  const { rows } = await query(
    `SELECT * FROM iot_results WHERE batch_id = $1 ORDER BY received_at DESC LIMIT 50`,
    [batch.batch_id]
  );
  return ok(
    res,
    rows.map((r) => ({
      id: Number(r.id),
      deviceId: r.device_id,
      ingestId: r.ingest_id,
      metrics: tanpaParamLama(r.metrics),
      grainCount: r.grain_count,
      imageCid: r.image_cid,
      accepted: r.accepted,
      note: r.note,
      recordedAt: r.recorded_at,
      receivedAt: r.received_at,
    }))
  );
});

iotRouter.get('/iot/status', requireAuth, PEMANTAU, async (req, res) => {
  // Admin Pabrik: batch aktif dan alert hanya miliknya (plus alert alat).
  const operator = req.user.role === 'mill_operator' ? req.user.id : null;
  const [perangkat, aktif, orphan, alert] = await Promise.all([
    query(`SELECT * FROM iot_devices ORDER BY device_id`),
    query(
      `SELECT batch_id, token_id, nomor_operator, device_id, milling_started_at FROM batches
        WHERE status = 'milling' AND ($1::uuid IS NULL OR registered_by = $1)`,
      [operator]
    ),
    query(`SELECT count(*)::int AS n FROM orphan_readings WHERE received_at > now() - interval '24 hours'`),
    query(
      `SELECT count(*)::int AS n FROM alerts a LEFT JOIN batches b ON b.batch_id = a.batch_id
        WHERE a.acknowledged_at IS NULL AND b.status IS DISTINCT FROM 'burned'
          AND ($1::uuid IS NULL OR a.batch_id IS NULL OR b.registered_by = $1)`,
      [operator]
    ),
  ]);

  // PRD F-08: tidak ada kabar lebih dari 5 menit dianggap offline, apa pun
  // status terakhir yang dilaporkan perangkat.
  const devices = perangkat.rows.map((d) => {
    const jeda = d.last_seen_at ? Math.round((Date.now() - new Date(d.last_seen_at).getTime()) / 1000) : null;
    return {
      deviceId: d.device_id,
      label: d.label,
      online: Boolean(d.online) && jeda !== null && jeda < config.IOT_SILENCE_ALERT_SEC,
      reportedOnline: d.online,
      lastSeenAt: d.last_seen_at,
      secondsSinceLastSeen: jeda,
      lastStatus: d.last_status,
    };
  });

  return ok(res, {
    devices,
    anyOnline: devices.some((d) => d.online),
    mqtt: mqttStatus(),
    activeBatches: aktif.rows.map((b) => ({
      batchId: b.batch_id,
      tokenId: Number(b.token_id),
      nomorOperator: b.nomor_operator ?? null,
      deviceId: b.device_id,
      millingStartedAt: b.milling_started_at,
    })),
    orphanReadings24h: orphan.rows[0].n,
    unacknowledgedAlerts: alert.rows[0].n,
  });
});

// Halaman "Pemantauan Alat IoT": alat, hasil terakhir, dan masalah dalam satu
// panggilan (services/iotMonitor.js).
iotRouter.get('/iot/monitor', requireAuth, PEMANTAU, async (_req, res) => {
  return ok(res, await ambilMonitor());
});

// ─── Alert (F-08) ──────────────────────────────────────────────────────
iotRouter.get('/alerts', requireAuth, PEMANTAU, async (req, res) => {
  const page = parseOrThrow(paginationSchema, req.query);
  const { unacknowledged, jenis } = parseOrThrow(
    z.object({
      unacknowledged: z.enum(['true', 'false']).optional(),
      // scan = hanya alert scan QR tidak wajar (services/scanAnomali.js)
      jenis: z.enum(['scan']).optional(),
    }),
    req.query
  );
  const { limit, offset } = toOffset(page);

  // Alert milik batch yang di-burn (mis. batch uji gladi) tidak ditampilkan.
  // Admin Pabrik hanya melihat alert batch miliknya dan alert alat (tanpa batch).
  const operator = req.user.role === 'mill_operator';
  const params = [limit, offset];
  const syarat = [`b.status IS DISTINCT FROM 'burned'`];
  if (unacknowledged === 'true') syarat.push('a.acknowledged_at IS NULL');
  if (operator) {
    params.push(req.user.id);
    syarat.push(`(a.batch_id IS NULL OR b.registered_by = $${params.length})`);
  }
  if (jenis === 'scan') {
    params.push(JENIS_ALERT_SCAN);
    syarat.push(`a.alert_type = ANY($${params.length})`);
  }
  const { rows } = await query(
    `SELECT a.*, b.token_id, b.nomor_operator, count(*) OVER() AS total_baris
       FROM alerts a LEFT JOIN batches b ON b.batch_id = a.batch_id
      WHERE ${syarat.join(' AND ')}
      ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
    params
  );
  const total = rows.length > 0 ? Number(rows[0].total_baris) : 0;

  return ok(res, {
    items: rows.map((a) => ({
      id: Number(a.id),
      batchId: a.batch_id,
      tokenId: a.token_id === null ? null : Number(a.token_id),
      nomorOperator: a.nomor_operator ?? null,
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

iotRouter.post('/alerts/:id/acknowledge', requireAuth, PEMANTAU, async (req, res) => {
  if (!/^\d+$/.test(req.params.id)) return ok(res, null, 'Alert tidak ditemukan.');
  const { rows } = await query(
    `UPDATE alerts a SET acknowledged_at = now(), acknowledged_by = $2
      WHERE a.id = $1 AND a.acknowledged_at IS NULL
        -- Admin Pabrik hanya boleh menandai alert batch miliknya atau alert alat.
        AND ($3::boolean IS FALSE OR a.batch_id IS NULL
             OR EXISTS (SELECT 1 FROM batches b WHERE b.batch_id = a.batch_id AND b.registered_by = $2))
      RETURNING a.id, a.acknowledged_at`,
    [req.params.id, req.user.id, req.user.role === 'mill_operator']
  );
  if (rows.length === 0) return ok(res, null, 'Alert tidak ditemukan atau sudah pernah ditandai.');
  return ok(res, { id: Number(rows[0].id), acknowledgedAt: rows[0].acknowledged_at }, 'Alert ditandai sudah dilihat.');
});

// ─── Definisi metrik ───────────────────────────────────────────────────
// Rujukan nama field yang sah untuk tim IoT, dan untuk Frontend merender
// panel IoT secara generik.
iotRouter.get('/metrics/definitions', async (_req, res) => {
  const defs = await loadDefinitions({ force: true });
  return ok(
    res,
    [...defs.values()].filter((d) => !PARAM_TIDAK_DIPAKAI.includes(d.metric_key)).map((d) => ({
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
