import { useEffect, useState } from 'react';
import { Clock, X } from 'lucide-react';
import useAuthStore from '../store/useAuthStore';
import { perluPeringatanSesi, teksSisaSesi } from '../utils/sesi';

const PERIKSA_MS = 15_000;

function jam(ms) {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(ms);
}

// Peringatan sebelum sesi 1 jam habis (D9). Dipasang sekali di main.jsx,
// jadi berlaku untuk semua peran tanpa diulang di tiap layout. Tidak
// memperpanjang sesi (keputusan Hans: batas dihitung dari login); tujuannya
// supaya isian formulir sempat disimpan sebelum user diminta masuk lagi.
// Penutupan sesinya sendiri tetap oleh services/sesi.js (useJagaSesi).
//
// Kotak melayang, bukan dialog, supaya tidak memotong orang yang sedang
// mengetik. "Tutup" menyembunyikannya sampai sesi berikutnya.
export default function PeringatanSesi() {
  const token = useAuthStore((s) => s.token);
  const kedaluwarsa = useAuthStore((s) => s.kedaluwarsa);
  const [sekarang, setSekarang] = useState(() => Date.now());
  const [ditutupUntuk, setDitutupUntuk] = useState(null);

  useEffect(() => {
    if (!token) return undefined;
    const perbarui = () => setSekarang(Date.now());
    const timer = setInterval(perbarui, PERIKSA_MS);
    // Timer di tab latar bisa ditunda browser; hitung ulang saat tab aktif.
    document.addEventListener('visibilitychange', perbarui);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', perbarui);
    };
  }, [token]);

  if (!perluPeringatanSesi(token, kedaluwarsa, sekarang) || ditutupUntuk === kedaluwarsa) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4 md:bottom-6">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-jp-amber/60 bg-jp-amber-muda px-4 py-3 text-sm text-jp-hijau-tua shadow-jp-angkat"
      >
        <Clock aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Sesi berakhir dalam {teksSisaSesi(kedaluwarsa, sekarang)}</p>
          <p className="mt-0.5">
            Simpan isian Anda sekarang. Setelah pukul {jam(kedaluwarsa)} Anda perlu masuk lagi, dan isian yang belum
            disimpan akan hilang.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDitutupUntuk(kedaluwarsa)}
          aria-label="Tutup peringatan sesi"
          className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-jp-amber/20 focus-visible:outline-2 focus-visible:outline-jp-hijau-tua"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
