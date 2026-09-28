import { verifyToken } from '../auth/index.js';
import { unauthorized, forbidden } from '../lib/errors.js';

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(unauthorized('Header Authorization: Bearer <token> tidak ditemukan'));
  }

  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, role: payload.role, name: payload.name, method: payload.idp ?? null };
    return next();
  } catch (err) {
    const message =
      err.name === 'TokenExpiredError'
        ? 'Sesi berakhir. Silakan masuk kembali.'
        : 'Token tidak valid';
    return next(unauthorized(message));
  }
}

// Dipakai sebagai requireRole('admin') atau requireRole('farmer', 'admin').
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(forbidden(`Endpoint ini hanya untuk role: ${roles.join(', ')}`));
    }
    return next();
  };
}
