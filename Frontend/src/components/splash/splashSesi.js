// Splash tampil sekali per sesi browser (keputusan Hans, 2026-11-28), minimal
// DURASI_SPLASH_MS. sessionStorage bisa melempar galat (mode privat, data
// situs diblokir); dalam kasus itu splash tetap tampil, tapi tidak ditandai.

export const DURASI_SPLASH_MS = 1500;
export const DURASI_KELUAR_MS = 300;

const KUNCI = 'jp-splash-tampil';

// Mengakses window.sessionStorage saja bisa melempar SecurityError.
export function storageSesi() {
  try {
    return typeof window === 'undefined' ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function splashPerluTampil(storage) {
  try {
    return storage?.getItem(KUNCI) !== '1';
  } catch {
    return true;
  }
}

export function tandaiSplashTampil(storage) {
  try {
    storage?.setItem(KUNCI, '1');
  } catch {
    // Abaikan: splash akan tampil lagi di muat berikutnya, tidak fatal.
  }
}
