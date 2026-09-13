import { AppError } from '../lib/errors.js';
import { fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Endpoint ${req.method} ${req.originalUrl} tidak ada`));
}

// eslint-disable-next-line no-unused-vars -- Express mengenali error handler dari 4 argumen
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    if (err.status >= 500) logger.error({ err }, err.message);
    return fail(res, err.status, err.code, err.message, err.details);
  }

  // Apa pun yang sampai sini adalah bug, bukan kondisi yang diperkirakan.
  // Log lengkap untuk kita, pesan generik untuk pemanggil.
  logger.error({ err, path: req.originalUrl }, 'Error tak tertangani');

  return fail(
    res,
    500,
    'INTERNAL_ERROR',
    'Terjadi kesalahan di server. Tim sudah dicatat lognya.',
    config.isProd ? null : { message: err.message, stack: err.stack?.split('\n').slice(0, 5) }
  );
}
