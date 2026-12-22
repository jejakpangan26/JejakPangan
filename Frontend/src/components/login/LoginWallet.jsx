import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppKitAccount, useDisconnect } from '@reown/appkit/react';
import { appKit } from '../../services/walletKit';
import { useWalletBrowser } from '../../services/walletBrowser';
import { catatWalletSesi } from '../../services/walletSesi';
import DialogKonfirmasi from '../ui/DialogKonfirmasi';
import api from '../../services/api';
import useAuthStore from '../../store/useAuthStore';
import { getLoginDestination } from '../../utils/roles';
import {
  PETUNJUK_SETELAH_MS,
  akunSesiWc,
  ikonAman,
  kodeGalat,
  pesanGalatWallet,
  ringkasAlamat,
  tandaTanganSah,
  utf8KeHex,
} from '../../utils/walletLogin';

// Login wallet Admin Pabrik (user-flow.md 3.1.B, L02). Dimuat lazy dari
// Login.jsx: modul ini menarik Reown AppKit, jangan diimpor statis.
//
// Dua jalur untuk mendapat alamat wallet, satu alur tanda tangan
// (connect lalu tanda tangan SIWE, tampil sebagai satu alur bertahap):
//   - Extension di browser (MetaMask di laptop, atau browser di dalam
//     aplikasi MetaMask): langsung ke provider wallet
//     (services/walletBrowser.js) dengan eth_requestAccounts. Tanpa pindah
//     jaringan dan tanpa mencabut izin situs.
//   - Wallet di HP lewat WalletConnect (kode QR, atau membuka aplikasi
//     MetaMask): modal Reown AppKit (services/walletKit.js).
// Setelah alamat didapat:
//   1. POST /auth/wallet/challenge {address} -> {nonce, message, expiresAt}
//   2. personal_sign atas `message` APA ADANYA (kontrak-api.md, "Metode
//      signing wallet")
//   3. POST /auth/wallet/verify {nonce, signature} -> {token, user}
//
// Setiap login tetap meminta tanda tangan baru (keputusan Hans, 2026-11-28).
// Izin sambung MetaMask yang sudah ada sengaja TIDAK dicabut. Mencabutnya
// membuat MetaMask meminta izin lagi di setiap login, dan permintaan tambahan
// itulah yang macet di panel samping MetaMask atau memicu filter spamnya
// (utils/walletLogin.js, JEDA_FILTER_SPAM_MS).

// Penanda bahwa staf menekan tombol HP di tab ini, bertahan 5 menit di
// sessionStorage: di HP, kembali dari aplikasi wallet bisa me-reload tab,
// dan sambungan WalletConnect yang baru dibuat itu tidak boleh ikut diputus.
const KUNCI_MULAI = 'jp-wallet-mulai';
const MULAI_BERLAKU_MS = 5 * 60_000;

function tandaiMulai(aktif) {
  try {
    if (aktif) sessionStorage.setItem(KUNCI_MULAI, String(Date.now()));
    else sessionStorage.removeItem(KUNCI_MULAI);
  } catch {
    // Storage diblokir: penanda hanya hidup di memori.
  }
}

function baruSajaMulai() {
  try {
    const t = Number(sessionStorage.getItem(KUNCI_MULAI));
    return Number.isFinite(t) && Date.now() - t < MULAI_BERLAKU_MS;
  } catch {
    return false;
  }
}

const TAHAP = ['Hubungkan wallet', 'Tanda tangani di wallet', 'Diperiksa server'];

const TAHAP_PER_FASE = { connecting: 0, challenge: 1, signing: 1, verifying: 2, done: 2 };

const KETERANGAN_FASE = {
  browser: {
    connecting:
      'Setujui permintaan sambung di MetaMask. Bila situs ini sudah pernah tersambung, langkah ini lewat dengan sendirinya.',
    challenge: 'Menyiapkan pesan untuk ditandatangani...',
    signing: 'Setujui permintaan tanda tangan di MetaMask. Tidak ada biaya dan tidak ada transaksi.',
    verifying: 'Memeriksa tanda tangan...',
    done: 'Berhasil. Membuka halaman pabrik...',
  },
  hp: {
    connecting: 'Pilih wallet di jendela yang terbuka, lalu setujui di aplikasi wallet.',
    challenge: 'Menyiapkan pesan untuk ditandatangani...',
    signing:
      'Buka wallet Anda dan setujui permintaan tanda tangan. Tidak ada biaya dan tidak ada transaksi. Bila wallet tidak terbuka sendiri, buka aplikasi MetaMask secara manual.',
    verifying: 'Memeriksa tanda tangan...',
    done: 'Berhasil. Membuka halaman pabrik...',
  },
};

// Muncul bila wallet belum menjawab setelah PETUNJUK_SETELAH_MS. Permintaan
// MetaMask kadang tidak langsung tampil, terutama saat MetaMask terbuka di
// panel samping browser.
const PETUNJUK = {
  browser:
    'Permintaan belum terlihat? Klik ikon rubah MetaMask di pojok kanan atas browser. Bila MetaMask terkunci, buka kuncinya dulu. Bila MetaMask terbuka di panel samping, permintaan muncul di panel itu.',
  hp: 'Belum ada permintaan di HP? Buka aplikasi MetaMask secara manual, lalu periksa permintaan yang menunggu.',
};

const PESAN = {
  belumTerhubung: 'Wallet belum terhubung. Tekan tombol masuk untuk mencoba lagi.',
  belumTerdaftar:
    'Wallet ini belum terdaftar sebagai akun Admin Pabrik. Daftarkan wallet ini lewat halaman Daftar, lalu tunggu persetujuan Admin JejakPangan.',
  nonaktif: 'Akun ini sedang dinonaktifkan. Hubungi Admin JejakPangan.',
  kedaluwarsa: 'Waktu untuk menandatangani sudah habis. Tekan tombol masuk, lalu segera setujui di wallet.',
  tidakCocok:
    'Tanda tangan tidak cocok dengan wallet yang terhubung. Pastikan akun di wallet tidak berganti, lalu coba lagi.',
  walletTidakDidukung:
    'Tanda tangan dari wallet ini tidak bisa dibaca. Pakai MetaMask atau wallet biasa, lalu coba lagi.',
  walletGagal: 'Wallet tidak menanggapi. Buka aplikasi wallet, lalu coba lagi.',
  modalGagal: 'Jendela wallet tidak bisa dibuka. Muat ulang halaman, lalu coba lagi.',
  sambungHpDibatalkan: 'Permintaan sambung dibatalkan di wallet. Tekan tombol lagi, lalu setujui di aplikasi wallet.',
  tanpaKoneksi: 'Tidak bisa terhubung ke server JejakPangan. Periksa internet, lalu coba lagi.',
  lambat: 'Server terlalu lama menjawab. Periksa internet, lalu coba lagi.',
  terlaluSering: 'Terlalu banyak percobaan masuk. Tunggu 15 menit, lalu coba lagi.',
  metodeMati: 'Masuk dengan wallet sedang tidak tersedia. Hubungi Admin JejakPangan.',
  serverBermasalah: 'Server JejakPangan sedang bermasalah. Coba lagi beberapa saat lagi.',
  akunLama: 'Akun ini tidak dipakai lagi di JejakPangan.',
  masihTertunda:
    'Masih ada permintaan tanda tangan sebelumnya di wallet. Buka MetaMask, tolak atau setujui permintaan itu, lalu tekan tombol lagi.',
  umum: 'Masuk dengan wallet gagal. Coba lagi.',
};

// Galat saat menyambungkan wallet HP di modal AppKit (event CONNECT_ERROR /
// USER_REJECTED). Pesan asli ikut ditampilkan supaya bisa ditelusuri.
function pesanKoneksiHpGagal(ev) {
  if (ev?.event === 'USER_REJECTED') return PESAN.sambungHpDibatalkan;
  const pesan = String(ev?.properties?.message ?? '');
  return `${PESAN.walletGagal} (${pesan || 'tanpa keterangan'})`;
}

// Galat dari Backend. Semua kegagalan login wallet memakai kode yang sama
// (401 UNAUTHORIZED, Backend/src/lib/errors.js), jadi kasusnya dibedakan
// dari isi `message` (Backend/src/auth/providers/wallet.js). Bila teks di
// Backend berubah, kasus jatuh ke pesan server apa adanya.
function pesanGalatServer(err, langkah, modeDaftar = false) {
  if (!err?.response) {
    return { teks: err?.code === 'ECONNABORTED' ? PESAN.lambat : PESAN.tanpaKoneksi };
  }
  const status = err.response.status;
  const kode = err.response.data?.error?.code;
  const pesan = err.response.data?.message ?? '';

  if (status === 429) return { teks: PESAN.terlaluSering };
  if (kode === 'ACCOUNT_PENDING') return { teks: pesan, jenis: 'info' };
  // Pendaftaran: galat data (400) dan identitas sudah dipakai (409) dijelaskan
  // server, misalnya "Wallet ini sudah terdaftar".
  if (modeDaftar && (status === 400 || status === 409)) return { teks: pesan || PESAN.umum };
  if (kode === 'AUTH_METHOD_DISABLED') return { teks: PESAN.metodeMati };
  if (status >= 500) return { teks: PESAN.serverBermasalah };
  if (status === 400) {
    return { teks: langkah === 'verify' ? PESAN.walletTidakDidukung : PESAN.umum };
  }
  if (status === 401) {
    if (/belum terdaftar/i.test(pesan)) return { teks: PESAN.belumTerdaftar, tampilkanAlamat: true };
    if (/dinonaktifkan/i.test(pesan)) return { teks: PESAN.nonaktif };
    if (/kedaluwarsa|sudah dipakai/i.test(pesan)) return { teks: PESAN.kedaluwarsa };
    if (/tanda tangan/i.test(pesan)) return { teks: PESAN.tidakCocok };
  }
  return { teks: pesan || PESAN.umum };
}

const KELAS_TOMBOL_UTAMA =
  'w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-jp-hijau-tua text-jp-krem font-medium rounded-full hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] shadow-sm disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100';
const KELAS_TOMBOL_KEDUA =
  'w-full min-h-[48px] inline-flex items-center justify-center gap-2 bg-white border border-jp-hijau-garis text-jp-hijau-tua font-medium rounded-full hover:bg-jp-hijau-muda transition-colors disabled:opacity-60 disabled:cursor-not-allowed';

// Props:
// - next: tujuan setelah masuk (mode masuk).
// - daftar: data pendaftaran Admin Pabrik { name, millName, regency }. Bila
//   diisi, komponen mendaftarkan wallet (POST /auth/register/wallet) alih-alih
//   masuk, lalu memanggil onTerdaftar(hasil). Tidak ada sesi yang dibuat.
// - nonaktif: tombol wallet dimatikan (mis. formulir pendaftaran belum lengkap).
export default function LoginWallet({ next, daftar = null, onTerdaftar, nonaktif = false }) {
  const modeDaftar = Boolean(daftar);
  const aksi = modeDaftar ? 'Daftar' : 'Masuk';
  const navigate = useNavigate();
  const setCredentials = useAuthStore((state) => state.setCredentials);
  const walletBrowser = useWalletBrowser();
  // Hanya sambungan WalletConnect: konektor extension AppKit dimatikan.
  const { address: alamatHp, isConnected: hpTerhubung } = useAppKitAccount({ namespace: 'eip155' });
  const { disconnect } = useDisconnect();

  // fase: idle | connecting | challenge | signing | verifying | done
  // jalur: 'browser' | 'hp', jalur percobaan terakhir (tetap diingat saat idle)
  const [langkah, setLangkah] = useState({ fase: 'idle', jalur: null, sejak: 0 });
  const { fase, jalur } = langkah;
  const [galat, setGalat] = useState(null);
  // Wallet extension yang terakhir dipakai, untuk tombol "Pilih akun lain".
  const [walletTerakhir, setWalletTerakhir] = useState(null);
  // Jam untuk petunjuk "permintaan belum terlihat?" dan hitung mundur filter
  // spam MetaMask. Hanya berdetak selama dibutuhkan.
  const [kini, setKini] = useState(0);
  const [jedaSampai, setJedaSampai] = useState(0);

  // Nomor percobaan. Percobaan yang dibatalkan (tombol Batalkan, atau
  // percobaan baru) diabaikan saat hasilnya datang terlambat.
  const percobaan = useRef(0);
  // Kunci tombol secara sinkron: klik cepat dua kali tidak boleh memulai dua
  // percobaan (dua tantangan, dua permintaan tanda tangan di wallet).
  const kunci = useRef(false);
  // Permintaan personal_sign yang belum dijawab wallet. Aplikasi tidak bisa
  // membatalkannya di wallet, jadi percobaan baru ditahan sampai yang lama
  // dijawab, supaya antrean di MetaMask tidak menumpuk.
  const tandaTanganTertunda = useRef(null);
  // Khusus jalur HP (AppKit):
  const menungguKoneksi = useRef(false);
  const modalTerbuka = useRef(false);
  // Sambungan WalletConnect yang dipulihkan otomatis dari kunjungan
  // sebelumnya diputus: setiap login harus connect dan tanda tangan ulang
  // (keputusan Hans, 2026-11-28). Memutus sesi WalletConnect tidak mencabut
  // izin apa pun di wallet. Setelah tombol ditekan, sambungan dibiarkan.
  const penggunaMulai = useRef(baruSajaMulai());
  // Pemutusan sesi lama yang sedang berjalan; tombol HP menunggunya dulu.
  const pemutusan = useRef(null);

  useEffect(() => {
    if (fase === 'idle') kunci.current = false;
  }, [fase]);

  const sibuk = fase !== 'idle';
  const menungguWallet = fase === 'connecting' || fase === 'signing';
  const sisaJeda = Math.max(0, jedaSampai - kini);
  const perluJam = menungguWallet || sisaJeda > 0;

  useEffect(() => {
    if (!perluJam) return undefined;
    const t = setInterval(() => setKini(Date.now()), 1000);
    return () => clearInterval(t);
  }, [perluJam]);

  const ubahFase = (faseBaru, jalurBaru) => {
    const t = Date.now();
    setKini(t);
    setLangkah((l) => ({ fase: faseBaru, jalur: jalurBaru ?? l.jalur, sejak: t }));
  };

  const gagal = (info, alamat = '') => {
    setGalat({ teks: info.teks, jenis: info.jenis, pilihAkun: Boolean(info.pilihAkun), alamat: info.tampilkanAlamat ? alamat : '' });
    if (info.jedaMs) {
      const t = Date.now();
      setKini(t);
      setJedaSampai(t + info.jedaMs);
    }
    ubahFase('idle');
  };

  // Tantangan -> tanda tangan -> verifikasi, sama untuk kedua jalur.
  // `tandaTangani(hex)` mengirim personal_sign lewat wallet yang dipakai.
  // `sumber`: { jalur: 'browser' | 'hp', idWallet } untuk services/jagaWallet.js.
  const tandaTanganiDanMasuk = async ({ aktif, alamat, tandaTangani, sumber }) => {
    ubahFase('challenge');
    let tantangan;
    try {
      const res = await api.post('/auth/wallet/challenge', { address: alamat });
      tantangan = res.data.data;
    } catch (err) {
      if (aktif()) gagal(pesanGalatServer(err, 'challenge'));
      return;
    }
    if (!aktif()) return;

    ubahFase('signing');
    let signature;
    try {
      const janji = Promise.resolve(tandaTangani(utf8KeHex(tantangan.message)));
      tandaTanganTertunda.current = janji;
      const lepas = () => {
        if (tandaTanganTertunda.current === janji) tandaTanganTertunda.current = null;
      };
      janji.then(lepas, lepas);
      signature = await janji;
    } catch (err) {
      console.warn('[JejakPangan] personal_sign gagal', kodeGalat(err), err?.message, err);
      if (aktif()) gagal(pesanGalatWallet(err, 'tanda'));
      return;
    }
    if (!aktif()) return;

    // Smart wallet mengembalikan tanda tangan selain 65 byte; dihentikan di
    // sini dengan pesan yang jelas.
    if (!tandaTanganSah(signature)) {
      gagal({ teks: PESAN.walletTidakDidukung });
      return;
    }

    ubahFase('verifying');
    if (modeDaftar) {
      let hasil;
      try {
        const res = await api.post('/auth/register/wallet', { ...daftar, nonce: tantangan.nonce, signature });
        hasil = res.data.data;
      } catch (err) {
        if (aktif()) gagal(pesanGalatServer(err, 'verify', true), alamat);
        return;
      }
      if (!aktif()) return;
      ubahFase('done');
      tandaiMulai(false);
      onTerdaftar?.(hasil);
      return;
    }

    let data;
    try {
      const res = await api.post('/auth/wallet/verify', { nonce: tantangan.nonce, signature });
      data = res.data.data;
    } catch (err) {
      if (aktif()) gagal(pesanGalatServer(err, 'verify'), alamat);
      return;
    }
    if (!aktif()) return;

    if (data.user.role === 'farmer') {
      gagal({ teks: PESAN.akunLama });
      return;
    }

    ubahFase('done');
    tandaiMulai(false);
    setCredentials(data.user, data.token);
    if (sumber) catatWalletSesi({ ...sumber, alamat });
    navigate(getLoginDestination(data.user.role, next), { replace: true });
  };

  // ── Jalur extension di browser ──────────────────────────────────────────
  // `pilihAkun`: buka pemilih akun MetaMask dulu (wallet_requestPermissions).
  // Tidak mencabut izin dan tidak termasuk permintaan yang diblokir filter spam.
  const masukLewatBrowser = async (wallet, { pilihAkun = false } = {}) => {
    if (kunci.current) return;
    if (tandaTanganTertunda.current) {
      setGalat({ teks: PESAN.masihTertunda, jenis: 'info' });
      return;
    }
    kunci.current = true;
    const id = ++percobaan.current;
    const aktif = () => percobaan.current === id;
    setGalat(null);
    setWalletTerakhir(wallet);
    ubahFase('connecting', 'browser');

    let akun;
    try {
      if (pilihAkun) {
        await wallet.provider.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] });
      }
      akun = await wallet.provider.request({ method: 'eth_requestAccounts' });
    } catch (err) {
      console.warn('[JejakPangan] Menyambung wallet gagal', kodeGalat(err), err?.message);
      if (aktif()) gagal(pesanGalatWallet(err, pilihAkun ? 'pilihAkun' : 'akun'));
      return;
    }
    if (!aktif()) return;
    const alamat = Array.isArray(akun) && typeof akun[0] === 'string' ? akun[0] : null;
    if (!alamat) {
      gagal({ teks: PESAN.belumTerhubung, jenis: 'info' });
      return;
    }

    await tandaTanganiDanMasuk({
      aktif,
      alamat,
      tandaTangani: (hex) => wallet.provider.request({ method: 'personal_sign', params: [hex, alamat] }),
      sumber: { jalur: 'browser', idWallet: wallet.id },
    });
  };

  // ── Jalur HP (WalletConnect lewat AppKit) ───────────────────────────────
  const jalankanHp = async (alamatAppKit) => {
    const id = ++percobaan.current;
    const aktif = () => percobaan.current === id;
    setGalat(null);
    ubahFase('challenge', 'hp');

    const provider = appKit.getWalletProvider();
    if (typeof provider?.request !== 'function') {
      gagal({ teks: PESAN.walletGagal });
      return;
    }
    const akun = akunSesiWc(provider.session, alamatAppKit) ?? (alamatAppKit ? { alamat: alamatAppKit } : null);
    if (!akun) {
      gagal({ teks: PESAN.belumTerhubung, jenis: 'info' });
      return;
    }

    await tandaTanganiDanMasuk({
      aktif,
      alamat: akun.alamat,
      // Argumen kedua = jaringan sesi WalletConnect tempat akun ini disetujui
      // (UniversalProvider.request(args, chain)); diabaikan provider lain.
      tandaTangani: (hex) => provider.request({ method: 'personal_sign', params: [hex, akun.alamat] }, akun.chain),
      sumber: { jalur: 'hp' },
    });
  };

  // Callback langganan selalu memanggil versi `jalankanHp` terbaru. Galat
  // yang lolos (mis. dari getWalletProvider) tetap tampil sebagai pesan gagal.
  const jalankanHpRef = useRef(jalankanHp);
  useEffect(() => {
    jalankanHpRef.current = (alamat) => jalankanHp(alamat).catch(() => gagal({ teks: PESAN.walletGagal }));
  });

  // Lanjut ke tantangan begitu wallet HP terhubung, hanya bila koneksi itu
  // diminta lewat tombol di layar ini (bukan sambungan lama yang dipulihkan).
  useEffect(() => {
    const lanjutBilaTerhubung = () => {
      const alamat = appKit.getAddress('eip155');
      if (!menungguKoneksi.current || !alamat) return false;
      menungguKoneksi.current = false;
      appKit.close();
      // Galatnya sudah ditangani di jalankanHpRef.
      void jalankanHpRef.current(alamat);
      return true;
    };

    const lepasAkun = appKit.subscribeAccount((akun) => {
      if (!akun.isConnected) return;
      if (!penggunaMulai.current) {
        if (!pemutusan.current) {
          pemutusan.current = appKit
            .disconnect()
            .catch(() => {})
            .finally(() => {
              pemutusan.current = null;
            });
        }
        return;
      }
      lanjutBilaTerhubung();
    }, 'eip155');

    const lepasState = appKit.subscribeState((state) => {
      if (state.open) {
        modalTerbuka.current = true;
        return;
      }
      if (!modalTerbuka.current) return;
      modalTerbuka.current = false;
      if (!menungguKoneksi.current) return;
      // Modal ditutup. Beri waktu sebentar: pada sebagian wallet, status
      // terhubung baru masuk setelah modal tertutup.
      setTimeout(() => {
        if (lanjutBilaTerhubung() || !menungguKoneksi.current) return;
        menungguKoneksi.current = false;
        percobaan.current += 1;
        setGalat({ teks: PESAN.belumTerhubung, jenis: 'info' });
        setLangkah((l) => ({ ...l, fase: 'idle' }));
      }, 500);
    });

    // Connect gagal di modal: tutup modal "Connection declined" yang tidak
    // menjelaskan apa-apa, lalu tampilkan penyebabnya di halaman ini.
    const lepasEvent = appKit.subscribeEvents((keadaan) => {
      const ev = keadaan?.data;
      if (!menungguKoneksi.current || (ev?.event !== 'CONNECT_ERROR' && ev?.event !== 'USER_REJECTED')) return;
      menungguKoneksi.current = false;
      percobaan.current += 1;
      appKit.close();
      setGalat({ teks: pesanKoneksiHpGagal(ev), jenis: 'info' });
      setLangkah((l) => ({ ...l, fase: 'idle' }));
    });

    return () => {
      lepasAkun();
      lepasState();
      lepasEvent();
    };
  }, []);

  const masukLewatHp = async () => {
    if (kunci.current) return;
    if (tandaTanganTertunda.current) {
      setGalat({ teks: PESAN.masihTertunda, jenis: 'info' });
      return;
    }
    kunci.current = true;
    setGalat(null);
    // Setelah menunggu pemutusan, hpTerhubung/alamatHp di closure ini sudah
    // basi; jalur "pakai wallet yang terhubung" dilewati, selalu connect baru.
    const baruDiputus = Boolean(pemutusan.current);
    if (baruDiputus) {
      ubahFase('connecting', 'hp');
      await pemutusan.current;
    }
    penggunaMulai.current = true;
    tandaiMulai(true);
    if (!baruDiputus && hpTerhubung && alamatHp) {
      jalankanHp(alamatHp).catch(() => gagal({ teks: PESAN.walletGagal }));
      return;
    }
    menungguKoneksi.current = true;
    percobaan.current += 1;
    ubahFase('connecting', 'hp');
    try {
      await appKit.open({ view: 'Connect' });
    } catch {
      menungguKoneksi.current = false;
      gagal({ teks: PESAN.modalGagal });
    }
  };

  const batalkan = () => {
    percobaan.current += 1;
    menungguKoneksi.current = false;
    if (jalur === 'hp') appKit.close();
    ubahFase('idle');
  };

  // Memutus wallet dikonfirmasi dulu (keputusan Hans, 22 Desember 2026).
  const [tanyaPutus, setTanyaPutus] = useState(false);
  const putuskanHp = async () => {
    setTanyaPutus(false);
    setGalat(null);
    try {
      await disconnect();
    } catch {
      // Putus sambungan gagal tidak menghalangi apa pun; staf bisa coba lagi.
    }
  };

  const tahapAktif = TAHAP_PER_FASE[fase];
  const keterangan = KETERANGAN_FASE[jalur ?? 'browser'][fase];
  const tampilkanPetunjuk =
    menungguWallet && kini - langkah.sejak >= PETUNJUK_SETELAH_MS && !(jalur === 'hp' && fase === 'connecting');
  const jedaAktif = sisaJeda > 0;
  const adaWalletBrowser = walletBrowser.length > 0;
  const bisaPilihAkun = Boolean(galat && (galat.pilihAkun || galat.alamat) && jalur === 'browser' && walletTerakhir);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-jp-hijau-sekunder">
        {modeDaftar
          ? 'Wallet dibuktikan dengan menandatangani pesan. Tidak ada biaya dan tidak ada transaksi.'
          : 'Khusus staf pabrik. Masuk dengan menandatangani pesan di wallet. Tidak ada biaya dan tidak ada transaksi.'}
      </p>

      {galat && (
        <div
          role="alert"
          className={`p-3 rounded-lg text-sm border ${
            galat.jenis === 'info'
              ? 'bg-jp-amber-muda border-jp-amber text-jp-hijau-tua'
              : 'bg-jp-merah-muda border-jp-merah-tanah text-jp-merah-tanah'
          }`}
        >
          {galat.teks}
          {jedaAktif && (
            <p className="mt-2 font-medium" aria-live="polite">
              Bisa dicoba lagi dalam {Math.ceil(sisaJeda / 1000)} detik.
            </p>
          )}
          {galat.alamat && (
            <p className="mt-2 font-mono text-xs break-all text-jp-hijau-tua select-all">{galat.alamat}</p>
          )}
          {bisaPilihAkun && !sibuk && (
            <button
              type="button"
              disabled={jedaAktif}
              onClick={() => masukLewatBrowser(walletTerakhir, { pilihAkun: true })}
              className="mt-1 min-h-[44px] text-jp-hijau-tua underline font-medium disabled:opacity-60"
            >
              Pilih akun lain
            </button>
          )}
        </div>
      )}

      {sibuk && (
        <div className="p-4 rounded-lg border border-jp-hijau-garis bg-jp-hijau-muda" aria-live="polite">
          <ol className="flex flex-col gap-2">
            {TAHAP.map((label, i) => {
              const selesai = i < tahapAktif;
              const berjalan = i === tahapAktif;
              return (
                <li key={label} className="flex items-center gap-3 text-sm">
                  <span
                    className={`flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold border ${
                      selesai
                        ? 'bg-jp-hijau-tua border-jp-hijau-tua text-jp-krem'
                        : berjalan
                          ? 'bg-jp-amber-muda border-jp-amber text-jp-hijau-tua'
                          : 'bg-jp-krem border-jp-hijau-garis text-jp-hijau-sekunder'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className={berjalan ? 'font-medium text-jp-hijau-tua' : 'text-jp-hijau-sekunder'}>
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-sm text-jp-hijau-tua">{keterangan}</p>
          {tampilkanPetunjuk && (
            <p className="mt-2 p-2 rounded-md bg-jp-amber-muda border border-jp-amber text-sm text-jp-hijau-tua">
              {PETUNJUK[jalur ?? 'browser']}
            </p>
          )}
        </div>
      )}

      {hpTerhubung && alamatHp && !sibuk && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-jp-hijau-garis text-sm">
          <span className="text-jp-hijau-sekunder">
            Wallet HP terhubung: <span className="font-mono text-jp-hijau-tua">{ringkasAlamat(alamatHp)}</span>
          </span>
          <button
            type="button"
            onClick={() => setTanyaPutus(true)}
            className="min-h-[44px] px-2 text-jp-hijau-tua underline font-medium"
          >
            Putuskan
          </button>
        </div>
      )}

      {!sibuk && (
        <div className="flex flex-col gap-3">
          {walletBrowser.map((wallet, i) => {
            const ikon = ikonAman(wallet.ikon);
            return (
              <button
                key={wallet.id}
                type="button"
                disabled={jedaAktif || nonaktif}
                onClick={() => masukLewatBrowser(wallet)}
                className={i === 0 ? KELAS_TOMBOL_UTAMA : KELAS_TOMBOL_KEDUA}
              >
                {ikon && <img src={ikon} alt="" width="20" height="20" className="size-5 rounded" />}
                {aksi} dengan {wallet.nama}
              </button>
            );
          })}
          {!adaWalletBrowser && (
            <p className="text-sm text-jp-hijau-sekunder">
              Tidak ada wallet di browser ini. Pakai aplikasi MetaMask di HP lewat tombol di bawah.
            </p>
          )}
          <button
            type="button"
            disabled={jedaAktif || nonaktif}
            onClick={masukLewatHp}
            className={adaWalletBrowser ? KELAS_TOMBOL_KEDUA : KELAS_TOMBOL_UTAMA}
          >
            {hpTerhubung && alamatHp
              ? `${aksi} dengan wallet HP ini`
              : adaWalletBrowser
                ? 'Pakai wallet di HP (kode QR)'
                : 'Hubungkan Wallet'}
          </button>
        </div>
      )}

      {sibuk && fase !== 'done' && fase !== 'verifying' && (
        <button type="button" onClick={batalkan} className={KELAS_TOMBOL_KEDUA}>
          Batalkan
        </button>
      )}

      <DialogKonfirmasi
        terbuka={tanyaPutus}
        judul="Putuskan wallet HP?"
        labelYa="Ya, putuskan"
        onYa={putuskanHp}
        onBatal={() => setTanyaPutus(false)}
      >
        Sambungan ke wallet di HP diputus. Untuk {modeDaftar ? 'mendaftar' : 'masuk'} lagi, Anda perlu memindai kode QR dan menyetujuinya di wallet.
      </DialogKonfirmasi>

      <details className="text-sm text-jp-hijau-sekunder">
        <summary className="cursor-pointer min-h-[44px] flex items-center text-jp-hijau-tua font-medium">
          Belum punya wallet?
        </summary>
        <p className="mt-1">
          {modeDaftar
            ? 'Pasang MetaMask (extension di browser laptop, atau aplikasi di HP), buat wallet baru, lalu kembali ke halaman ini untuk mendaftar.'
            : 'Pasang MetaMask (extension di browser laptop, atau aplikasi di HP), buat wallet baru, lalu daftarkan wallet itu lewat halaman Daftar. Setelah disetujui Admin JejakPangan, kembali ke halaman ini dan masuk.'}
        </p>
      </details>
    </div>
  );
}
