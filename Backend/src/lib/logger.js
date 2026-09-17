import pino from 'pino';
import { config } from '../config.js';

export const logger = pino({
  // Saat test, log dimatikan supaya output vitest tetap terbaca -- kegagalan
  // test yang sebenarnya tidak tenggelam di antara dump request.
  level: config.NODE_ENV === 'test' ? 'silent' : config.isProd ? 'info' : 'debug',
  // Jangan pernah menuliskan kredensial ke log.
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-iot-key"]',
      'req.body.pin',
      'req.body.password',
      'CHAIN_RECORDER_PRIVATE_KEY',
    ],
    censor: '[disensor]',
  },
  transport: config.isProd
    ? undefined
    : { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } },
});
