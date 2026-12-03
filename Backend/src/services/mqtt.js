import { randomUUID } from 'node:crypto';
import mqtt from 'mqtt';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { samarkanKredensial } from '../lib/url.js';

// ═══════════════════════════════════════════════════════════════════════
// Kontrak topik MQTT (PRD v1.2 §5.1: Mosquitto)
//
//   Perangkat -> backend (QoS 1):
//     <prefix>/devices/<deviceId>/readings   time-series tiap 30 detik
//     <prefix>/devices/<deviceId>/result     hasil akhir "Selesai Checking"
//     <prefix>/devices/<deviceId>/status     {online:true|false}; pasang juga
//                                            sebagai Last Will (online:false)
//
//   Backend -> perangkat:
//     <prefix>/devices/<deviceId>/cmd        perintah: start | finalize | stop
//     <prefix>/devices/<deviceId>/state      RETAINED: batch yang sedang aktif.
//                                            Perangkat yang baru menyala atau
//                                            baru tersambung langsung tahu
//                                            batch mana yang harus di-tag.
//
// Bentuk payload lengkap ada di Backend/README.md.
// ═══════════════════════════════════════════════════════════════════════

const KIND = new Set(['readings', 'result', 'status']);

let client = null;

const topik = (deviceId, kind) => `${config.MQTT_TOPIC_PREFIX}/devices/${deviceId}/${kind}`;

export function parseTopic(topic) {
  const bagian = topic.split('/');
  const prefix = config.MQTT_TOPIC_PREFIX.split('/');
  if (bagian.length !== prefix.length + 3) return null;
  if (prefix.some((p, i) => bagian[i] !== p)) return null;
  const [devices, deviceId, kind] = bagian.slice(prefix.length);
  if (devices !== 'devices' || !KIND.has(kind) || !/^[\w.-]{1,64}$/.test(deviceId)) return null;
  return { deviceId, kind };
}

export function mqttStatus() {
  if (!config.MQTT_URL) return { enabled: false, connected: false };
  return { enabled: true, connected: Boolean(client?.connected) };
}

/**
 * @param {{ readings: Function, result: Function, status: Function }} handlers
 *   masing-masing dipanggil (deviceId, payload) -- lihat services/iot.js.
 */
export function startMqtt(handlers) {
  if (!config.MQTT_URL) {
    logger.info('MQTT_URL kosong: MQTT nonaktif, ingestion hanya lewat HTTP');
    return null;
  }

  // clean:false + clientId tetap = sesi persisten. Selama backend restart,
  // broker menahan pesan QoS 1 dari perangkat dan mengirimkannya begitu
  // backend tersambung lagi. Tanpa ini, reading yang dikirim saat backend
  // mati hilang begitu saja -- padahal target PRD adalah 0 data loss.
  client = mqtt.connect(config.MQTT_URL, {
    clientId: config.MQTT_CLIENT_ID,
    clean: false,
    username: config.MQTT_USERNAME || undefined,
    password: config.MQTT_PASSWORD || undefined,
    reconnectPeriod: 5000,
    connectTimeout: 10_000,
  });

  // Hanya topik dari perangkat, supaya cmd/state yang diterbitkan backend
  // sendiri tidak ikut kembali ke sini.
  const filters = [...KIND].map((kind) => `${config.MQTT_TOPIC_PREFIX}/devices/+/${kind}`);

  client.on('connect', () => {
    logger.info({ broker: samarkanKredensial(config.MQTT_URL) }, 'MQTT tersambung');
    client.subscribe(filters, { qos: 1 }, (err) => {
      if (err) logger.error({ err }, 'Gagal subscribe topik MQTT');
    });
  });
  client.on('reconnect', () => logger.debug('MQTT mencoba tersambung ulang'));
  client.on('offline', () => logger.warn('MQTT terputus'));
  client.on('error', (err) => logger.error({ err: err.message }, 'MQTT error'));

  client.on('message', async (topic, buffer) => {
    const t = parseTopic(topic);
    if (!t) return; // termasuk cmd/state yang kita terbitkan sendiri

    let payload;
    try {
      payload = JSON.parse(buffer.toString('utf8'));
    } catch {
      payload = { _raw: buffer.toString('utf8').slice(0, 2000) };
    }

    try {
      await handlers[t.kind](t.deviceId, payload, { transport: 'mqtt' });
    } catch (err) {
      // Handler sudah menyimpan payload yang ditolak sebagai orphan. Di sini
      // cukup dicatat -- melempar error dari event handler hanya menjatuhkan proses.
      logger.warn({ topic, err: err.message, details: err.details }, 'Pesan MQTT ditolak');
    }
  });

  return client;
}

async function terbit(topic, message, options) {
  if (!client) {
    logger.warn({ topic }, 'MQTT nonaktif: pesan untuk perangkat tidak terkirim');
    return { sent: false };
  }
  // publishAsync menunggu PUBACK untuk QoS 1. Kalau sedang offline, mqtt.js
  // menyimpan pesan di antrean keluar dan mengirimnya saat tersambung.
  await client.publishAsync(topic, JSON.stringify(message), options);
  return { sent: true };
}

export async function publishCommand(deviceId, cmd, extra = {}) {
  const message = { commandId: randomUUID(), cmd, issuedAt: new Date().toISOString(), ...extra };
  try {
    const hasil = await terbit(topik(deviceId, 'cmd'), message, { qos: 1 });
    return { ...hasil, commandId: message.commandId };
  } catch (err) {
    logger.error({ err: err.message, deviceId, cmd }, 'Gagal mengirim perintah MQTT');
    return { sent: false, commandId: message.commandId };
  }
}

export async function publishState(deviceId, activeBatch) {
  try {
    return await terbit(
      topik(deviceId, 'state'),
      { activeBatch, updatedAt: new Date().toISOString() },
      { qos: 1, retain: true }
    );
  } catch (err) {
    logger.error({ err: err.message, deviceId }, 'Gagal menerbitkan state MQTT');
    return { sent: false };
  }
}

export async function stopMqtt() {
  if (!client) return;
  await client.endAsync().catch(() => {});
  client = null;
}
