import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppKitAccount, useDisconnect } from '@reown/appkit/react';
import { appKit, PENANDA_GALAT } from '../../services/walletKit';
import api from '../../services/api';
import useAuthStore from '../../store/useAuthStore';
import { getLoginDestination } from '../../utils/roles';

// Login wallet Admin Pabrik (user-flow.md 3.1.B, L02). Dimuat lazy dari
// Login.jsx: modul ini menarik Reown AppKit, jangan diimpor statis.
//
// Connect dan tanda tangan adalah dua langkah teknis (tantangan butuh alamat
// wallet), ditampilkan sebagai satu alur dengan indikator tahap
// (keputusan.md bagian 5):
//   1. Hubungkan wallet lewat modal AppKit.
//   2. POST /auth/wallet/challenge {address} -> {nonce, message, expiresAt},
//      lalu personal_sign atas `message` APA ADANYA (kontrak-api.md,
//      "Metode signing wallet").
//   3. POST /auth/wallet/verify {nonce, signature} -> {token, user}.

// Penanda bahwa staf menekan tombol masuk di tab ini, bertahan 5 menit di
// sessionStorage: di HP, kembali dari aplikasi wallet bisa me-reload tab,
// dan sambungan yang baru dibuat itu tidak boleh ikut diputus.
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
  connecting: 'Pilih wallet di jendela yang terbuka.',
  challenge: 'Menyiapkan pesan untuk ditandatangani...',
  signing:
    'Buka wallet Anda dan setujui permintaan tanda tangan. Tidak ada biaya dan tidak ada transaksi. Bila wallet tidak terbuka sendiri, buka aplikasi MetaMask secara manual.',
  verifying: 'Memeriksa tanda tangan...',
  done: 'Berhasil. Membuka halaman pabrik...',
};

const PESAN = {
  ditolakDiWallet: 'Permintaan tanda tangan dibatalkan di wallet. Tekan tombol di bawah untuk mencoba lagi.',
  sambungDibatalkan: 'Permintaan sambung dibatalkan di wallet. Tekan tombol di bawah, lalu setujui di wallet.',
  belumDiizinkan:
    'MetaMask belum mengizinkan akun ini untuk situs ini. Tekan "Ganti wallet", lalu hubungkan lagi dan pilih akun yang terdaftar.',
  belumTerhubung: 'Wallet belum terhubung. Tekan tombol di bawah untuk mencoba lagi.',
  belumTerdaftar:
    'Wallet ini belum terdaftar sebagai akun Admin Pabrik. Berikan alamat wallet di bawah ke Admin Sistem untuk didaftarkan.',
  nonaktif: 'Akun ini sedang dinonaktifkan. Hubungi Admin Sistem.',
  kedaluwarsa: 'Waktu untuk menandatangani sudah habis. Tekan tombol di bawah, lalu segera setujui di wallet.',
  tidakCocok:
    'Tanda tangan tidak cocok dengan wallet yang terhubung. Pastikan akun di wallet tidak berganti, lalu coba lagi.',
  jaringan:
    'Wallet sedang memakai jaringan yang tidak dikenali. Buka wallet, pilih jaringan Polygon Amoy, lalu coba lagi.',
  walletTidakDidukung:
    'Tanda tangan dari wallet ini tidak bisa dibaca. Pakai MetaMask atau wallet biasa, lalu coba lagi.',
  walletGagal: 'Wallet tidak menanggapi. Buka aplikasi wallet, lalu coba lagi.',
  modalGagal: 'Jendela wallet tidak bisa dibuka. Muat ulang halaman, lalu coba lagi.',
  tanpaKoneksi: 'Tidak bisa terhubung ke server JejakPangan. Periksa internet, lalu coba lagi.',
  lambat: 'Server terlalu lama menjawab. Periksa internet, lalu coba lagi.',
  terlaluSering: 'Terlalu banyak percobaan masuk. Tunggu 15 menit, lalu coba lagi.',
  metodeMati: 'Masuk dengan wallet sedang tidak tersedia. Hubungi Admin Sistem.',
  serverBermasalah: 'Server JejakPangan sedang bermasalah. Coba lagi beberapa saat lagi.',
  akunLama: 'Akun ini tidak dipakai lagi di JejakPangan.',
  masihTertunda:
    'Masih ada permintaan tanda tangan sebelumnya di wallet. Buka MetaMask, tolak atau setujui permintaan itu, lalu tekan tombol lagi.',
  umum: 'Masuk dengan wallet gagal. Coba lagi.',
};

// personal_sign menerima pesan dalam bentuk hex UTF-8. Hasilnya sama dengan
// signMessage() ethers, yang dipakai Backend untuk verifikasi (verifyMessage).
function utf8KeHex(teks) {
  const bytes = new TextEncoder().encode(teks);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function ringkasAlamat(alamat) {
  return alamat ? `${alamat.slice(0, 6)}...${alamat.slice(-4)}` : '';
}

// Galat dari wallet (EIP-1193 / WalletConnect).
function pesanGalatWallet(err) {
  const kode = err?.code ?? err?.cause?.code;
  const teks = String(err?.message ?? err?.cause?.message ?? '');
  // 4001 EIP-1193 dan 5000 WalletConnect: pengguna menolak.
  if (kode === 4001 || kode === 5000 || kode === 'ACTION_REJECTED' || /reject|denied|declin|cancel/i.test(teks)) {
    return { teks: PESAN.ditolakDiWallet, jenis: 'info' };
  }
  // -32002: masih ada permintaan lain yang menunggu jawaban di wallet.
  if (kode === -32002) return { teks: PESAN.masihTertunda, jenis: 'info' };
  // 4100: akun/metode belum diizinkan untuk situs ini.
  if (kode === 4100) return { teks: PESAN.belumDiizinkan };
  // 4901 terputus dari jaringan, 4902 jaringan tidak dikenal wallet.
  if (kode === 4901 || kode === 4902 || /chain|network/i.test(teks)) {
    return { teks: PESAN.jaringan };
  }
  // Penyebab lain: sertakan kode dan pesan asli wallet supaya bisa ditelusuri.
  return { teks: `${PESAN.walletGagal} (kode ${kode ?? '-'}: ${teks.slice(0, 160) || 'tanpa keterangan'})` };
}

// Galat saat menyambungkan wallet di modal AppKit (event CONNECT_ERROR /
// USER_REJECTED). Pesan dari persiapan wallet (services/walletKit.js) sudah
// berbahasa Indonesia; selain itu pesan aslinya ikut ditampilkan.
function pesanKoneksiGagal(ev) {
  const pesan = String(ev?.properties?.message ?? '');
  const i = pesan.indexOf(PENANDA_GALAT);
  if (i >= 0) return pesan.slice(i + PENANDA_GALAT.length);
  if (ev?.event === 'USER_REJECTED') return PESAN.sambungDibatalkan;
  return `${PESAN.walletGagal} (${pesan || 'tanpa keterangan'})`;
}

// Galat dari Backend. Semua kegagalan login wallet memakai kode yang sama
// (401 UNAUTHORIZED, Backend/src/lib/errors.js:46), jadi kasusnya dibedakan
// dari isi `message` (Backend/src/auth/providers/wallet.js:112-147). Bila
// teks di Backend berubah, kasus jatuh ke pesan server apa adanya.
function pesanGalatServer(err, langkah) {
  if (!err?.response) {
    return { teks: err?.code === 'ECONNABORTED' ? PESAN.lambat : PESAN.tanpaKoneksi };
  }
  const status = err.response.status;
  const kode = err.response.data?.error?.code;
  const pesan = err.response.data?.message ?? '';

  if (status === 429) return { teks: PESAN.terlaluSering };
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

export default function LoginWallet({ next }) {
  const navigate = useNavigate();
  const setCredentials = useAuthStore((state) => state.setCredentials);
  const { address, isConnected } = useAppKitAccount({ namespace: 'eip155' });
  const { disconnect } = useDisconnect();

  // idle | connecting | challenge | signing | verifying | done
  const [fase, setFase] = useState('idle');
  const [galat, setGalat] = useState(null);
  const [alamatGagal, setAlamatGagal] = useState('');
  // Alamat yang terakhir dibaca langsung dari wallet (eth_accounts). Catatan
  // AppKit bisa tertinggal bila akun di MetaMask diganti.
  const [alamatTerbaca, setAlamatTerbaca] = useState(null);

  // Nomor percobaan. Percobaan yang dibatalkan (tombol Batalkan, atau
  // percobaan baru) diabaikan saat hasilnya datang terlambat.
  const percobaan = useRef(0);
  const menungguKoneksi = useRef(false);
  const modalTerbuka = useRef(false);
  // Sambungan wallet yang dipulihkan otomatis dari kunjungan sebelumnya
  // diputus: setiap login harus connect dan tanda tangan ulang (keputusan
  // Hans, 2026-11-28). Setelah tombol ditekan, sambungan dibiarkan.
  const penggunaMulai = useRef(baruSajaMulai());
  // Pemutusan sambungan lama yang sedang berjalan. Tombol masuk menunggunya
  // dulu: bila connect baru dikirim ke MetaMask selagi pemutusan belum
  // selesai, MetaMask menolaknya dan modal menampilkan "Connection declined".
  const pemutusan = useRef(null);
  // Kunci tombol secara sinkron: klik cepat dua kali tidak boleh memulai dua
  // percobaan (dua tantangan, dua permintaan tanda tangan di wallet).
  const kunci = useRef(false);
  // Permintaan personal_sign yang belum dijawab wallet. Aplikasi tidak bisa
  // membatalkannya di wallet, jadi percobaan baru ditahan sampai yang lama
  // dijawab, supaya antrean di MetaMask tidak menumpuk.
  const tandaTanganTertunda = useRef(null);

  useEffect(() => {
    if (fase === 'idle') kunci.current = false;
  }, [fase]);

  const gagal = (info, alamat = '') => {
    setGalat(info);
    setAlamatGagal(info.tampilkanAlamat ? alamat : '');
    setFase('idle');
  };

  const jalankan = async (alamatAppKit) => {
    const id = ++percobaan.current;
    const aktif = () => percobaan.current === id;
    setGalat(null);
    setAlamatGagal('');

    const provider = appKit.getWalletProvider();
    if (!provider?.request) {
      gagal({ teks: PESAN.walletGagal });
      return;
    }

    setFase('challenge');
    // Tanya wallet akun mana yang aktif sekarang. Tantangan dan tanda tangan
    // memakai alamat ini, bukan catatan AppKit yang bisa basi.
    let alamat;
    try {
      const akun = await provider.request({ method: 'eth_accounts' });
      alamat = Array.isArray(akun) && akun[0] ? akun[0] : null;
    } catch {
      alamat = null;
    }
    if (!aktif()) return;
    if (!alamat) {
      gagal({ teks: PESAN.belumTerhubung, jenis: 'info' });
      return;
    }
    if (alamat.toLowerCase() !== String(alamatAppKit ?? '').toLowerCase()) {
      setAlamatTerbaca(alamat);
    }

    let tantangan;
    try {
      const res = await api.post('/auth/wallet/challenge', { address: alamat });
      tantangan = res.data.data;
    } catch (err) {
      if (aktif()) gagal(pesanGalatServer(err, 'challenge'));
      return;
    }
    if (!aktif()) return;

    setFase('signing');
    let signature;
    try {
      const janji = provider.request({
        method: 'personal_sign',
        params: [utf8KeHex(tantangan.message), alamat],
      });
      tandaTanganTertunda.current = janji;
      const lepas = () => {
        if (tandaTanganTertunda.current === janji) tandaTanganTertunda.current = null;
      };
      janji.then(lepas, lepas);
      signature = await janji;
    } catch (err) {
      console.warn('[JejakPangan] personal_sign gagal', err?.code, err?.message, err);
      if (aktif()) gagal(pesanGalatWallet(err));
      return;
    }
    if (!aktif()) return;

    // Backend hanya menerima tanda tangan 65 byte (wallet.js:36). Smart wallet
    // mengembalikan bentuk lain; dihentikan di sini dengan pesan yang jelas.
    if (typeof signature !== 'string' || !/^0x[0-9a-fA-F]{130}$/.test(signature)) {
      gagal({ teks: PESAN.walletTidakDidukung });
      return;
    }

    setFase('verifying');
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

    setFase('done');
    tandaiMulai(false);
    setCredentials(data.user, data.token);
    navigate(getLoginDestination(data.user.role, next), { replace: true });
  };

  // Callback langganan selalu memanggil versi `jalankan` terbaru.
  const jalankanRef = useRef(jalankan);
  useEffect(() => {
    jalankanRef.current = jalankan;
  });

  // Lanjut ke tantangan begitu wallet terhubung, hanya bila koneksi itu
  // diminta lewat tombol di layar ini (bukan sambungan lama yang dipulihkan).
  useEffect(() => {
    const lanjutBilaTerhubung = () => {
      const alamat = appKit.getAddress('eip155');
      if (!menungguKoneksi.current || !alamat) return false;
      menungguKoneksi.current = false;
      setAlamatTerbaca(null);
      appKit.close();
      jalankanRef.current(alamat);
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
        setFase('idle');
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
      setGalat({ teks: pesanKoneksiGagal(ev), jenis: 'info' });
      setFase('idle');
    });

    return () => {
      lepasAkun();
      lepasState();
      lepasEvent();
    };
  }, []);

  const mulai = async () => {
    if (kunci.current) return;
    if (tandaTanganTertunda.current) {
      setGalat({ teks: PESAN.masihTertunda, jenis: 'info' });
      return;
    }
    kunci.current = true;
    setGalat(null);
    setAlamatGagal('');
    // Setelah menunggu pemutusan, isConnected/address di closure ini sudah
    // basi; jalur "pakai wallet yang terhubung" dilewati, selalu connect baru.
    const baruDiputus = Boolean(pemutusan.current);
    if (baruDiputus) {
      setFase('connecting');
      await pemutusan.current;
    }
    penggunaMulai.current = true;
    tandaiMulai(true);
    if (!baruDiputus && isConnected && address) {
      jalankan(address);
      return;
    }
    menungguKoneksi.current = true;
    percobaan.current += 1;
    setFase('connecting');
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
    appKit.close();
    setFase('idle');
  };

  const gantiWallet = async () => {
    setGalat(null);
    setAlamatGagal('');
    setAlamatTerbaca(null);
    try {
      await disconnect();
    } catch {
      // Putus sambungan gagal tidak menghalangi apa pun; staf bisa coba lagi.
    }
  };

  const sibuk = fase !== 'idle';
  const tahapAktif = TAHAP_PER_FASE[fase];

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-jp-hijau-sekunder">
        Khusus staf pabrik. Masuk dengan menandatangani pesan di wallet. Tidak ada biaya dan tidak ada
        transaksi.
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
          {alamatGagal && (
            <p className="mt-2 font-mono text-xs break-all text-jp-hijau-tua select-all">{alamatGagal}</p>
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
          <p className="mt-3 text-sm text-jp-hijau-tua">{KETERANGAN_FASE[fase]}</p>
        </div>
      )}

      {isConnected && address && !sibuk && (
        <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-jp-hijau-garis text-sm">
          <span className="text-jp-hijau-sekunder">
            Wallet terhubung: <span className="font-mono text-jp-hijau-tua">{ringkasAlamat(alamatTerbaca ?? address)}</span>
          </span>
          <button
            type="button"
            onClick={gantiWallet}
            className="min-h-[44px] px-2 text-jp-hijau-tua underline font-medium"
          >
            Ganti wallet
          </button>
        </div>
      )}

      {!sibuk && (
        <button
          type="button"
          onClick={mulai}
          className="w-full min-h-[48px] bg-jp-hijau-tua text-jp-krem font-medium rounded-full hover:opacity-90 active:scale-[0.98] transition-all shadow-sm"
        >
          {isConnected && address ? 'Masuk dengan wallet ini' : 'Hubungkan Wallet'}
        </button>
      )}

      {sibuk && fase !== 'done' && fase !== 'verifying' && (
        <button
          type="button"
          onClick={batalkan}
          className="w-full min-h-[48px] bg-white border border-jp-hijau-garis text-jp-hijau-tua font-medium rounded-full"
        >
          Batalkan
        </button>
      )}

      <details className="text-sm text-jp-hijau-sekunder">
        <summary className="cursor-pointer min-h-[44px] flex items-center text-jp-hijau-tua font-medium">
          Belum punya wallet?
        </summary>
        <p className="mt-1">
          Pasang aplikasi MetaMask di HP, buat wallet baru, lalu berikan alamat wallet ke Admin Sistem supaya
          didaftarkan sebagai akun Admin Pabrik. Setelah terdaftar, kembali ke halaman ini dan tekan
          &quot;Hubungkan Wallet&quot;.
        </p>
      </details>
    </div>
  );
}
