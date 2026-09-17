import { timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { unauthorized } from '../lib/errors.js';

// Gateway Raspberry Pi memakai API key, bukan JWT -- perangkat tidak punya
// sesi. Perbandingan dibuat timing-safe supaya key tidak bisa ditebak
// karakter per karakter dari selisih waktu respons.
export function requireIotKey(req, _res, next) {
  const provided = req.get('X-IoT-Key') ?? '';
  const expected = config.IOT_API_KEY;

  const a = Buffer.from(provided);
  const b = Buffer.from(expected);

  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return next(unauthorized('Header X-IoT-Key tidak valid'));
  }

  return next();
}
