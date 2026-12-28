import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Camera, ImageUp, Info, Search } from 'lucide-react';
import { bacaQrDariFoto, buatDekoder } from '../services/dekoderQr';
import { daftarOriginResmi, pesanTafsiran, tafsirkanNomorBatch, tafsirkanQr } from '../utils/pindaiQr';

// Pemindai QR beras -- `/pindai`, dibuka dari tombol "Scan QR Beras" dan
// "Verifikasi Sekarang" di landing. Publik, tanpa login.
//
// Kamera bawaan HP sudah bisa membuka QR label (isinya URL biasa). Halaman ini
// menambah dua hal: bisa dipakai dari laptop, dan menolak QR yang mengarah ke
// domain selain jejakpangan.com (QR palsu di kemasan tiruan). Kalau kamera tidak
// bisa dipakai, masih ada unggah foto QR dan ketik nomor batch.

const JEDA_PINDAI_MS = 250;

function pesanKamera(err) {
  if (typeof window !== 'undefined' && !window.isSecureContext) return 'Kamera hanya bisa dipakai di halaman HTTPS.';
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Izin kamera ditolak. Izinkan kamera di pengaturan browser, atau pakai foto QR / nomor batch di bawah.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Kamera tidak ditemukan di perangkat ini. Pakai foto QR atau ketik nomor batch di bawah.';
    case 'NotReadableError':
      return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.';
    default:
      return 'Kamera tidak bisa dibuka di browser ini. Pakai foto QR atau ketik nomor batch di bawah.';
  }
}

const GAYA_PESAN = {
  info: 'border-jp-hijau-garis bg-jp-hijau-muda text-jp-hijau-tua',
  peringatan: 'border-jp-amber bg-jp-amber-muda text-jp-hijau-tua',
  galat: 'border-jp-merah-tanah bg-jp-merah-muda text-jp-merah-tanah',
};

export default function Pindai() {
  const navigate = useNavigate();
  const originResmi = useMemo(() => daftarOriginResmi(window.location.origin), []);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const dekoderRef = useRef(null);
  const timerRef = useRef(null);
  const sibukRef = useRef(false);
  const terakhirRef = useRef(null);
  const hidupRef = useRef(true);

  const [kamera, setKamera] = useState('menyiapkan'); // menyiapkan | menyala | mati
  const [pesan, setPesan] = useState(null);
  const [nomor, setNomor] = useState('');

  const hentikanKamera = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const bukaHalaman = useCallback(
    (halaman) => {
      hentikanKamera();
      navigate(halaman);
    },
    [hentikanKamera, navigate]
  );

  const tangani = useCallback(
    (teks) => {
      const hasil = tafsirkanQr(teks, originResmi);
      if (hasil.ok) {
        bukaHalaman(hasil.halaman);
        return;
      }
      // QR yang sama terbaca berkali-kali per detik; pesannya cukup sekali.
      if (teks !== terakhirRef.current) {
        terakhirRef.current = teks;
        setPesan({ jenis: hasil.alasan === 'domain_lain' ? 'galat' : 'peringatan', teks: pesanTafsiran(hasil) });
      }
    },
    [bukaHalaman, originResmi]
  );

  const nyalakanKamera = useCallback(async () => {
    setPesan(null);
    setKamera('menyiapkan');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(new Error('getUserMedia tidak tersedia'), { name: 'NotSupportedError' });
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (!hidupRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      dekoderRef.current ??= await buatDekoder();
      if (!hidupRef.current) return;
      setKamera('menyala');

      timerRef.current = setInterval(async () => {
        const v = videoRef.current;
        if (sibukRef.current || !v || v.readyState < 2) return;
        sibukRef.current = true;
        try {
          const teks = await dekoderRef.current.baca(v);
          if (teks) tangani(teks);
        } catch {
          // frame ini gagal dibaca; coba frame berikutnya
        } finally {
          sibukRef.current = false;
        }
      }, JEDA_PINDAI_MS);
    } catch (err) {
      hentikanKamera();
      if (!hidupRef.current) return;
      setKamera('mati');
      setPesan({ jenis: 'galat', teks: pesanKamera(err) });
    }
  }, [hentikanKamera, tangani]);

  useEffect(() => {
    hidupRef.current = true;
    // Kamera langsung dinyalakan: pengguna datang ke halaman ini untuk memindai.
    // Lewat setTimeout supaya tidak men-set state langsung di badan effect.
    const t = setTimeout(nyalakanKamera, 0);
    return () => {
      hidupRef.current = false;
      clearTimeout(t);
      hentikanKamera();
    };
  }, [nyalakanKamera, hentikanKamera]);

  const unggahFoto = async (e) => {
    const berkas = e.target.files?.[0];
    e.target.value = '';
    if (!berkas) return;
    setPesan({ jenis: 'info', teks: 'Membaca QR dari foto...' });
    try {
      dekoderRef.current ??= await buatDekoder();
      const teks = await bacaQrDariFoto(dekoderRef.current, berkas);
      if (!teks) {
        setPesan({ jenis: 'peringatan', teks: 'Tidak ada QR yang terbaca di foto itu. Pastikan QR terlihat utuh, jelas, dan tidak buram.' });
        return;
      }
      terakhirRef.current = null;
      tangani(teks);
    } catch {
      setPesan({ jenis: 'galat', teks: 'Foto tidak bisa dibaca. Coba foto lain.' });
    }
  };

  const kirimNomor = (e) => {
    e.preventDefault();
    const n = tafsirkanNomorBatch(nomor);
    if (!n) {
      setPesan({ jenis: 'peringatan', teks: 'Nomor batch hanya berisi angka, misalnya 69. Nomornya tercetak di bawah QR.' });
      return;
    }
    bukaHalaman(`/verify/${n}`);
  };

  return (
    <div className="min-h-screen bg-jp-krem pb-12">
      <div className="mx-auto flex max-w-md flex-col gap-5 px-4 py-6">
        <Link to="/" className="inline-flex items-center gap-1.5 self-start text-sm text-jp-hijau-tua underline">
          <ArrowLeft aria-hidden="true" className="size-4" /> Beranda
        </Link>

        <header>
          <h1 className="font-heading text-2xl font-bold text-jp-hijau-tua">Pindai QR Beras</h1>
          <p className="mt-1 text-sm text-jp-hijau-sekunder">
            Arahkan kamera ke QR pada kemasan. Halaman verifikasi terbuka otomatis begitu QR terbaca.
          </p>
        </header>

        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-jp-hijau-tua">
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label="Pratinjau kamera"
            className={`h-full w-full object-cover ${kamera === 'menyala' ? '' : 'invisible'}`}
          />
          {kamera === 'menyala' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[16%] rounded-xl border-2 border-jp-amber shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]"
            />
          )}
          {kamera !== 'menyala' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-jp-krem">
              {kamera === 'menyiapkan' ? (
                <div className="size-8 animate-spin rounded-full border-4 border-jp-amber border-t-transparent" />
              ) : (
                <Camera aria-hidden="true" className="size-9" />
              )}
              <p className="text-sm">{kamera === 'menyiapkan' ? 'Menyalakan kamera...' : 'Kamera belum menyala'}</p>
              {kamera === 'mati' && (
                <button
                  type="button"
                  onClick={nyalakanKamera}
                  className="min-h-[44px] rounded-full bg-jp-amber px-5 text-sm font-bold text-jp-hijau-tua hover:opacity-90"
                >
                  Coba nyalakan kamera
                </button>
              )}
            </div>
          )}
        </div>

        <div aria-live="polite">
          {pesan && (
            <p className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${GAYA_PESAN[pesan.jenis]}`}>
              {pesan.jenis === 'info' ? (
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              ) : (
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              )}
              <span>{pesan.teks}</span>
            </p>
          )}
        </div>

        <label className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-lg border border-jp-hijau-tua text-sm font-medium text-jp-hijau-tua hover:bg-jp-hijau-muda focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-jp-amber">
          <ImageUp aria-hidden="true" className="size-4" /> Pindai dari foto QR
          <input type="file" accept="image/*" onChange={unggahFoto} className="sr-only" />
        </label>

        <form onSubmit={kirimNomor} className="flex flex-col gap-2">
          <label htmlFor="nomor-batch" className="text-xs font-bold text-jp-hijau-tua">
            Atau cek status dengan nomor batch
          </label>
          <div className="flex gap-2">
            <input
              id="nomor-batch"
              inputMode="numeric"
              autoComplete="off"
              value={nomor}
              onChange={(e) => setNomor(e.target.value)}
              placeholder="contoh: 69"
              className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-jp-hijau-garis bg-jp-krem px-3 text-jp-hijau-tua focus:border-jp-amber focus:outline-none focus:ring-1 focus:ring-jp-amber"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-jp-hijau-tua px-4 text-sm font-bold text-jp-krem hover:opacity-90"
            >
              <Search aria-hidden="true" className="size-4" /> Cek
            </button>
          </div>
          <p className="text-xs text-jp-hijau-sekunder">Nomor batch hanya menampilkan status. Data asal dan mutu dibuka lewat QR.</p>
        </form>

        <p className="text-xs leading-relaxed text-jp-hijau-sekunder">
          Kamera bawaan HP juga bisa: arahkan ke QR, lalu ketuk tautan <span className="font-medium">jejakpangan.com</span> yang
          muncul. Kalau tautannya mengarah ke situs lain, jangan dibuka.
        </p>
      </div>
    </div>
  );
}
