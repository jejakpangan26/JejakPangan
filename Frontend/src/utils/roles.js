// Role backend yang sah untuk akun, sesuai kontrak-api.md bagian 3
// (`routes/users.js:17`) dan user-flow.md bagian 1. Role lama `farmer` tidak
// termasuk -- akun itu tidak dipakai lagi (petani tidak punya akun sama
// sekali di sistem ini).
export const ROLES = {
  MILL_OPERATOR: 'mill_operator',
  DISTRIBUTOR: 'distributor',
  ADMIN: 'admin',
};

export const VALID_ROLES = Object.values(ROLES);

export function isValidRole(role) {
  return VALID_ROLES.includes(role);
}

// Tujuan setelah login per role, sesuai user-flow.md bagian 1 ("Aturan
// layar login (L02)"). mill_operator dan admin selalu ke tujuan tetap;
// hanya distributor yang mengikuti parameter `next` (dokumen tidak
// menyebutkan `next` untuk dua role lainnya).
export const ROLE_HOME = {
  [ROLES.MILL_OPERATOR]: '/pabrik',
  [ROLES.ADMIN]: '/admin',
  [ROLES.DISTRIBUTOR]: '/distributor',
};

// `next` hanya boleh path di dalam aplikasi ini: diawali satu "/", bukan
// "//" atau "/\" (dibaca browser sebagai alamat situs lain).
export function isPathInternal(path) {
  return typeof path === 'string' && /^\/(?![/\\])/.test(path);
}

export function getLoginDestination(role, nextPath) {
  if (role === ROLES.DISTRIBUTOR) {
    return isPathInternal(nextPath) ? nextPath : ROLE_HOME[ROLES.DISTRIBUTOR];
  }
  return ROLE_HOME[role] ?? '/login';
}

// Dua pintu masuk (keputusan Hans, 22 Desember 2026): Admin JejakPangan masuk
// di /admin/masuk, Admin Pabrik dan distributor di /login. Halaman di bawah
// /admin mengarahkan ke pintu admin bila sesi tidak ada.
export const HALAMAN_MASUK = '/login';
export const HALAMAN_MASUK_ADMIN = '/admin/masuk';

export function halamanMasukUntuk(pathname) {
  return /^\/admin(\/|$)/.test(pathname ?? '') ? HALAMAN_MASUK_ADMIN : HALAMAN_MASUK;
}

// Tombol di landing selama sesi masih aktif (keputusan Hans, 22 Desember 2026).
export const LABEL_KE_DASHBOARD = {
  [ROLES.MILL_OPERATOR]: 'Ke Dashboard Operator',
  [ROLES.ADMIN]: 'Ke Dashboard Admin',
  [ROLES.DISTRIBUTOR]: 'Ke Dashboard Distributor',
};
