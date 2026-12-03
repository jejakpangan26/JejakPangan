// Jembatan RiceGrader -> JejakPangan.
//
// Dijalankan di SERVER RICEGRADER (Ubuntu, satu LAN dengan Mosquitto), bukan
// di Backend. Arsitektur dan payload mengikuti "Dokumentasi Teknis RiceGrader
// v1.0": Raspberry Pi menerbitkan ricegrader/<device_id>/telemetry (QoS 1,
// schema_version 1) ke Mosquitto yang memakai autentikasi dan ACL.
//
//   Pi --MQTT LAN--> Mosquitto --+--> mqtt_subscriber C++ -> SQLite -> dashboard RiceGrader (tidak diubah)
//                                +--> jembatan ini --HTTPS--> Backend JejakPangan  POST /iot/results
//
// Kenapa jembatan, bukan Backend yang subscribe langsung: Backend berjalan di
// hosting (internet), broker di LAN, dan dokumen RiceGrader melarang port 1883
// dibuka ke internet (bagian 3.3 dan 13.1). Jembatan hanya membuat koneksi
// KELUAR lewat HTTPS.
//
// Tidak ada data yang hilang:
//   - Sesi persisten (clean:false, MQTT_CLIENT_ID tetap) + subscribe QoS 1.
//     Selama jembatan mati, Mosquitto menahan pesan (persistence true di server
//     RiceGrader, dokumen bagian 4.6).
//   - PUBACK baru dikirim setelah Backend menjawab. Selama Backend atau internet
//     tidak bisa dihubungi, pesan dicoba ulang (jeda naik sampai 60 detik) dan
//     pesan berikutnya menunggu di broker, urutannya tetap.
//   - ingestId = <device_id>:<sample_id>. Kiriman ulang tidak menggandakan data
//     (Backend: ON CONFLICT (ingest_id) DO NOTHING), sama seperti
//     UNIQUE(device_id, sample_id) di SQLite RiceGrader.
//   - Pesan yang terus membuat Backend error 5xx dipindah ke ANTREAN_GAGAL
//     (JSON Lines) setelah BATAS_5XX percobaan, supaya tidak memblokir pesan
//     lain. Isinya bisa dikirim ulang manual.
//
// Pemetaan payload v1 ke kontrak POST /iot/results (Backend/README.md):
//   moisture.value                 -> metrics.moistureContentPct
//   classification intact / total  -> metrics.headRicePct
//   classification broken / total  -> metrics.brokenGrainPct
//   classification menir / total   -> metrics.menirPct
//   classification.total_grains    -> grainCount
//   timestamp                      -> recordedAt
//   yellow, damaged                -> TIDAK dikirim sebagai metrik: belum ada metrik aktif untuknya
//                                     di metric_definitions (menambahkannya mengubah isi hash).
//   batch_id RiceGrader            -> TIDAK dikirim: bukan batch JejakPangan. Backend memakai batch
//                                     yang sedang digiling di perangkat ini, jadi MILL_DEVICE_ID
//                                     di Backend harus sama dengan DEVICE_ID Raspberry Pi.
// Persentase dihitung dari jumlah butir (object_count, dokumen bagian 10.2),
// sedangkan SNI 6128:2020 berbasis bobot.
//
// Payload yang tidak sesuai dokumen tetap dikirim, beserta payload aslinya:
// Backend menolaknya (400) dan menyimpannya di orphan_readings. Dengan begitu
// kiriman perangkat yang salah terlihat dari JejakPangan, tidak hilang diam-diam.
//
// Env:
//   JP_API_URL       URL API Backend, contoh https://domain-anda/api/v1   (wajib)
//   JP_IOT_KEY       sama dengan IOT_API_KEY di Backend                      (wajib)
//   MQTT_URL         default mqtt://127.0.0.1:1883
//   MQTT_USER, MQTT_PASSWORD   akun Mosquitto khusus jembatan (ACL: topic read ricegrader/+/telemetry)
//   MQTT_TOPIC       default ricegrader/+/telemetry
//   MQTT_CLIENT_ID   default jejakpangan-jembatan. Harus tetap, karena ini kunci sesi persisten.
//                    Jalankan hanya satu instance per clientId.
//   ANTREAN_GAGAL    default ./gagal-kirim.jsonl
//
//   node jembatan-ricegrader.mjs            berjalan terus (pasang sebagai service systemd)
//   node jembatan-ricegrader.mjs --contoh   cetak hasil pemetaan contoh payload dokumen, tanpa koneksi
//
// Cara pasang lengkap: Backend/README.md, bagian "Jembatan RiceGrader".
import { appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import mqtt from 'mqtt';

export const METRIK_DIKIRIM = ['moistureContentPct', 'headRicePct', 'brokenGrainPct', 'menirPct'];
const KATEGORI = ['intact', 'broken', 'menir', 'yellow', 'damaged'];
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const BATAS_5XX = 30;

const bulat2 = (x) => Math.round(x * 100) / 100;
const sha = (s) => createHash('sha256').update(s).digest('hex');
// Tanpa regex (mencegah backtracking); skrip ini berdiri sendiri di Pi, jadi
// tidak meng-import Backend/src/lib/url.js.
const tanpaGarisMiringAkhir = (s) => {
  let akhir = s.length;
  while (akhir > 0 && s[akhir - 1] === '/') akhir -= 1;
  return s.slice(0, akhir);
};

// ricegrader/<device_id>/telemetry -> <device_id>
export function deviceDariTopik(topic) {
  const p = String(topic).split('/');
  return p.length >= 3 && p.at(-1) === 'telemetry' && p.at(-2) ? p.at(-2) : null;
}

// Stabil untuk sampel yang sama dan maksimal 64 karakter (batas Backend).
export function ingestIdUntuk(deviceId, sampleId) {
  const id = `${deviceId}:${sampleId}`;
  return id.length <= 64 ? id : `rg-${sha(id).slice(0, 40)}`;
}

// Payload telemetry RiceGrader v1 -> body POST /iot/results.
export function petakan(topic, teks) {
  const deviceTopik = deviceDariTopik(topic);
  let p = null;
  try {
    p = JSON.parse(teks);
  } catch {
    // ditangani sebagai masalah di bawah
  }

  const masalah = [];
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    masalah.push('payload bukan objek JSON');
  } else {
    if (p.schema_version !== 1) masalah.push(`schema_version ${JSON.stringify(p.schema_version)} tidak didukung (harus 1)`);
    if (typeof p.device_id !== 'string' || !p.device_id) masalah.push('device_id kosong');
    else if (deviceTopik && p.device_id !== deviceTopik) masalah.push(`device_id payload (${p.device_id}) beda dengan topik (${deviceTopik})`);
    if (typeof p.sample_id !== 'string' || !p.sample_id) masalah.push('sample_id kosong');
    if (typeof p.timestamp !== 'string' || !ISO_8601.test(p.timestamp) || Number.isNaN(Date.parse(p.timestamp))) {
      masalah.push('timestamp bukan waktu ISO 8601 (contoh 2026-11-27T13:00:00.000Z)');
    }
    if (!Number.isFinite(p.moisture?.value)) masalah.push('moisture.value bukan angka');
    else if (p.moisture.unit !== undefined && p.moisture.unit !== 'percent') masalah.push(`moisture.unit "${p.moisture.unit}" (harus percent)`);
    const k = p.classification ?? {};
    if (!Number.isInteger(k.total_grains) || k.total_grains <= 0) masalah.push('classification.total_grains harus bilangan bulat > 0');
    for (const c of KATEGORI) {
      if (!Number.isInteger(k[c]) || k[c] < 0) masalah.push(`classification.${c} harus bilangan bulat >= 0`);
    }
    if (!masalah.length) {
      const jumlah = KATEGORI.reduce((s, c) => s + k[c], 0);
      if (jumlah > k.total_grains) masalah.push(`jumlah kategori (${jumlah}) melebihi total_grains (${k.total_grains})`);
    }
  }

  const deviceId = (typeof p?.device_id === 'string' && p.device_id) || deviceTopik || 'tidak-diketahui';
  if (masalah.length) {
    const sampel = typeof p?.sample_id === 'string' && p.sample_id ? p.sample_id : `sha-${sha(String(teks)).slice(0, 16)}`;
    return {
      ok: false,
      deviceId,
      masalah,
      body: { deviceId, ingestId: ingestIdUntuk(deviceId, sampel), ricegrader: { topic, masalah, payload: p ?? String(teks).slice(0, 2000) } },
    };
  }

  const k = p.classification;
  const pct = (c) => bulat2((k[c] / k.total_grains) * 100);
  return {
    ok: true,
    deviceId,
    masalah,
    body: {
      deviceId,
      ingestId: ingestIdUntuk(deviceId, p.sample_id),
      recordedAt: new Date(p.timestamp).toISOString(),
      grainCount: k.total_grains,
      metrics: {
        moistureContentPct: bulat2(p.moisture.value),
        headRicePct: pct('intact'),
        brokenGrainPct: pct('broken'),
        menirPct: pct('menir'),
      },
      // Dibuang validasi Backend saat diterima; ikut tersimpan di orphan_readings bila ditolak.
      ricegrader: {
        batchId: p.batch_id ?? null,
        sampleId: p.sample_id,
        yellowPct: pct('yellow'),
        damagedPct: pct('damaged'),
        basis: p.classification_percentage_basis ?? 'object_count',
        modelVersion: p.processing?.model_version ?? null,
      },
    },
  };
}

// selesai = kirim PUBACK; ditolak = PUBACK juga (Backend sudah mencatatnya);
// ulangi = tahan PUBACK dan coba lagi. Kunci salah (401/403), URL salah (404),
// dan gangguan sementara tidak boleh membuang data.
export function nasibRespons(status) {
  if (status >= 200 && status < 300) return 'selesai';
  if ([401, 403, 404, 408, 429].includes(status) || status >= 500) return 'ulangi';
  return 'ditolak';
}

// Contoh payload dokumen RiceGrader bagian 9.3.
export const CONTOH_DOKUMEN = {
  schema_version: 1,
  device_id: 'ricegrader-001',
  batch_id: 'BATCH-20261127-001',
  sample_id: 'SAMPLE-1795621920005',
  timestamp: '2026-11-27T13:00:00.000Z',
  moisture: { value: 13.5, unit: 'percent' },
  classification: { total_grains: 1000, intact: 720, broken: 180, menir: 70, yellow: 20, damaged: 10 },
  classification_percentage: { intact: 72.0, broken: 18.0, menir: 7.0, yellow: 2.0, damaged: 1.0 },
  classification_percentage_basis: 'object_count',
  processing: { model_version: '1.0.0', average_confidence: 0.94, processing_duration_ms: 150 },
};

// ── Proses berjalan ─────────────────────────────────────────────────────
const log = (s) => console.log(`${new Date().toISOString()} ${s}`);
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
const lokal = (host) => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/.test(host);

async function panggil(api, kunci, metode, jalur, body) {
  const res = await fetch(`${api}${jalur}`, {
    method: metode,
    headers: { 'Content-Type': 'application/json', 'X-IoT-Key': kunci },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

function ringkasGalat(json) {
  const detail = json?.error?.details;
  const rinci = Array.isArray(detail) ? detail.map((d) => `${d.field}: ${d.message}`).join('; ') : '';
  return [json?.message, rinci].filter(Boolean).join(' | ') || '(tanpa pesan)';
}

function laporDiterima(hasil, status, json) {
  const d = json?.data ?? {};
  const label = `[${hasil.deviceId}] sampel ${hasil.body.ricegrader?.sampleId ?? hasil.body.ingestId}`;
  if (status === 200 || d.duplicate) return log(`${label}: sudah pernah diterima (kiriman ulang), diabaikan.`);
  if (status === 202 || d.stored === false) {
    const saran =
      d.reason === 'tidak_ada_batch_aktif'
        ? ` Tidak ada batch yang sedang digiling di perangkat ${hasil.deviceId}: mulai penggilingan di aplikasi dulu, dan pastikan MILL_DEVICE_ID Backend = ${hasil.deviceId}.`
        : '';
    return log(`${label}: diterima tapi tidak dipakai (${d.reason ?? json?.message}).${saran}`);
  }
  const f = d.finalization;
  const lanjut = !f
    ? ''
    : f.finalized
      ? ` Batch difinalisasi (${f.outcome}).`
      : f.missingParams?.length
        ? ` Menunggu parameter yang diisi manual: ${f.missingParams.join(', ')}.`
        : ` Belum difinalisasi (${f.waitingFor ?? '-'}).`;
  const anomali = d.anomalies?.length ? ` Anomali: ${d.anomalies.map((a) => a.metricKey).join(', ')}.` : '';
  log(`${label}: tersimpan ke batch #${d.tokenId}.${anomali}${lanjut}`);
}

// Jumlah percobaan per pesan, bertahan saat broker mengirim ulang pesan yang
// sama setelah tersambung ulang. Tanpa ini, BATAS_5XX tidak pernah tercapai.
const percobaanPesan = new Map();

// Hasil: 'selesai' = boleh kirim PUBACK; 'basi' = koneksi MQTT sudah berganti
// selama pesan diproses, jadi PUBACK tidak boleh dikirim lewat koneksi baru
// (bisa meng-ack kiriman ulang yang belum tersimpan). Broker mengirim ulang
// pesan itu dan Backend menjawabnya sebagai duplikat.
async function proses(packet, { api, kunci, antreanGagal, masihSah }) {
  const teks = packet.payload.toString('utf8');
  const hasil = petakan(packet.topic, teks);
  const kunciPesan = hasil.body.ingestId;
  if (!hasil.ok && !percobaanPesan.has(kunciPesan)) {
    log(`[${hasil.deviceId}] payload tidak sesuai dokumen RiceGrader v1: ${hasil.masalah.join('; ')}. Tetap dikirim supaya tercatat di orphan_readings JejakPangan.`);
  }
  const tuntas = () => {
    percobaanPesan.delete(kunciPesan);
    return masihSah() ? 'selesai' : 'basi';
  };

  for (;;) {
    const percobaan = (percobaanPesan.get(kunciPesan) ?? 0) + 1;
    percobaanPesan.set(kunciPesan, percobaan);
    let respons = null;
    let galat = null;
    try {
      respons = await panggil(api, kunci, 'POST', '/iot/results', hasil.body);
    } catch (err) {
      galat = err;
    }
    const nasib = galat ? 'ulangi' : nasibRespons(respons.status);
    if (nasib === 'selesai') {
      laporDiterima(hasil, respons.status, respons.json);
      return tuntas();
    }
    if (nasib === 'ditolak') {
      log(`[${hasil.deviceId}] ditolak Backend (HTTP ${respons.status}): ${ringkasGalat(respons.json)}. Backend sudah mencatatnya.`);
      return tuntas();
    }

    const alasan = galat
      ? `Backend tidak bisa dihubungi (${galat.cause?.code ?? galat.name})`
      : respons.status === 401 || respons.status === 403
        ? 'X-IoT-Key ditolak: samakan JP_IOT_KEY dengan IOT_API_KEY Backend'
        : respons.status === 404
          ? 'alamat tidak ditemukan: JP_API_URL harus diakhiri /api/v1'
          : `HTTP ${respons.status}`;
    if (!galat && respons.status >= 500 && percobaan >= BATAS_5XX) {
      appendFileSync(antreanGagal, `${JSON.stringify({ waktu: new Date().toISOString(), topic: packet.topic, payload: teks, alasan })}\n`);
      log(`[${hasil.deviceId}] ${alasan} sebanyak ${percobaan} kali. Pesan dipindah ke ${antreanGagal} supaya tidak memblokir pesan lain.`);
      return tuntas();
    }
    const tunggu = Math.min(60, 2 ** Math.min(percobaan, 6));
    log(`[${hasil.deviceId}] ${alasan}; percobaan ke-${percobaan}, diulang dalam ${tunggu} detik. Pesan berikutnya menunggu di broker.`);
    await jeda(tunggu * 1000);
    if (!masihSah()) {
      log(`[${hasil.deviceId}] koneksi MQTT berganti selama menunggu; broker akan mengirim ulang pesan ini.`);
      return 'basi';
    }
  }
}

async function cekAwal(api, kunci) {
  try {
    const { status, json } = await panggil(api, kunci, 'GET', '/metrics/definitions');
    if (status !== 200 || !Array.isArray(json?.data)) {
      log(`PERINGATAN: GET /metrics/definitions menjawab HTTP ${status}. Periksa JP_API_URL.`);
    } else {
      const aktif = new Set(json.data.filter((d) => d.isActive).map((d) => d.key));
      const mati = METRIK_DIKIRIM.filter((k) => !aktif.has(k));
      if (mati.length) log(`PERINGATAN: metrik ${mati.join(', ')} tidak aktif di Backend; setiap hasil akan ditolak.`);
      else log(`Backend terjangkau; metrik ${METRIK_DIKIRIM.join(', ')} aktif.`);
    }
    const kunciCek = await panggil(api, kunci, 'GET', '/iot/devices/cek-jembatan/state');
    if (kunciCek.status === 401) log('PERINGATAN: X-IoT-Key ditolak Backend. Samakan JP_IOT_KEY dengan IOT_API_KEY Backend.');
  } catch (err) {
    log(`PERINGATAN: Backend belum bisa dihubungi (${err.cause?.code ?? err.message}). Pesan akan dicoba ulang sampai tersambung.`);
  }
}

async function main() {
  const { values: opsi } = parseArgs({ options: { contoh: { type: 'boolean', default: false } } });
  if (opsi.contoh) {
    console.log(JSON.stringify(petakan('ricegrader/ricegrader-001/telemetry', JSON.stringify(CONTOH_DOKUMEN)), null, 2));
    return;
  }

  const api = tanpaGarisMiringAkhir(process.env.JP_API_URL ?? '');
  const kunci = process.env.JP_IOT_KEY ?? '';
  if (!api || !kunci) {
    console.error('JP_API_URL dan JP_IOT_KEY wajib diisi. Lihat Backend/README.md, bagian "Jembatan RiceGrader".');
    process.exit(2);
  }
  const host = new URL(api).hostname;
  if (new URL(api).protocol === 'http:' && !lokal(host)) {
    log(`PERINGATAN: JP_API_URL memakai http:// ke ${host}; X-IoT-Key terkirim tanpa enkripsi. Pakai https://.`);
  }
  const antreanGagal = path.resolve(process.env.ANTREAN_GAGAL ?? 'gagal-kirim.jsonl');
  const topik = process.env.MQTT_TOPIC ?? 'ricegrader/+/telemetry';
  const mqttUrl = process.env.MQTT_URL ?? 'mqtt://127.0.0.1:1883';

  await cekAwal(api, kunci);

  const client = mqtt.connect(mqttUrl, {
    clientId: process.env.MQTT_CLIENT_ID ?? 'jejakpangan-jembatan',
    clean: false,
    username: process.env.MQTT_USER || undefined,
    password: process.env.MQTT_PASSWORD || undefined,
    reconnectPeriod: 5_000,
    connectTimeout: 10_000,
  });

  // PUBACK baru dikirim setelah `selesai()` dipanggil, dan mqtt.js memproses
  // paket masuk satu per satu (handlers/publish.js). Inilah yang membuat broker
  // menahan pesan selama Backend belum menjawab. Efek sampingnya, PINGRESP ikut
  // tertahan: saat Backend lama mati, mqtt.js memutus koneksi karena keepalive
  // lalu tersambung ulang. Karena itu setiap pesan memegang nomor generasi
  // koneksinya, dan `selesai()` milik koneksi lama tidak pernah dipanggil.
  let generasi = 0;
  client.on('close', () => {
    generasi += 1;
  });
  client.handleMessage = (packet, selesai) => {
    const milik = generasi;
    const masihSah = () => milik === generasi;
    proses(packet, { api, kunci, antreanGagal, masihSah })
      .then((hasil) => {
        if (hasil !== 'basi') selesai();
      })
      .catch((err) => {
        appendFileSync(antreanGagal, `${JSON.stringify({ waktu: new Date().toISOString(), topic: packet.topic, payload: packet.payload.toString('utf8'), alasan: err.message })}\n`);
        log(`Galat tak terduga (${err.message}); pesan disimpan di ${antreanGagal}.`);
        if (masihSah()) selesai();
      });
  };

  client.on('connect', (connack) => {
    log(`MQTT tersambung ke ${new URL(mqttUrl).host} (sesi ${connack.sessionPresent ? 'dilanjutkan, pesan tertahan akan dikirim' : 'baru'}).`);
    client.subscribe(topik, { qos: 1 }, (err, granted) => {
      if (err) return log(`Gagal subscribe ${topik}: ${err.message}`);
      if (granted?.[0]?.qos === 128) return log(`Subscribe ${topik} ditolak broker: periksa ACL akun ${process.env.MQTT_USER ?? '(tanpa user)'}.`);
      log(`Mendengarkan ${topik} -> ${api}/iot/results`);
    });
  });
  client.on('offline', () => log('MQTT terputus; mencoba tersambung ulang.'));
  client.on('error', (err) => {
    if (err.message === 'Keepalive timeout') log('MQTT tersambung ulang (keepalive habis karena masih menunggu Backend).');
    else log(`MQTT error: ${err.message}`);
  });

  const berhenti = () => {
    log('Berhenti. Pesan yang belum selesai akan dikirim ulang broker saat jembatan jalan lagi.');
    client.end(true, () => process.exit(0));
  };
  process.on('SIGINT', berhenti);
  process.on('SIGTERM', berhenti);
}

const dijalankanLangsung = (() => {
  if (!process.argv[1]) return false;
  const a = path.resolve(process.argv[1]);
  const b = fileURLToPath(import.meta.url);
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
})();
if (dijalankanLangsung) await main();
