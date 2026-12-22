import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { config } from './config.js';
import { parseTrustProxy } from './lib/trustProxy.js';
import { pasangFrontend } from './lib/frontendStatic.js';
import { pasangPerlindungan } from './lib/lindungiSitus.js';
import { logger } from './lib/logger.js';
import { router } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const rootRepo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // Supaya req.ip = IP pengunjung, bukan IP proxy hosting (pembatas login).
  app.set('trust proxy', parseTrustProxy(config.TRUST_PROXY));
  // CORP cross-origin: QR, foto, dan metadata dimuat lewat <img>/<a> dari
  // origin Frontend yang berbeda port/domain. Default helmet (same-origin)
  // membuat browser memblokirnya diam-diam.
  //
  // Saat ikut menyajikan Frontend: CSP bawaan helmet (script/connect 'self')
  // memblokir Reown/WalletConnect, Google Fonts, dan tile OpenStreetMap, dan
  // COOP same-origin memutus popup wallet. Keduanya dilonggarkan hanya di mode
  // itu; mode API-saja tetap memakai default helmet.
  const sajikanFrontend = Boolean(config.FRONTEND_DIST);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      ...(sajikanFrontend && {
        contentSecurityPolicy: false,
        crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      }),
    })
  );
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-IoT-Key'],
    })
  );
  // Laporan QA, QA-01: noindex rute internal, dan Basic Auth di staging.
  pasangPerlindungan(app, { staging: config.STAGING, basicAuth: config.STAGING_BASIC_AUTH });
  app.use(express.json({ limit: '1mb' }));
  app.use(pinoHttp({ logger }));

  // Semua endpoint diberi prefix versi, sesuai konvensi PRD 5.1.
  // Respons API (sesi, data pengguna, batch) tidak boleh disimpan browser
  // atau CDN hosting. Rute yang memang aman di-cache (file IPFS, gambar QR)
  // menimpa header ini sendiri.
  app.use('/api/v1', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/v1', router);

  if (sajikanFrontend) {
    const dist = isAbsolute(config.FRONTEND_DIST) ? config.FRONTEND_DIST : join(rootRepo, config.FRONTEND_DIST);
    pasangFrontend(app, dist);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
