import { createAppKit } from '@reown/appkit/react';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { polygonAmoy } from '@reown/appkit/networks';
import logo from '../assets/logo.png';

// Reown AppKit untuk login wallet Admin Pabrik (user-flow.md 3.1.B).
//
// File ini BERAT (AppKit + ethers + WalletConnect). Jangan diimpor dari
// file yang ikut bundel utama. Satu-satunya pengimpor adalah
// components/login/LoginWallet.jsx, yang dimuat lazy dari Login.jsx, supaya
// halaman verifikasi publik (/verify) tidak ikut memuatnya.
//
// Project ID bukan rahasia (dikirim ke browser oleh desain Reown). Pola sama
// dengan baseURL di services/api.js: env Vite bila ada, nilai tetap bila tidak.
export const REOWN_PROJECT_ID =
  import.meta.env.VITE_REOWN_PROJECT_ID || 'b2799a489799b8f8724ba9f20db38663';

// Jaringan disamakan dengan CHAIN_ID Backend (default 80002, Polygon Amoy,
// Backend/src/config.js:72). Login hanya personal_sign atas pesan dari server
// dan tidak terikat jaringan: Backend memulihkan alamat lewat verifyMessage()
// tanpa memeriksa jaringan wallet (auth/providers/wallet.js:117). Karena itu
// wallet di jaringan lain tetap boleh menandatangani (allowUnsupportedChain),
// daripada menahan staf di layar "ganti jaringan" yang tidak berpengaruh.
export const LOGIN_NETWORK = polygonAmoy;

// ID MetaMask di katalog WalletConnect, supaya tampil paling atas di modal.
const METAMASK_WALLET_ID = 'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96';

export const appKit = createAppKit({
  adapters: [new EthersAdapter()],
  networks: [polygonAmoy],
  defaultNetwork: polygonAmoy,
  allowUnsupportedChain: true,
  projectId: REOWN_PROJECT_ID,
  metadata: {
    name: 'JejakPangan',
    description: 'Masuk Admin Pabrik JejakPangan',
    url: window.location.origin,
    icons: [new URL(logo, window.location.origin).href],
  },
  featuredWalletIds: [METAMASK_WALLET_ID],
  // Hanya koneksi wallet. Fitur lain AppKit dimatikan: email dan login sosial
  // membuat wallet baru yang tidak terdaftar di Backend, sedangkan kirim,
  // tukar, dan beli aset tidak dipakai. reownAuthentication (SIWX bawaan
  // Reown) tidak dipakai karena pesan SIWE disusun Backend (keputusan.md
  // bagian 5, login wallet).
  features: {
    email: false,
    socials: false,
    swaps: false,
    onramp: false,
    send: false,
    receive: false,
    history: false,
    analytics: false,
    pay: false,
    reownAuthentication: false,
  },
  themeMode: 'light',
  // Modal milik Reown. Hanya aksen dan campuran warna yang bisa diatur; warna
  // di dalam modal (ikon wallet, teks abu bawaan) di luar aturan palet,
  // sama seperti iframe peta (keputusan.md bagian 4).
  themeVariables: {
    '--apkt-accent': '#243E1F',
    '--apkt-color-mix': '#FBFAF8',
    '--apkt-color-mix-strength': 40,
    '--apkt-border-radius-master': '2px',
  },
});
