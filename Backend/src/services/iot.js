import { z } from 'zod';
import { config } from '../config.js';
import { query, withTransaction } from '../db/pool.js';
import { badRequest } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { validateMetrics } from './metrics.js';
import { QUALITY_PARAMS, SAMPLE_PARAM } from './quality.js';
import { buatAlert, catatEvent, kondisiRef, labelBatch } from './batches.js';
import { tryFinalize } from './milling.js';
import { sasaranAlat } from './mesin.js';

// Ingestion data IoT. Dipakai dua jalur yang isinya sama persis:
//   - MQTT (jalur utama, PRD v1.2 §5.1)       -> services/mqtt.js
//   - HTTP POST /iot/readings & /iot/results  -> jembatan untuk gateway yang
//     belum/tidak bisa MQTT, dengan header X-IoT-Key
//
// Payload yang ditolak TIDAK dibuang diam-diam: disimpan di orphan_readings
// beserta alasannya. Itu sinyal paling awal kalau ada yang salah di lapangan.

const batchRef = z.union([z.string(), z.number()]).nullable().optional();

const readingSchema = z.object({
  // Kunci idempotensi dari gateway. Replay buffer offline (AC-11) dengan
  // ingestId yang sama tidak menghasilkan baris ganda.
  ingestId: z.string().min(1).max(64),
  // Waktu sensor MEMBACA, bukan waktu payload sampai (AC-11).
  recordedAt: z.string().datetime({ offset: true, message: 'recordedAt harus ISO 8601, contoh 2026-09-24T10:15:00+07:00' }),
  batchId: batchRef,
  metrics: z.record(z.string(), z.union([z.number(), z.string()])),
});

const resultSchema = readingSchema.extend({
  grainCount: z.coerce.number().int().positive().nullable().optional(),
  imageCid: z.string().max(128).nullable().optional(),
});

const statusSchema = z
  .object({
    online: z.boolean(),
    firmware: z.string().max(50).optional(),
  })
  .passthrough();

const deviceIdSchema = z.string().regex(/^[\w.-]{1,64}$/, 'deviceId hanya boleh huruf, angka, titik, strip, garis bawah');

function parse(schema, data, pesan) {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw badRequest(
      pesan,
      r.error.issues.map((i) => ({ field: i.path.join('.') || '(root)', message: i.message }))
    );
  }
  return r.data;
}

async function simpanOrphan(deviceId, payload, reason) {
  await query(`INSERT INTO orphan_readings (device_id, payload, reason) VALUES ($1, $2, $3)`, [
    deviceId,
    JSON.stringify(payload ?? {}),
    reason,
  ]).catch((err) => logger.error({ err }, 'Gagal menyimpan orphan reading'));
}

async function sentuhPerangkat(deviceId, { online = true, status = null } = {}) {
  await query(
    `INSERT INTO iot_devices (device_id, online, last_seen_at, last_status, updated_at)
     VALUES ($1, $2, now(), $3, now())
     ON CONFLICT (device_id) DO UPDATE
       SET online = EXCLUDED.online,
           last_seen_at = now(),
           last_status = COALESCE(EXCLUDED.last_status, iot_devices.last_status),
           updated_at = now()`,
    [deviceId, online, status ? JSON.stringify(status) : null]
  );
}

// Batch yang dimaksud payload: yang disebut eksplisit (tokenId/UUID), atau
// batch yang sedang berjalan. RiceGrader hanya satu dan tidak menyebut batch,
// jadi tujuannya ditentukan sasaranAlat (services/mesin.js).
// Mengembalikan { batch, alasan }; alasan diisi hanya bila batch null.
async function cariBatch(client, ref, deviceId, { forUpdate = false } = {}) {
  const kunci = forUpdate ? 'FOR UPDATE' : '';
  if (ref !== null && ref !== undefined && ref !== '') {
    const k = kondisiRef(ref);
    if (!k) return { batch: null, alasan: 'batch_tidak_ditemukan' };
    const { rows } = await client.query(`SELECT * FROM batches WHERE ${k.sql} ${kunci}`, [k.value]);
    return { batch: rows[0] ?? null, alasan: 'batch_tidak_ditemukan' };
  }

  if (deviceId === config.MILL_DEVICE_ID) {
    const sasaran = await sasaranAlat(client, deviceId);
    if (!sasaran.batch) return { batch: null, alasan: sasaran.needsChoice ? 'batch_belum_dipilih' : 'tidak_ada_batch_aktif' };
    const { rows } = await client.query(`SELECT * FROM batches WHERE batch_id = $1 AND status = 'milling' ${kunci}`, [
      sasaran.batch.batch_id,
    ]);
    return { batch: rows[0] ?? null, alasan: 'tidak_ada_batch_aktif' };
  }

  const { rows } = await client.query(
    `SELECT * FROM batches WHERE status = 'milling' AND device_id = $1
      ORDER BY milling_started_at DESC LIMIT 1 ${kunci}`,
    [deviceId]
  );
  return { batch: rows[0] ?? null, alasan: 'tidak_ada_batch_aktif' };
}

function dalamJendelaGiling(batch, recordedAt) {
  if (!batch.milling_started_at) return false;
  const t = new Date(recordedAt).getTime();
  const mulai = new Date(batch.milling_started_at).getTime();
  const selesai = batch.milling_finished_at ? new Date(batch.milling_finished_at).getTime() : Date.now();
  return t >= mulai && t <= selesai;
}

// ─── Time-series (kadar air, berat, suhu/RH gudang) ────────────────────
export async function ingestReading(deviceIdRaw, body) {
  let data;
  let deviceId;
  try {
    deviceId = parse(deviceIdSchema, deviceIdRaw, 'deviceId tidak valid');
    data = parse(readingSchema, body, 'Payload reading tidak valid');
  } catch (err) {
    await simpanOrphan(String(deviceIdRaw ?? '').slice(0, 64) || null, body, 'payload_tidak_valid');
    throw err;
  }

  let hasil;
  try {
    hasil = await validateMetrics(data.metrics);
  } catch (err) {
    await simpanOrphan(deviceId, data, 'metrik_tidak_valid');
    throw err;
  }
  await sentuhPerangkat(deviceId);

  const { batch, alasan } = await cariBatch({ query }, data.batchId, deviceId);

  if (!batch) {
    await simpanOrphan(deviceId, data, alasan);
    return { stored: false, reason: alasan };
  }

  // AC-11: data yang ter-buffer lalu terkirim setelah batch selesai tetap
  // diterima, selama waktu bacanya masih di dalam jendela penggilingan batch itu.
  if (batch.status !== 'milling' && !dalamJendelaGiling(batch, data.recordedAt)) {
    await simpanOrphan(deviceId, data, 'di_luar_jendela_giling');
    return { stored: false, reason: 'di_luar_jendela_giling', batchId: batch.batch_id };
  }

  const baru = await withTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO iot_readings (batch_id, device_id, ingest_id, metrics, is_anomaly, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (ingest_id) DO NOTHING RETURNING id`,
      [batch.batch_id, deviceId, data.ingestId, JSON.stringify(hasil.metrics), hasil.isAnomaly, data.recordedAt]
    );
    const disimpan = rows.length > 0;

    // F-08: alert hanya untuk data baru, supaya replay buffer tidak membanjiri
    // dashboard; dan tidak ditumpuk per metrik selama belum ditangani admin.
    if (disimpan) {
      for (const a of hasil.anomalies) {
        await buatAlert(c, {
          batchId: batch.batch_id,
          alertType: 'metric_anomaly',
          metricKey: a.metricKey,
          actual: a.actual,
          threshold: a.threshold,
          message: a.message,
        });
      }
    }
    return disimpan;
  });

  return {
    stored: baru,
    duplicate: !baru,
    batchId: batch.batch_id,
    tokenId: Number(batch.token_id),
    isAnomaly: hasil.isAnomaly,
    anomalies: hasil.anomalies,
  };
}

// ─── Hasil akhir "Selesai Checking" ────────────────────────────────────
const KOLOM_PARAM = Object.fromEntries(QUALITY_PARAMS.map((p) => [p.key, p.column]));

export async function ingestResult(deviceIdRaw, body) {
  let data;
  let deviceId;
  try {
    deviceId = parse(deviceIdSchema, deviceIdRaw, 'deviceId tidak valid');
    data = parse(resultSchema, body, 'Payload hasil IoT tidak valid');
  } catch (err) {
    await simpanOrphan(String(deviceIdRaw ?? '').slice(0, 64) || null, body, 'hasil_tidak_valid');
    throw err;
  }

  let hasil;
  try {
    hasil = await validateMetrics(data.metrics);
  } catch (err) {
    // Nilai di luar batas wajar = sensor rusak. Tetap dicatat supaya admin
    // bisa melihat apa yang dikirim perangkat.
    await query(
      `INSERT INTO iot_results (device_id, ingest_id, metrics, grain_count, image_cid, accepted, note, recorded_at)
       VALUES ($1, $2, $3, $4, $5, FALSE, $6, $7) ON CONFLICT (ingest_id) DO NOTHING`,
      [deviceId, data.ingestId, JSON.stringify(data.metrics), data.grainCount ?? null, data.imageCid ?? null,
       `ditolak: ${err.message}`, data.recordedAt]
    ).catch(() => {});
    throw err;
  }
  await sentuhPerangkat(deviceId);

  const hasilSimpan = await withTransaction(async (c) => {
    const { batch, alasan } = await cariBatch(c, data.batchId, deviceId, { forUpdate: true });

    const catatDitolak = async (note, batchId = null) => {
      const { rows } = await c.query(
        `INSERT INTO iot_results (batch_id, device_id, ingest_id, metrics, grain_count, image_cid, accepted, note, recorded_at)
         VALUES ($1, $2, $3, $4, $5, $6, FALSE, $7, $8) ON CONFLICT (ingest_id) DO NOTHING RETURNING id`,
        [batchId, deviceId, data.ingestId, JSON.stringify(hasil.metrics), data.grainCount ?? null,
         data.imageCid ?? null, note, data.recordedAt]
      );
      return rows.length > 0;
    };

    if (!batch) {
      await catatDitolak(alasan);
      return { stored: false, reason: alasan };
    }

    if (batch.status !== 'milling') {
      const baru = await catatDitolak('batch_sudah_final', batch.batch_id);
      // Hasil yang terlambat tidak bisa lagi mengubah batch: hash-nya mungkin
      // sudah tercatat on-chain. Admin perlu tahu, karena artinya batch itu
      // diproses tanpa data IoT padahal datanya ada.
      if (baru) {
        await buatAlert(c, {
          batchId: batch.batch_id,
          alertType: 'late_iot_result',
          message: `Hasil IoT untuk batch ${labelBatch(batch)} datang setelah batch berstatus "${batch.status}" dan tidak dipakai.`,
        });
      }
      return { stored: false, reason: 'batch_sudah_final', batchId: batch.batch_id, tokenId: Number(batch.token_id) };
    }

    const { rows } = await c.query(
      `INSERT INTO iot_results (batch_id, device_id, ingest_id, metrics, grain_count, image_cid, accepted, recorded_at)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7) ON CONFLICT (ingest_id) DO NOTHING RETURNING id`,
      [batch.batch_id, deviceId, data.ingestId, JSON.stringify(hasil.metrics), data.grainCount ?? null,
       data.imageCid ?? null, data.recordedAt]
    );
    if (rows.length === 0) {
      return { stored: false, duplicate: true, batchId: batch.batch_id, tokenId: Number(batch.token_id) };
    }

    // Parameter mutu yang dikirim menimpa nilai sebelumnya; asalnya dicatat.
    const set = [];
    const nilai = [batch.batch_id];
    const sumber = {};
    for (const [key, value] of Object.entries(hasil.metrics)) {
      if (!KOLOM_PARAM[key]) continue;
      nilai.push(value);
      set.push(`${KOLOM_PARAM[key]} = $${nilai.length}`);
      sumber[key] = 'iot';
    }
    // Jumlah butir beras yang diuji (RiceGrader total_grains). Sampel terbaru
    // menimpa nilai sebelumnya, sama seperti parameter mutu.
    if (data.grainCount) {
      nilai.push(data.grainCount);
      set.push(`${SAMPLE_PARAM.column} = $${nilai.length}`);
      sumber[SAMPLE_PARAM.key] = 'iot';
    }
    const beratIot = hasil.metrics.weightKg ?? null;
    nilai.push(beratIot);
    set.push(`iot_weight_kg = COALESCE($${nilai.length}, iot_weight_kg)`);
    nilai.push(JSON.stringify(sumber));
    set.push(`quality_sources = quality_sources || $${nilai.length}::jsonb`);

    await c.query(
      `UPDATE batches SET ${set.join(', ')}, iot_result_at = COALESCE(iot_result_at, now()), updated_at = now()
        WHERE batch_id = $1`,
      nilai
    );

    await catatEvent(c, {
      batchId: batch.batch_id,
      eventType: 'iot_result',
      payload: { deviceId, ingestId: data.ingestId, metrics: hasil.metrics, grainCount: data.grainCount ?? null },
    });

    for (const a of hasil.anomalies) {
      await buatAlert(c, {
        batchId: batch.batch_id,
        alertType: 'metric_anomaly',
        metricKey: a.metricKey,
        actual: a.actual,
        threshold: a.threshold,
        message: a.message,
      });
    }

    // PRD F-08: berat IoT beda lebih dari 10% dari berat input.
    const beratInput = Number(batch.weight_kg);
    if (beratIot !== null && beratInput > 0) {
      const selisihPct = (Math.abs(beratIot - beratInput) / beratInput) * 100;
      if (selisihPct > config.WEIGHT_MISMATCH_PCT) {
        await buatAlert(c, {
          batchId: batch.batch_id,
          alertType: 'weight_mismatch',
          metricKey: 'weightKg',
          actual: beratIot,
          threshold: beratInput,
          message:
            `Berat IoT ${beratIot} kg berbeda ${selisihPct.toFixed(1)}% dari berat input ${beratInput} kg ` +
            `(batas ${config.WEIGHT_MISMATCH_PCT}%).`,
        });
      }
    }

    return { stored: true, batchId: batch.batch_id, tokenId: Number(batch.token_id), anomalies: hasil.anomalies };
  });

  if (!hasilSimpan.stored) return hasilSimpan;

  // Hasil IoT adalah sinyal "Selesai Checking" (sequence diagram v1.2):
  // finalisasi langsung dicoba tanpa menunggu operator.
  const finalisasi = await tryFinalize(hasilSimpan.batchId);
  return { ...hasilSimpan, finalization: finalisasi };
}

// ─── Heartbeat / Last Will ─────────────────────────────────────────────
export async function ingestStatus(deviceIdRaw, body) {
  const deviceId = parse(deviceIdSchema, deviceIdRaw, 'deviceId tidak valid');
  const data = parse(statusSchema, body, 'Payload status tidak valid');
  await sentuhPerangkat(deviceId, { online: data.online, status: data });
  return { deviceId, online: data.online };
}

export async function activeBatchFor(deviceId) {
  const { batch: b } = await cariBatch({ query }, null, deviceId);
  return b ? { tokenId: Number(b.token_id), batchUuid: b.batch_id, startedAt: b.milling_started_at } : null;
}
