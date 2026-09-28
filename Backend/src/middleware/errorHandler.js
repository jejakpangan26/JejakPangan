import { AppError } from '../lib/errors.js';
import { fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Endpoint ${req.method} ${req.originalUrl} tidak ada`));
}

const PESAN_MULTER = {
  LIMIT_FILE_SIZE: 'Ukuran foto maksimal 5 MB per file',
  LIMIT_FILE_COUNT: 'Maksimal 5 foto per unggahan',
  LIMIT_UNEXPECTED_FILE: 'Nama field file tidak sesuai. Gunakan "photos" (atau "photo" untuk satu foto).',
};

// Error dari pustaka yang sebenarnya adalah kesalahan pemanggil, bukan bug
// server. Tanpa pemetaan ini, JSON rusak atau foto kebesaran dijawab 500.
function dariPustaka(err) {
  if (err.name === 'MulterError') {
    return new AppError(400, 'BAD_REQUEST', PESAN_MULTER[err.code] ?? `Unggahan ditolak: ${err.message}`);
  }
  if (err.type === 'entity.parse.failed') {
    return new AppError(400, 'BAD_REQUEST', 'Body request bukan JSON yang valid');
  }
  if (err.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Body request terlalu besar');
  }
  return null;
}

// eslint-disable-next-line no-unused-vars -- Express mengenali error handler dari 4 argumen
export function errorHandler(err, req, res, _next) {
  const dikenal = err instanceof AppError ? err : dariPustaka(err);

  if (dikenal) {
    if (dikenal.status >= 500) logger.error({ err }, dikenal.message);
    return fail(res, dikenal.status, dikenal.code, dikenal.message, dikenal.details);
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
