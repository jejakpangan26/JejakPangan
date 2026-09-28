// Simulator gateway IoT JejakPangan -- meniru perilaku Raspberry Pi di pabrik
// lewat MQTT, supaya alur daftar batch -> giling -> uji mutu -> blockchain bisa
// diuji tanpa perangkat keras.
//
//   node Backend/scripts/simulate-device.mjs [--profile premium] [--fast]
//
// Opsi:
//   --profile   premium | medium1 | medium2 | below | incomplete   (default premium)
//   --fast      reading tiap 2 detik dan hasil akhir setelah 10 detik
//   --device    ID perangkat (default gateway-01, harus sama dengan MILL_DEVICE_ID)
//   --manual    jangan kirim hasil otomatis; tunggu perintah "finalize"
//               (dikirim backend saat operator menekan "Giling Selesai")
//
// Env: MQTT_URL (default mqtt://127.0.0.1:1883), MQTT_USERNAME, MQTT_PASSWORD,
//      MQTT_TOPIC_PREFIX (default jejakpangan)
//
// Perilaku yang ditiru, sesuai kontrak di Backend/README.md:
//   - Last Will di .../status {online:false}; saat tersambung kirim {online:true}
//   - subscribe .../state (retained) untuk tahu batch aktif, dan .../cmd
//   - selama ada batch aktif: kirim .../readings tiap interval
//   - "Selesai Checking": kirim .../result berisi seluruh parameter mutu
import { parseArgs } from 'node:util';
import mqtt from 'mqtt';

const { values: opsi } = parseArgs({
  options: {
    profile: { type: 'string', default: 'premium' },
    fast: { type: 'boolean', default: false },
    device: { type: 'string', default: 'gateway-01' },
    manual: { type: 'boolean', default: false },
  },
});

const PROFIL = {
  premium: { moistureContentPct: 13.2, millingDegreePct: 100, headRicePct: 88.4, brokenGrainPct: 10.2, menirPct: 0.3, paddyGrainPer100g: 0, foreignMatterPct: 0.01 },
  medium1: { moistureContentPct: 13.8, millingDegreePct: 100, headRicePct: 82.1, brokenGrainPct: 16.5, menirPct: 1.4, paddyGrainPer100g: 2, foreignMatterPct: 0.04 },
  medium2: { moistureContentPct: 13.9, millingDegreePct: 100, headRicePct: 76.3, brokenGrainPct: 21.0, menirPct: 4.2, paddyGrainPer100g: 3, foreignMatterPct: 0.15 },
  below: { moistureContentPct: 15.1, millingDegreePct: 97.5, headRicePct: 70.2, brokenGrainPct: 26.4, menirPct: 6.1, paddyGrainPer100g: 5, foreignMatterPct: 0.3 },
  // Kamera tidak menghitung butir gabah: QA harus mengisinya manual.
  incomplete: { moistureContentPct: 13.5, millingDegreePct: 100, headRicePct: 86.0, brokenGrainPct: 12.0, menirPct: 0.4, foreignMatterPct: 0.015 },
};

const profil = PROFIL[opsi.profile];
if (!profil) {
  console.error(`Profil tidak dikenal: ${opsi.profile}. Pilihan: ${Object.keys(PROFIL).join(', ')}`);
  process.exit(1);
}

const prefix = process.env.MQTT_TOPIC_PREFIX ?? 'jejakpangan';
const deviceId = opsi.device;
const topik = (k) => `${prefix}/devices/${deviceId}/${k}`;
const intervalMs = opsi.fast ? 2000 : 30_000;
const hasilSetelahMs = opsi.fast ? 10_000 : 120_000;

const client = mqtt.connect(process.env.MQTT_URL ?? 'mqtt://127.0.0.1:1883', {
  clientId: `sim-${deviceId}`,
  username: process.env.MQTT_USERNAME || undefined,
  password: process.env.MQTT_PASSWORD || undefined,
  will: { topic: topik('status'), payload: JSON.stringify({ online: false }), qos: 1, retain: true },
});

let aktif = null;
let timerReading = null;
let timerHasil = null;
let berat = 0;
let urutan = 0;

const acak = (nilai, sebaran) => Number((nilai + (Math.random() - 0.5) * 2 * sebaran).toFixed(2));
const kirim = (k, payload) => client.publish(topik(k), JSON.stringify(payload), { qos: 1 });

function mulai(batch) {
  berhenti();
  aktif = batch;
  berat = 0;
  console.log(`▶ batch #${batch.tokenId} aktif, mulai mengirim reading tiap ${intervalMs / 1000} detik`);

  timerReading = setInterval(() => {
    berat = Math.min(berat + acak(12, 3), 480);
    urutan += 1;
    kirim('readings', {
      ingestId: `${deviceId}-${Date.now()}-${urutan}`,
      recordedAt: new Date().toISOString(),
      batchId: batch.tokenId,
      metrics: {
        moistureContentPct: acak(profil.moistureContentPct, 0.2),
        weightKg: Number(berat.toFixed(2)),
        temperatureC: acak(29, 1.5),
        humidityPct: acak(65, 4),
      },
    });
  }, intervalMs);

  if (!opsi.manual) timerHasil = setTimeout(() => kirimHasil('otomatis'), hasilSetelahMs);
}

function kirimHasil(pemicu) {
  if (!aktif) return;
  clearTimeout(timerHasil);
  const metrics = { ...profil, weightKg: Number((berat || 250).toFixed(2)) };
  kirim('result', {
    ingestId: `${deviceId}-result-${aktif.tokenId}-${Date.now()}`,
    recordedAt: new Date().toISOString(),
    batchId: aktif.tokenId,
    grainCount: 50,
    metrics,
  });
  console.log(`■ hasil akhir batch #${aktif.tokenId} dikirim (${pemicu}, profil ${opsi.profile})`);
}

function berhenti() {
  clearInterval(timerReading);
  clearTimeout(timerHasil);
  timerReading = null;
  timerHasil = null;
  aktif = null;
}

client.on('connect', () => {
  console.log(`Tersambung sebagai ${deviceId}. Menunggu batch aktif...`);
  client.publish(topik('status'), JSON.stringify({ online: true, firmware: 'simulator' }), { qos: 1, retain: true });
  client.subscribe([topik('state'), topik('cmd')], { qos: 1 });
});

client.on('message', (topic, buf) => {
  let pesan;
  try {
    pesan = JSON.parse(buf.toString('utf8'));
  } catch {
    return;
  }

  if (topic === topik('state')) {
    if (pesan.activeBatch && pesan.activeBatch.tokenId !== aktif?.tokenId) mulai(pesan.activeBatch);
    if (!pesan.activeBatch && aktif) {
      console.log(`□ tidak ada batch aktif`);
      berhenti();
    }
    return;
  }

  console.log(`← perintah ${pesan.cmd} untuk batch #${pesan.batchId}`);
  if (pesan.cmd === 'start' && pesan.batchId !== aktif?.tokenId) mulai({ tokenId: pesan.batchId, batchUuid: pesan.batchUuid });
  if (pesan.cmd === 'finalize' && aktif?.tokenId === pesan.batchId) kirimHasil('perintah finalize');
  if (pesan.cmd === 'stop' && aktif?.tokenId === pesan.batchId) berhenti();
});

client.on('error', (err) => console.error('MQTT error:', err.message));

process.on('SIGINT', () => {
  client.publish(topik('status'), JSON.stringify({ online: false }), { qos: 1, retain: true }, () => client.end(false, () => process.exit(0)));
});
