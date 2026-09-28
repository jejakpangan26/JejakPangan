import { createApp } from './app.js';
import { config } from './config.js';
import { logger } from './lib/logger.js';
import { pool } from './db/pool.js';
import { chain } from './services/chain/index.js';
import { enabledProviders } from './auth/index.js';
import { ingestReading, ingestResult, ingestStatus } from './services/iot.js';
import { startMqtt, stopMqtt } from './services/mqtt.js';
import { startWorkers, stopWorkers } from './services/workers.js';
import { closeCache } from './services/cache.js';

const app = createApp();

const server = app.listen(config.PORT, () => {
  logger.info(
    `JejakPangan API siap di http://localhost:${config.PORT}/api/v1  ` +
      `[auth=${enabledProviders.join('+')}, chain=${chain.mode}, mqtt=${config.MQTT_URL ? 'on' : 'off'}, env=${config.NODE_ENV}]`
  );
});

// MQTT dan pekerja latar hanya hidup di proses server, bukan di createApp():
// test memakai app yang sama tanpa ikut menyalakan koneksi broker dan timer.
startMqtt({ readings: ingestReading, result: ingestResult, status: ingestStatus });
startWorkers();

// Berhenti dengan rapi: tolak koneksi baru, selesaikan yang sedang jalan,
// lalu tutup MQTT, cache, dan pool. Tanpa ini, restart saat deploy bisa
// memutus request yang sedang menulis ke database.
const shutdown = async (signal) => {
  logger.info(`${signal} diterima, menutup server...`);
  stopWorkers();
  server.close(async () => {
    await stopMqtt();
    await closeCache();
    await pool.end();
    logger.info('Server berhenti dengan rapi.');
    process.exit(0);
  });
  setTimeout(() => {
    logger.error('Shutdown melewati 10 detik, dipaksa berhenti.');
    process.exit(1);
  }, 10_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
