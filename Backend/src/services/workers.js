import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { advanceQueue, alertSilentSensors, finalizeTimedOut } from './milling.js';
import { retryPendingCommits } from './commit.js';

// Pekerjaan latar yang tidak dipicu request:
//   - antrean      : jaring pengaman kalau batch berikutnya belum jalan (mis.
//                    server sempat mati tepat setelah batch sebelumnya selesai)
//   - timeout IoT  : AC-13, batch diproses tanpa data IoT setelah 5 menit
//   - sensor diam  : F-08, tidak ada reading > 5 menit saat batch aktif
//   - retry commit : batch lolos mutu yang gagal dicatat ke blockchain
//
// Semua pekerjaan idempoten dan dijaga kunci di database, jadi aman kalau
// suatu saat backend dijalankan lebih dari satu instance.

let timer = null;
let berjalan = false;

async function tugas(nama, fn) {
  try {
    await fn();
  } catch (err) {
    logger.error({ err: err.message, tugas: nama }, 'Pekerjaan latar gagal');
  }
}

export async function tick() {
  if (berjalan) return;
  berjalan = true;
  try {
    await tugas('antrean', advanceQueue);
    await tugas('timeout IoT', finalizeTimedOut);
    await tugas('sensor diam', alertSilentSensors);
    await tugas('retry commit', retryPendingCommits);
  } finally {
    berjalan = false;
  }
}

export function startWorkers() {
  if (!config.WORKERS_ENABLED) {
    logger.info('WORKERS_ENABLED=false: pekerjaan latar tidak dijalankan');
    return;
  }
  timer = setInterval(tick, config.WORKER_INTERVAL_SEC * 1000);
  setTimeout(tick, 2000).unref();
}

export function stopWorkers() {
  if (timer) clearInterval(timer);
  timer = null;
}
