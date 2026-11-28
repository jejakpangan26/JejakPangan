import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { config } from './config.js';
import { parseTrustProxy } from './lib/trustProxy.js';
import { logger } from './lib/logger.js';
import { router } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  // Supaya req.ip = IP pengunjung, bukan IP proxy hosting (pembatas login).
  app.set('trust proxy', parseTrustProxy(config.TRUST_PROXY));
  // CORP cross-origin: QR, foto, dan metadata dimuat lewat <img>/<a> dari
  // origin Frontend yang berbeda port/domain. Default helmet (same-origin)
  // membuat browser memblokirnya diam-diam.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-IoT-Key'],
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(pinoHttp({ logger }));

  // Semua endpoint diberi prefix versi, sesuai konvensi PRD 5.1.
  app.use('/api/v1', router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
