import { createApp } from './app.js';
import { config } from './config.js';
import { logger } from './lib/logger.js';
import { pool } from './db/pool.js';
import { chain } from './services/chain/index.js';
import { authProvider } from './auth/index.js';

const app = createApp();

const server = app.listen(config.PORT, () => {
  logger.info(
    `JejakPangan API siap di http://localhost:${config.PORT}/api/v1  ` +
      `[auth=${authProvider.id}, chain=${chain.mode}, env=${config.NODE_ENV}]`
  );
});

// Berhenti dengan rapi: tolak koneksi baru, selesaikan yang sedang jalan,
// lalu tutup pool. Tanpa ini, restart saat deploy bisa memutus request
// yang sedang menulis ke database.
const shutdown = async (signal) => {
  logger.info(`${signal} diterima, menutup server...`);
  server.close(async () => {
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
