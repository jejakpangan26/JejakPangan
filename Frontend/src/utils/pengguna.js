// Bahasa admin untuk halaman Pengguna (/admin/pengguna): arti setiap
// peran dan cara masuknya. Keputusan Hans (22 Desember 2026): Admin Pabrik
// masuk dengan wallet atau nomor HP + PIN dan bisa mendaftar sendiri;
// distributor dengan nomor HP + PIN; Admin JejakPangan lewat /admin/masuk.
// Petani tidak punya akun.

export const PERAN = {
  mill_operator: {
    label: 'Admin Pabrik',
    tugas: 'Mendata petani, mendaftarkan batch, menjalankan penggilingan, dan mencatat batch ke blockchain.',
    masuk: 'wallet',
    caraMasuk: 'Masuk dengan wallet atau nomor HP + PIN. Bisa mendaftar sendiri lewat halaman Daftar.',
  },
  distributor: {
    label: 'Distributor',
    tugas: 'Memeriksa lalu menerima atau menolak batch saat serah terima dari pabrik.',
    masuk: 'phone_pin',
    caraMasuk: 'Masuk dengan nomor HP dan PIN 6 digit.',
  },
  admin: {
    label: 'Admin JejakPangan',
    tugas: 'Memantau seluruh sistem dan alat IoT, mengunduh laporan, mengelola akun, dan menyetujui pendaftaran Admin Pabrik.',
    masuk: 'phone_pin',
    caraMasuk: 'Masuk lewat halaman khusus admin dengan nomor HP dan PIN 6 digit.',
  },
};

// Urutan tab dan pilihan peran saat menambah akun.
export const URUTAN_PERAN = ['mill_operator', 'distributor', 'admin'];

export const METODE_MASUK = {
  phone_pin: 'Nomor HP + PIN',
  wallet: 'Wallet',
};

export function labelPeran(role) {
  return PERAN[role]?.label ?? role;
}

// Dua huruf untuk avatar: huruf depan dua kata pertama yang diawali huruf.
export function inisial(nama) {
  const kata = String(nama ?? '')
    .split(/\s+/)
    .map((k) => k.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean);
  if (!kata.length) return '?';
  return (kata[0][0] + (kata[1]?.[0] ?? '')).toUpperCase();
}

export function singkatWallet(alamat) {
  if (!alamat || alamat.length < 12) return alamat ?? '';
  return `${alamat.slice(0, 6)}…${alamat.slice(-4)}`;
}

// Cara akun ini masuk, untuk baris daftar pengguna.
export function kontakMasuk(user) {
  if (user?.walletAddress) return { metode: 'wallet', teks: `Wallet ${singkatWallet(user.walletAddress)}` };
  if (user?.phone) return { metode: 'phone_pin', teks: user.phone };
  return { metode: null, teks: 'Belum ada cara masuk' };
}

// Status pendaftaran mandiri Admin Pabrik.
export const STATUS_AKUN = {
  pending: { label: 'Menunggu persetujuan', kelas: 'bg-jp-amber-muda text-jp-hijau-tua' },
  rejected: { label: 'Ditolak', kelas: 'bg-jp-merah-muda text-jp-merah-tanah' },
};
