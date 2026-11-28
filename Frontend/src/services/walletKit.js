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

// Parameter wallet_addEthereumChain (EIP-3085) untuk LOGIN_NETWORK.
const JARINGAN_UNTUK_WALLET = {
  chainId: `0x${LOGIN_NETWORK.id.toString(16)}`,
  chainName: LOGIN_NETWORK.name,
  nativeCurrency: LOGIN_NETWORK.nativeCurrency,
  rpcUrls: LOGIN_NETWORK.rpcUrls.default.http,
  blockExplorerUrls: [LOGIN_NETWORK.blockExplorers.default.url],
};

// Penanda pesan galat dari langkah persiapan wallet. Pesannya sudah berbahasa
// Indonesia untuk staf; LoginWallet menampilkannya apa adanya (lewat event
// CONNECT_ERROR AppKit) dan menutup modal "Connection declined" yang tidak
// menjelaskan apa pun.
export const PENANDA_GALAT = '[JejakPangan] ';

// Kode galat EIP-1193 bisa berada di beberapa tempat, tergantung wallet.
const adaKode = (err, kode) => [err?.code, err?.data?.originalError?.code, err?.cause?.code].includes(kode);

function pesanUntukStaf(err, langkah) {
  if (adaKode(err, -32002)) {
    return 'Masih ada permintaan di MetaMask yang belum dijawab. Buka MetaMask (ikon rubah di pojok kanan atas browser), setujui atau tolak permintaan itu, lalu tekan "Hubungkan Wallet" lagi.';
  }
  if (adaKode(err, 4001)) {
    return langkah === 'akun'
      ? 'Permintaan sambung dibatalkan di MetaMask. Tekan "Hubungkan Wallet" lagi, pilih akun, lalu tekan "Connect" di MetaMask.'
      : 'Permintaan jaringan Polygon Amoy dibatalkan di MetaMask. Tekan "Hubungkan Wallet" lagi, lalu tekan "Approve" di MetaMask.';
  }
  if (langkah === 'tambah') {
    return `MetaMask tidak bisa menambahkan jaringan Polygon Amoy (${err?.message ?? 'tanpa keterangan'}). Coba lagi sebentar lagi.`;
  }
  return `MetaMask menolak permintaan (${err?.code ?? '-'}: ${err?.message ?? 'tanpa keterangan'}). Coba lagi.`;
}

// Saat connect ke wallet extension (MetaMask di browser), EthersAdapter
// AppKit 1.8.24 memindah wallet ke jaringan aktif (Amoy) lewat
// wallet_switchEthereumChain. Bila wallet belum mengenal Amoy (kode 4902),
// connect() gagal dengan "Switch network failed" tanpa mencoba
// wallet_addEthereumChain, dan kode galat aslinya dibuang
// (appkit-adapter-ethers/dist/esm/src/client.js, connect). Modal lalu hanya
// menampilkan "Connection declined" untuk SEMUA penyebab: jaringan belum ada,
// permintaan ditolak, atau masih ada permintaan lama yang menunggu (-32002).
//
// Karena itu wallet disiapkan lebih dulu di sini, dengan kode galat yang
// terlihat: minta akun, pindah ke Amoy, tambahkan Amoy bila belum dikenal
// (MetaMask meminta persetujuan sekali). Setelah itu connect() AppKit berjalan
// tanpa prompt baru, karena akun sudah diizinkan dan jaringan sudah sesuai.
async function siapkanWallet(provider) {
  let langkah = 'akun';
  try {
    await provider.request({ method: 'eth_requestAccounts' });
    const sekarang = String(await provider.request({ method: 'eth_chainId' })).toLowerCase();
    if (sekarang === JARINGAN_UNTUK_WALLET.chainId) return;
    langkah = 'pindah';
    try {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: JARINGAN_UNTUK_WALLET.chainId }] });
    } catch (err) {
      if (!adaKode(err, 4902)) throw err;
      langkah = 'tambah';
      await provider.request({ method: 'wallet_addEthereumChain', params: [JARINGAN_UNTUK_WALLET] });
    }
  } catch (err) {
    console.warn('[JejakPangan] Menyiapkan wallet gagal di langkah', langkah, err?.code, err?.message);
    throw new Error(PENANDA_GALAT + pesanUntukStaf(err, langkah), { cause: err });
  }
}

// Hanya wallet extension di browser (EIP-6963 / window.ethereum). WalletConnect
// (MetaMask di HP) memakai jalur AppKit biasa. Hapus persiapan ini bila AppKit
// sudah menangani 4902 di connect() dan meneruskan kode galat aslinya.
class LoginEthersAdapter extends EthersAdapter {
  async connect(params) {
    const connector = this.connectors.find((c) => c.id?.toLowerCase() === String(params?.id ?? '').toLowerCase());
    if (connector?.provider?.request && (connector.type === 'ANNOUNCED' || connector.type === 'INJECTED')) {
      await siapkanWallet(connector.provider);
    }
    return super.connect(params);
  }
}

export const appKit = createAppKit({
  adapters: [new LoginEthersAdapter()],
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
