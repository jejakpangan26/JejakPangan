// Aturan sesi login (keputusan Hans, 2026-11-28, diperbarui 2026-12-22):
// - Sesi berlaku paling lama 1 jam sejak login, apa pun masa berlaku token
//   dari server (diambil yang lebih cepat habis). Aktivitas tidak
//   memperpanjangnya.
// - Disimpan di localStorage dan dipakai bersama semua tab. Lihat
//   store/useAuthStore.js.
export const BATAS_SESI_MS = 60 * 60 * 1000;

// Peringatan muncul 5 menit sebelum sesi habis (D9), supaya isian formulir
// sempat disimpan. Sesi tidak diperpanjang: itu menunggu keputusan Hans.
export const PERINGATAN_SESI_MS = 5 * 60 * 1000;

// Membaca klaim `exp` (detik) dari JWT tanpa memverifikasi tanda tangan --
// verifikasi tetap tugas server di setiap request. null bila tidak terbaca.
export function expDariToken(token) {
  try {
    const bagian = String(token).split('.')[1];
    if (!bagian) return null;
    const json = atob(bagian.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = JSON.parse(json).exp;
    return Number.isFinite(exp) ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export function hitungKedaluwarsa(token, sekarang = Date.now()) {
  const batas = sekarang + BATAS_SESI_MS;
  const exp = expDariToken(token);
  return exp ? Math.min(exp, batas) : batas;
}

export function sesiBerlaku(token, kedaluwarsa, sekarang = Date.now()) {
  return Boolean(token) && Number.isFinite(kedaluwarsa) && sekarang < kedaluwarsa;
}

export function perluPeringatanSesi(token, kedaluwarsa, sekarang = Date.now()) {
  return sesiBerlaku(token, kedaluwarsa, sekarang) && kedaluwarsa - sekarang <= PERINGATAN_SESI_MS;
}

// "4 menit" atau "kurang dari 1 menit" (dibulatkan ke bawah, supaya tidak
// menjanjikan waktu lebih lama dari sisanya).
export function teksSisaSesi(kedaluwarsa, sekarang = Date.now()) {
  const menit = Math.floor((kedaluwarsa - sekarang) / 60_000);
  return menit < 1 ? 'kurang dari 1 menit' : `${menit} menit`;
}
