import { config } from '../config.js';
import { query } from '../db/pool.js';
import { PARAM_TIDAK_DIPAKAI, tanpaParamLama } from './quality.js';
import { JENIS_ALERT_SCAN } from './scanAnomali.js';

// Data halaman "Pemantauan Alat IoT" (dashboard Admin Sistem). Satu panggilan
// berisi semua yang dibutuhkan layar:
//   - daftar alat, termasuk alat penggilingan (MILL_DEVICE_ID) yang belum
//     pernah mengirim data, supaya admin tahu alat itu diharapkan ada;
//   - hasil pemeriksaan terakhir tiap alat dan ringkasan 24 jam;
//   - masalah 7 hari terakhir dari tiga sumber: alert, data yang ditolak
//     (orphan_readings), dan hasil IoT yang tidak dipakai (iot_results.accepted = false).
// Kalimat untuk admin (judul, arti, tindakan) dirangkai Frontend
// (Frontend/src/utils/iotMonitor.js); di sini hanya fakta.

// Alert yang berasal dari alat. Alert lain (hash_mismatch, commit_failed, ...)
// tetap dikirim, ditandai fromDevice: false.
export const ALERT_ALAT = ['metric_anomaly', 'sensor_silent', 'weight_mismatch', 'late_iot_result', 'iot_unavailable'];

const HARI_MASALAH = 7;
const HASIL_PER_ALAT = 20;
const BATAS_MASALAH = 150;
const BATAS_PAYLOAD = 1500;

// Data milik batch yang di-burn (mis. batch uji gladi) tidak ditampilkan.
// Dipakai pada query yang menggabungkan `batches b`.
const BUKAN_BURNED = `b.status IS DISTINCT FROM 'burned'`;

const angka = (v) => (v === null || v === undefined ? null : Number(v));

function ringkasPayload(payload) {
  if (payload === null || payload === undefined) return null;
  const teks = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return teks.length > BATAS_PAYLOAD ? `${teks.slice(0, BATAS_PAYLOAD)}...` : teks;
}

export async function ambilMonitor() {
  const [perangkat, hasil, statHasil, statReading, yatim, ditolak, alerts, aktif] = await Promise.all([
    query(`SELECT device_id, label, online, last_seen_at, last_status FROM iot_devices ORDER BY device_id`),
    query(
      `SELECT * FROM (
         SELECT r.id, r.device_id, r.batch_id, b.token_id, r.metrics, r.grain_count, r.accepted, r.note,
                r.recorded_at, r.received_at,
                row_number() OVER (PARTITION BY r.device_id ORDER BY r.received_at DESC, r.id DESC) AS urut
           FROM iot_results r LEFT JOIN batches b ON b.batch_id = r.batch_id
          WHERE ${BUKAN_BURNED}) x
        WHERE urut <= $1 ORDER BY device_id, received_at DESC`,
      [HASIL_PER_ALAT]
    ),
    query(
      `SELECT r.device_id, count(*)::int AS total, count(*) FILTER (WHERE r.accepted)::int AS diterima
         FROM iot_results r LEFT JOIN batches b ON b.batch_id = r.batch_id
        WHERE r.received_at > now() - interval '24 hours' AND ${BUKAN_BURNED}
        GROUP BY r.device_id`
    ),
    query(`SELECT device_id, count(*)::int AS n FROM iot_readings WHERE received_at > now() - interval '24 hours' GROUP BY device_id`),
    query(
      `SELECT id, device_id, reason, payload, received_at FROM orphan_readings
        WHERE received_at > now() - make_interval(days => $1) ORDER BY received_at DESC LIMIT $2`,
      [HARI_MASALAH, BATAS_MASALAH]
    ),
    query(
      `SELECT r.id, r.device_id, r.batch_id, b.token_id, r.note, r.metrics, r.received_at
         FROM iot_results r LEFT JOIN batches b ON b.batch_id = r.batch_id
        WHERE NOT r.accepted AND r.received_at > now() - make_interval(days => $1) AND ${BUKAN_BURNED}
        ORDER BY r.received_at DESC LIMIT $2`,
      [HARI_MASALAH, BATAS_MASALAH]
    ),
    query(
      `SELECT a.id, a.alert_type, a.metric_key, a.actual_value, a.threshold_value, a.message, a.acknowledged_at,
              a.created_at, a.batch_id, b.token_id, b.device_id
         FROM alerts a LEFT JOIN batches b ON b.batch_id = a.batch_id
        WHERE (a.acknowledged_at IS NULL OR a.created_at > now() - make_interval(days => $1)) AND ${BUKAN_BURNED}
          AND b.is_test IS NOT TRUE
          -- Scan QR tidak wajar bukan masalah alat; tampil di Ringkasan admin.
          AND a.alert_type <> ALL($3)
        ORDER BY a.created_at DESC LIMIT $2`,
      [HARI_MASALAH, BATAS_MASALAH, JENIS_ALERT_SCAN]
    ),
    query(`SELECT batch_id, token_id, device_id, milling_started_at FROM batches WHERE status = 'milling'`),
  ]);

  return susunMonitor(
    {
      perangkat: perangkat.rows,
      hasil: hasil.rows,
      statHasil: statHasil.rows,
      statReading: statReading.rows,
      yatim: yatim.rows,
      ditolak: ditolak.rows,
      alerts: alerts.rows,
      aktif: aktif.rows,
    },
    { millDeviceId: config.MILL_DEVICE_ID, silenceSec: config.IOT_SILENCE_ALERT_SEC, now: Date.now() }
  );
}

// Fungsi murni: baris database -> bentuk respons. Diuji di test/iotMonitor.test.js.
export function susunMonitor(data, { millDeviceId, silenceSec, now }) {
  const { perangkat, hasil, statHasil, statReading, yatim, ditolak, alerts, aktif } = data;
  const detikSejak = (t) => (t ? Math.max(0, Math.round((now - new Date(t).getTime()) / 1000)) : null);

  const peta = new Map();
  const alat = (id) => {
    if (!peta.has(id)) {
      peta.set(id, { deviceId: id, label: null, registered: false, reportedOnline: false, lastSeenAt: null, lastStatus: null });
    }
    return peta.get(id);
  };
  for (const d of perangkat) {
    Object.assign(alat(d.device_id), {
      label: d.label,
      registered: true,
      reportedOnline: Boolean(d.online),
      lastSeenAt: d.last_seen_at,
      lastStatus: d.last_status,
    });
  }
  if (millDeviceId) alat(millDeviceId);

  const bentukHasil = (r) => ({
    id: Number(r.id),
    batchId: r.batch_id,
    tokenId: angka(r.token_id),
    metrics: tanpaParamLama(r.metrics),
    grainCount: r.grain_count,
    accepted: r.accepted,
    note: r.note,
    recordedAt: r.recorded_at,
    receivedAt: r.received_at,
  });

  const devices = [...peta.values()]
    .map((d) => {
      const jeda = detikSejak(d.lastSeenAt);
      const s = statHasil.find((x) => x.device_id === d.deviceId);
      const batch = aktif.find((b) => b.device_id === d.deviceId);
      return {
        ...d,
        isMillDevice: d.deviceId === millDeviceId,
        secondsSinceLastSeen: jeda,
        // Sama dengan GET /iot/status: tanpa kabar lebih dari IOT_SILENCE_ALERT_SEC dianggap tidak online.
        online: d.reportedOnline && jeda !== null && jeda < silenceSec,
        activeBatch: batch ? { batchId: batch.batch_id, tokenId: angka(batch.token_id), millingStartedAt: batch.milling_started_at } : null,
        stats24h: {
          results: s?.total ?? 0,
          accepted: s?.diterima ?? 0,
          rejected: (s?.total ?? 0) - (s?.diterima ?? 0),
          readings: statReading.find((x) => x.device_id === d.deviceId)?.n ?? 0,
        },
        recentResults: hasil.filter((r) => r.device_id === d.deviceId).map(bentukHasil),
      };
    })
    .sort((a, b) => Number(b.isMillDevice) - Number(a.isMillDevice) || a.deviceId.localeCompare(b.deviceId));

  const problems = [
    ...alerts.filter((a) => !PARAM_TIDAK_DIPAKAI.includes(a.metric_key)).map((a) => ({
      id: `alert-${a.id}`,
      source: 'alert',
      type: a.alert_type,
      fromDevice: ALERT_ALAT.includes(a.alert_type),
      deviceId: a.device_id ?? null,
      batchId: a.batch_id,
      tokenId: angka(a.token_id),
      metricKey: a.metric_key,
      actualValue: angka(a.actual_value),
      thresholdValue: angka(a.threshold_value),
      message: a.message,
      at: a.created_at,
      acknowledgedAt: a.acknowledged_at,
      alertId: Number(a.id),
    })),
    ...yatim.map((o) => ({
      id: `orphan-${o.id}`,
      source: 'orphan',
      type: o.reason,
      fromDevice: true,
      deviceId: o.device_id,
      at: o.received_at,
      // Jembatan RiceGrader menyertakan daftar masalah yang sudah bisa dibaca manusia.
      details: Array.isArray(o.payload?.ricegrader?.masalah) ? o.payload.ricegrader.masalah : [],
      payload: ringkasPayload(o.payload),
    })),
    ...ditolak.map((r) => ({
      id: `result-${r.id}`,
      source: 'result',
      // "ditolak: ..." = nilai di luar rentang sah sensor (validateMetrics).
      type: r.note?.startsWith('ditolak:') ? 'nilai_tidak_wajar' : (r.note ?? 'ditolak'),
      fromDevice: true,
      deviceId: r.device_id,
      batchId: r.batch_id,
      tokenId: angka(r.token_id),
      message: r.note,
      metrics: tanpaParamLama(r.metrics),
      at: r.received_at,
    })),
  ]
    .sort((x, y) => new Date(y.at).getTime() - new Date(x.at).getTime())
    .slice(0, BATAS_MASALAH);

  return { generatedAt: new Date(now).toISOString(), millDeviceId, silenceSec, devices, problems };
}
