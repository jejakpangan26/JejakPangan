// Catatan wallet yang dipakai login Admin Pabrik, untuk services/jagaWallet.js.
// Disimpan di localStorage seperti sesinya (bukan di objek user, yang ditimpa setiap
// sinkronisasi /auth/me): jalur 'browser' (extension, dikenali dari id EIP-6963
// di services/walletBrowser.js) atau 'hp' (WalletConnect lewat Reown AppKit).

const KUNCI = 'jp-wallet-sesi';

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function catatWalletSesi({ jalur, idWallet = null, alamat }) {
  try {
    storage()?.setItem(KUNCI, JSON.stringify({ jalur, idWallet, alamat: String(alamat).toLowerCase() }));
  } catch {
    // Storage diblokir: sesi tetap jalan, hanya tidak dijaga.
  }
}

export function walletSesi() {
  try {
    const isi = JSON.parse(storage()?.getItem(KUNCI) ?? 'null');
    return isi?.alamat ? isi : null;
  } catch {
    return null;
  }
}

export function hapusWalletSesi() {
  try {
    storage()?.removeItem(KUNCI);
  } catch {
    // Abaikan.
  }
}

// Daftar akun dari wallet dianggap "masih tersambung" bila memuat alamat sesi.
export function masihTersambung(akun, alamat) {
  return Array.isArray(akun) && akun.some((a) => String(a).toLowerCase() === alamat);
}
