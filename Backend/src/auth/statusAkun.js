import { AppError, unauthorized } from '../lib/errors.js';

// Dipanggil setiap provider login SETELAH kredensial terbukti benar, supaya
// pesan status akun tidak bisa dipakai menebak nomor HP atau wallet mana yang
// terdaftar.
export function pastikanAkunBolehMasuk(user) {
  if (user.status === 'pending') {
    throw new AppError(
      403,
      'ACCOUNT_PENDING',
      'Pendaftaran Anda masih menunggu persetujuan Admin JejakPangan. Coba masuk lagi setelah disetujui.'
    );
  }
  if (user.status === 'rejected') {
    throw new AppError(
      403,
      'ACCOUNT_REJECTED',
      'Pendaftaran Anda ditolak Admin JejakPangan. Hubungi admin JejakPangan untuk informasi lebih lanjut.'
    );
  }
  if (!user.is_active) {
    throw unauthorized('Akun dinonaktifkan. Hubungi admin JejakPangan.');
  }
}
