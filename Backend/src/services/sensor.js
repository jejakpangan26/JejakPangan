import { query } from '../db/pool.js';
import { QUALITY_PARAMS } from './quality.js';

// Ringkasan pengukuran sensor mutu (RiceGrader) untuk satu batch.
//
// Sumbernya iot_results yang DITERIMA untuk batch itu, yaitu hasil yang nilainya
// masuk ke parameter mutu batch. Ringkasan ini ikut masuk metadata IPFS
// (commit.js). CID metadata tercatat on-chain dan ikut hash v2, jadi ringkasan
// ini ikut terkunci tanpa perlu hash v3. Ringkasan yang sama dikirim ke halaman
// verifikasi publik, dan tombol "Periksa sendiri" di browser mencocokkannya
// dengan salinan di metadata.

/** Hasil IoT terakhir yang diterima untuk batch, plus jumlah sampelnya. */
export async function ambilHasilSensor(batchUuid) {
  const { rows } = await query(
    `SELECT device_id, ingest_id, metrics, grain_count, recorded_at,
            count(*) OVER()::int AS jumlah_sampel
       FROM iot_results
      WHERE batch_id = $1 AND accepted
      ORDER BY recorded_at DESC, id DESC
      LIMIT 1`,
    [batchUuid]
  );
  return rows[0] ?? null;
}

/**
 * Fungsi murni: baris iot_results -> ringkasan untuk metadata dan halaman
 * verifikasi. Bentuknya sengaja sama di kedua tempat supaya browser bisa
 * mencocokkannya field per field.
 *
 * Nilai yang ditampilkan adalah yang DIUKUR sensor. Kalau QA kemudian menimpa
 * salah satunya secara manual, nilai akhir batch ada di parameter mutu (dengan
 * sumber "manual"), sedangkan ringkasan ini tetap mencatat bacaan sensornya.
 */
export function ringkasSensor(hasil) {
  if (!hasil) return null;
  const metrics = hasil.metrics ?? {};
  const deviceId = String(hasil.device_id);
  const ingestId = String(hasil.ingest_id ?? '');
  // Jembatan RiceGrader membentuk ingestId "<device_id>:<sample_id>".
  const sampleId = ingestId.startsWith(`${deviceId}:`) ? ingestId.slice(deviceId.length + 1) : ingestId;

  return {
    deviceId,
    sampleId,
    measuredAt: new Date(hasil.recorded_at).toISOString(),
    grainCount: hasil.grain_count === null || hasil.grain_count === undefined ? null : Number(hasil.grain_count),
    sampleCount: Number(hasil.jumlah_sampel ?? 1),
    values: QUALITY_PARAMS.filter((p) => metrics[p.key] !== null && metrics[p.key] !== undefined).map((p) => ({
      key: p.key,
      label: p.label,
      unit: p.unit,
      value: Number(metrics[p.key]),
    })),
  };
}

export async function ambilRingkasanSensor(batchUuid) {
  return ringkasSensor(await ambilHasilSensor(batchUuid));
}
