// Fungsi murni untuk login wallet Admin Pabrik (components/login/LoginWallet.jsx).
// Dipisah supaya bisa diuji tanpa browser dan tanpa wallet.

// Filter spam MetaMask: bila 3 permintaan personal_sign / pindah jaringan /
// tambah jaringan ditolak dalam rentang 30 detik, situs diblokir 60 detik
// sejak penolakan terakhir. Selama itu personal_sign langsung ditolak dengan
// kode 4100 "Request blocked due to spam filter.", tanpa jendela apa pun.
// Permintaan sambung (eth_requestAccounts) tidak ikut diblokir, jadi wallet
// tetap terlihat terhubung (metamask-extension,
// app/scripts/lib/createOriginThrottlingMiddleware.ts).
export const JEDA_FILTER_SPAM_MS = 60_000;

// Jeda sebelum halaman menampilkan petunjuk "permintaan belum terlihat?".
export const PETUNJUK_SETELAH_MS = 15_000;

/** MetaMask (extension, Flask, atau browser di aplikasi MetaMask). */
export function adalahMetaMask(wallet) {
  return String(wallet?.rdns ?? '').startsWith('io.metamask');
}

/** MetaMask di depan, wallet lain mengikuti urutan pengumumannya. */
export function urutkanWallet(daftar) {
  return [...daftar].sort((a, b) => Number(adalahMetaMask(b)) - Number(adalahMetaMask(a)));
}

/** Ikon EIP-6963 hanya dipakai bila berupa data URI gambar (spesifikasinya begitu). */
export function ikonAman(ikon) {
  return typeof ikon === 'string' && /^data:image\/(svg\+xml|png|jpeg|webp|gif);/i.test(ikon) ? ikon : null;
}

// personal_sign menerima pesan dalam bentuk hex UTF-8. Hasilnya sama dengan
// signMessage() ethers, yang dipakai Backend untuk verifikasi (verifyMessage).
export function utf8KeHex(teks) {
  const bytes = new TextEncoder().encode(teks);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function ringkasAlamat(alamat) {
  return alamat ? `${alamat.slice(0, 6)}...${alamat.slice(-4)}` : '';
}

/** Backend hanya menerima tanda tangan 65 byte (Backend/src/auth/providers/wallet.js). */
export function tandaTanganSah(signature) {
  return typeof signature === 'string' && /^0x[0-9a-fA-F]{130}$/.test(signature);
}

// Kode galat EIP-1193 bisa berada di beberapa tempat, tergantung wallet dan
// pembungkusnya (ethers, WalletConnect).
export function kodeGalat(err) {
  return err?.code ?? err?.data?.originalError?.code ?? err?.cause?.code ?? err?.error?.code;
}

function teksGalat(err) {
  return String(err?.message ?? err?.cause?.message ?? err?.error?.message ?? '');
}

/**
 * Akun dan jaringan dari sesi WalletConnect (CAIP-10 "eip155:<chain>:<alamat>").
 *
 * eth_accounts milik UniversalProvider hanya mengembalikan akun di jaringan
 * bawaannya (Amoy). Bila wallet di HP menyetujui jaringan lain, hasilnya
 * kosong, padahal tanda tangan login tidak terikat jaringan. Karena itu akun
 * diambil dari sesi, dan personal_sign dikirim ke jaringan milik akun itu.
 */
export function akunSesiWc(sesi, alamatDisukai) {
  const daftar = (sesi?.namespaces?.eip155?.accounts ?? [])
    .map((caip) => {
      const [ns, ref, alamat] = String(caip).split(':');
      return ns === 'eip155' && ref && /^0x[0-9a-fA-F]{40}$/.test(alamat ?? '') ? { alamat, chain: `eip155:${ref}` } : null;
    })
    .filter(Boolean);
  if (daftar.length === 0) return null;
  const disukai = String(alamatDisukai ?? '').toLowerCase();
  return daftar.find((a) => a.alamat.toLowerCase() === disukai) ?? daftar[0];
}

/**
 * Pesan untuk staf dari galat wallet.
 *
 * `langkah`: 'akun' (minta akses akun), 'tanda' (tanda tangan), atau
 * 'pilihAkun' (memilih akun lain). Hasil: { teks, jenis?, jedaMs?, pilihAkun? }.
 * `jenis: 'info'` ditampilkan kuning (bukan kesalahan sistem).
 */
export function pesanGalatWallet(err, langkah) {
  const kode = kodeGalat(err);
  const teks = teksGalat(err);

  if (kode === 4100 && /spam/i.test(teks)) {
    return {
      teks:
        'MetaMask memblokir sementara permintaan dari situs ini karena beberapa permintaan dibatalkan berturut-turut. Tunggu 1 menit tanpa menekan apa pun, lalu coba lagi.',
      jenis: 'info',
      jedaMs: JEDA_FILTER_SPAM_MS,
    };
  }
  // 4001 EIP-1193 dan 5000 WalletConnect: pengguna menolak.
  if (kode === 4001 || kode === 5000 || kode === 'ACTION_REJECTED' || /reject|denied|declin|cancel/i.test(teks)) {
    if (langkah === 'akun') {
      return {
        teks: 'Permintaan sambung dibatalkan di wallet. Tekan tombol masuk lagi, lalu tekan "Connect" di MetaMask.',
        jenis: 'info',
      };
    }
    if (langkah === 'pilihAkun') {
      return { teks: 'Pemilihan akun dibatalkan. Akun yang tersambung tidak berubah.', jenis: 'info' };
    }
    return {
      teks:
        'Permintaan tanda tangan dibatalkan di wallet. Tekan tombol masuk lagi bila ingin mencoba. Bila dibatalkan 3 kali berturut-turut, MetaMask memblokir situs ini selama 1 menit.',
      jenis: 'info',
    };
  }
  // -32002: masih ada permintaan lain yang menunggu jawaban di wallet.
  if (kode === -32002) {
    return {
      teks:
        'Masih ada permintaan di MetaMask yang belum dijawab. Klik ikon rubah MetaMask di pojok kanan atas browser, setujui atau tolak permintaan itu, lalu tekan tombol masuk lagi.',
      jenis: 'info',
    };
  }
  // 4100 selain filter spam: akun tidak diizinkan untuk situs ini.
  if (kode === 4100) {
    return {
      teks: 'MetaMask belum mengizinkan akun ini untuk situs ini. Tekan "Pilih akun lain", lalu pilih akun yang terdaftar.',
      pilihAkun: true,
    };
  }
  // Extension wallet baru diperbarui/dimatikan saat halaman terbuka.
  if (/context invalidated|disconnected port/i.test(teks)) {
    return { teks: 'Extension wallet baru saja diperbarui atau dimatikan. Muat ulang halaman, lalu coba lagi.' };
  }
  // Penyebab lain: sertakan kode dan pesan asli wallet supaya bisa ditelusuri.
  return {
    teks: `Wallet tidak menanggapi. Buka wallet, lalu coba lagi. (kode ${kode ?? '-'}: ${teks.slice(0, 160) || 'tanpa keterangan'})`,
  };
}
