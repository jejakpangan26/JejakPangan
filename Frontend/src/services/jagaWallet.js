import { useEffect } from 'react';
import useAuthStore from '../store/useAuthStore';
import { useWalletBrowser } from './walletBrowser';
import { keluarKeSplash } from './sesi';
import { masihTersambung, walletSesi } from './walletSesi';

// Sesi Admin Pabrik yang masuk dengan wallet ikut berakhir bila wallet itu
// terputus, dikunci, atau berganti akun (keputusan Hans, 22 Desember 2026).
// Setelah itu aplikasi kembali ke splash screen dan operator harus
// menghubungkan wallet lagi sampai berhasil.
//
// Wallet yang dipakai login dicatat di services/walletSesi.js. Login nomor HP +
// PIN tidak mencatat apa pun, jadi tidak dijaga di sini.

export function useJagaWallet() {
  const token = useAuthStore((s) => s.token);
  const role = useAuthStore((s) => s.role);
  const walletBrowser = useWalletBrowser();
  const sesi = token && role === 'mill_operator' ? walletSesi() : null;
  const provider =
    sesi?.jalur === 'browser' ? walletBrowser.find((w) => w.id === sesi.idWallet)?.provider ?? null : null;

  // Extension: akun dikunci/diputus/diganti memicu accountsChanged. Saat
  // halaman dibuka, eth_accounts diperiksa sekali (wallet terkunci = []).
  useEffect(() => {
    if (!sesi || sesi.jalur !== 'browser' || !provider) return undefined;
    const periksa = (akun) => {
      if (!masihTersambung(akun, sesi.alamat)) keluarKeSplash('wallet-terputus');
    };
    provider.request({ method: 'eth_accounts' }).then(periksa).catch(() => {});
    provider.on?.('accountsChanged', periksa);
    return () => provider.removeListener?.('accountsChanged', periksa);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sesi dibaca ulang tiap render; cukup bergantung pada alamat dan provider.
  }, [sesi?.alamat, sesi?.jalur, provider]);

  // WalletConnect: hanya perubahan tersambung -> terputus (atau akun berganti)
  // yang mengakhiri sesi, supaya pemulihan sambungan setelah refresh tidak
  // dianggap terputus.
  useEffect(() => {
    if (!sesi || sesi.jalur !== 'hp') return undefined;
    let lepas = () => {};
    let batal = false;
    import('./walletKit')
      .then(({ appKit }) => {
        if (batal) return;
        let pernahTersambung = false;
        // Tab baru/browser dibuka ulang: bila sambungan WalletConnect tidak
        // pulih dalam beberapa detik, wallet dianggap sudah terputus.
        const batasPulih = setTimeout(() => {
          if (!pernahTersambung) keluarKeSplash('wallet-terputus');
        }, 6000);
        const lepasAkun = appKit.subscribeAccount((akun) => {
          if (akun.isConnected) {
            pernahTersambung = true;
            if (akun.address && akun.address.toLowerCase() !== sesi.alamat) keluarKeSplash('wallet-terputus');
          } else if (pernahTersambung) {
            keluarKeSplash('wallet-terputus');
          }
        }, 'eip155');
        lepas = () => {
          clearTimeout(batasPulih);
          lepasAkun();
        };
      })
      .catch(() => {});
    return () => {
      batal = true;
      lepas();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lihat efek di atas.
  }, [sesi?.alamat, sesi?.jalur]);
}
