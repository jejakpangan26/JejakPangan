import { useSyncExternalStore } from 'react';
import { urutkanWallet } from '../utils/walletLogin';

// Wallet extension di browser (MetaMask dan lainnya) untuk login Admin Pabrik.
//
// Ditemukan lewat EIP-6963: tiap extension mengumumkan provider-nya sendiri.
// Permintaan pun selalu sampai ke wallet yang dipilih staf, meski ada beberapa
// extension wallet yang berebut window.ethereum (mis. Binance Wallet).
//
// Jalur ini sengaja TIDAK lewat Reown AppKit. AppKit 1.8.24 (EthersAdapter
// connect) selalu memindah wallet ke jaringan aktif, dan selalu gagal bila
// jaringan aktif yang dicatatnya tidak dikenal ("could not find the
// caipNetwork to switch"). Memutus sambungan AppKit juga memanggil
// wallet_revokePermissions sehingga MetaMask meminta izin sambung lagi.
// Setiap permintaan tambahan itu bisa tidak tampil di panel samping MetaMask
// atau dibatalkan staf, dan 3 pembatalan dalam 30 detik memicu filter spam
// MetaMask (utils/walletLogin.js, JEDA_FILTER_SPAM_MS).
//
// Login hanya butuh dua permintaan: eth_requestAccounts dan personal_sign.
// Jaringan tidak berpengaruh, karena Backend memulihkan alamat dengan
// verifyMessage tanpa memeriksa jaringan, dan MetaMask hanya memeriksa akun
// serta domain pada pesan SIWE, bukan Chain ID-nya.

const terdaftar = new Map();
const pendengar = new Set();
let cuplikan = [];
let dimulai = false;

// Wallet lama yang belum mendukung EIP-6963 hanya memasang window.ethereum.
// Dipakai hanya bila tidak ada satu pun pengumuman EIP-6963.
function walletLama() {
  const eth = window.ethereum;
  if (typeof eth?.request !== 'function') return null;
  return { id: 'window.ethereum', nama: eth.isMetaMask ? 'MetaMask' : 'Wallet browser', ikon: null, rdns: '', provider: eth };
}

function perbarui() {
  const daftar = [...terdaftar.values()];
  const lama = daftar.length === 0 ? walletLama() : null;
  cuplikan = lama ? [lama] : urutkanWallet(daftar);
  pendengar.forEach((fn) => fn());
}

function saatDiumumkan(event) {
  const { info, provider } = event?.detail ?? {};
  if (!info || typeof provider?.request !== 'function') return;
  const id = info.rdns || info.uuid || info.name;
  if (!id) return;
  // Wallet yang sama bisa mengumumkan diri berkali-kali; cukup satu entri.
  terdaftar.set(id, { id, nama: info.name || 'Wallet', ikon: info.icon || null, rdns: info.rdns || '', provider });
  perbarui();
}

function mulaiCari() {
  if (dimulai || typeof window === 'undefined') return;
  dimulai = true;
  window.addEventListener('eip6963:announceProvider', saatDiumumkan);
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  perbarui();
  // Sebagian extension memasang provider sedikit terlambat.
  setTimeout(() => {
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    perbarui();
  }, 1000);
}

mulaiCari();

function langgan(fn) {
  pendengar.add(fn);
  return () => pendengar.delete(fn);
}

const KOSONG = [];
const ambilCuplikan = () => cuplikan;
const cuplikanServer = () => KOSONG;

/** Daftar wallet extension yang terdeteksi, MetaMask paling depan. */
export function useWalletBrowser() {
  return useSyncExternalStore(langgan, ambilCuplikan, cuplikanServer);
}
