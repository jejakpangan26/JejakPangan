import { createAppKit } from '@reown/appkit/react';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { polygonAmoy } from '@reown/appkit/networks';
import logo from '../assets/logo.png';

// Reown AppKit untuk login wallet Admin Pabrik lewat HP (WalletConnect:
// kode QR di laptop, atau membuka aplikasi MetaMask di HP).
//
// Wallet extension di browser (MetaMask di laptop) TIDAK lewat AppKit,
// melainkan langsung ke provider-nya (services/walletBrowser.js), karena
// jalur extension AppKit memaksa pindah jaringan dan mencabut izin situs saat
// memutus sambungan. Karena itu semua konektor extension AppKit dimatikan di
// bawah (enableInjected, enableEIP6963, enableCoinbase, enableBaseAccount).
//
// File ini BERAT (AppKit + ethers + WalletConnect). Jangan diimpor dari
// file yang ikut bundel utama. Pengimpornya hanya components/login/LoginWallet.jsx
// (dimuat lazy dari Login.jsx) dan services/sesi.js (impor dinamis saat logout),
// supaya halaman verifikasi publik (/verify) tidak ikut memuatnya.
//
// Project ID bukan rahasia (dikirim ke browser oleh desain Reown). Pola sama
// dengan baseURL di services/api.js: env Vite bila ada, nilai tetap bila tidak.
export const REOWN_PROJECT_ID =
  import.meta.env.VITE_REOWN_PROJECT_ID || 'b2799a489799b8f8724ba9f20db38663';

// Jaringan disamakan dengan CHAIN_ID Backend (default 80002, Polygon Amoy,
// Backend/src/config.js). Login hanya personal_sign atas pesan dari server
// dan tidak terikat jaringan: Backend memulihkan alamat lewat verifyMessage()
// tanpa memeriksa jaringan wallet. Karena itu wallet di jaringan lain tetap
// boleh menandatangani (allowUnsupportedChain), dan LoginWallet mengirim
// personal_sign ke jaringan yang disetujui wallet di sesi WalletConnect
// (utils/walletLogin.js, akunSesiWc).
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
  // Hanya WalletConnect. Extension di browser ditangani services/walletBrowser.js.
  enableInjected: false,
  enableEIP6963: false,
  enableCoinbase: false,
  enableBaseAccount: false,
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
  // Modal gelap (permintaan Hans, 2026-11-28), mengikuti tampilan wallet.
  // Tanpa color-mix: campuran krem membuat latar gelap jadi abu-abu.
  themeMode: 'dark',
  // Modal milik Reown. Hanya aksen yang diatur; warna di dalam modal (ikon
  // wallet, teks bawaan) di luar aturan palet, sama seperti iframe peta
  // (keputusan.md bagian 4). Aksen amber, karena hijau tua (#243E1F) hampir
  // tak terlihat di atas latar gelap.
  themeVariables: {
    '--apkt-accent': '#F8AD2D',
    '--apkt-border-radius-master': '2px',
  },
});
