import { useEffect } from 'react';
import useAuthStore from '../store/useAuthStore';
import { sesiBerlaku } from '../utils/sesi';

// Sisa sambungan Reown/WalletConnect di localStorage. Dicek dulu supaya
// logout akun nomor HP tidak ikut mengunduh modul AppKit yang berat.
//
// Hanya sesi WalletConnect (wallet di HP) yang diputus. Login lewat extension
// browser tidak lewat AppKit, dan izin situs di MetaMask sengaja dibiarkan:
// mencabutnya membuat MetaMask meminta izin sambung lagi di setiap login
// (components/login/LoginWallet.jsx).
function adaSambunganWallet() {
  try {
    return Object.keys(localStorage).some((k) => /^(@appkit|wc@2|W3M|@w3m)/.test(k));
  } catch {
    return false;
  }
}

async function putuskanWallet() {
  if (!adaSambunganWallet()) return;
  try {
    const { appKit } = await import('./walletKit');
    await Promise.race([appKit.disconnect(), new Promise((r) => setTimeout(r, 3000))]);
  } catch {
    // Gagal memutus tidak menghalangi logout: sesi server sudah dibuang, dan
    // setiap login tetap meminta tanda tangan baru (LoginWallet.jsx).
  }
}

// Logout lengkap: buang sesi dulu (seketika, supaya rute terlindung langsung
// tertutup), lalu putus wallet di latar.
export function keluar(alasan = 'keluar') {
  useAuthStore.getState().logout(alasan);
  // Sengaja tidak ditunggu; putuskanWallet menangani kegagalannya sendiri.
  void putuskanWallet();
}

// Menutup sesi tepat saat batas 1 jam habis. Timer di tab latar bisa
// ditunda browser, jadi juga dicek saat tab kembali aktif dan saat halaman
// dipulihkan dari back-forward cache (tombol Back setelah keluar situs).
export function useJagaSesi() {
  const token = useAuthStore((s) => s.token);
  const kedaluwarsa = useAuthStore((s) => s.kedaluwarsa);

  useEffect(() => {
    if (!token) return undefined;

    const periksa = () => {
      const { token: t, kedaluwarsa: k } = useAuthStore.getState();
      if (t && !sesiBerlaku(t, k)) keluar('kedaluwarsa');
    };

    const sisa = Math.max(0, kedaluwarsa - Date.now());
    // setTimeout meluap di atas ~24,8 hari; sesi maksimal 1 jam jadi aman.
    const timer = setTimeout(periksa, sisa + 250);
    const saatTerlihat = () => document.visibilityState === 'visible' && periksa();

    document.addEventListener('visibilitychange', saatTerlihat);
    window.addEventListener('focus', periksa);
    window.addEventListener('pageshow', periksa);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', saatTerlihat);
      window.removeEventListener('focus', periksa);
      window.removeEventListener('pageshow', periksa);
    };
  }, [token, kedaluwarsa]);
}
