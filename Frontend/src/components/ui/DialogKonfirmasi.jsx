import { useEffect, useRef } from 'react';

// Dialog konfirmasi untuk aksi yang mengakhiri sesi, mis. Keluar atau memutus
// wallet. Memakai <dialog> bawaan browser: fokus terkunci di dalam dialog,
// Esc dan klik di luar kotak sama dengan "Batal". Fokus awal ada di tombol
// Batal supaya Enter tidak langsung mengeluarkan user.
//
// Props:
// - terbuka: tampil atau tidak.
// - judul, children: pertanyaan dan penjelasannya.
// - labelYa, labelBatal: teks tombol.
// - onYa, onBatal: dipanggil saat user memilih.
// - sibuk: aksi sedang berjalan; tombol dimatikan.
export default function DialogKonfirmasi({ terbuka, judul, children, labelYa = 'Ya, keluar', labelBatal = 'Batal', onYa, onBatal, sibuk = false }) {
  const ref = useRef(null);
  const batalRef = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (terbuka && !d.open) {
      d.showModal();
      batalRef.current?.focus();
    }
    if (!terbuka && d.open) d.close();
  }, [terbuka]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return undefined;
    // Esc memicu 'cancel'; klik pada backdrop = target dialog itu sendiri.
    const batal = (e) => {
      e.preventDefault();
      if (!sibuk) onBatal?.();
    };
    const klik = (e) => {
      if (e.target === d && !sibuk) onBatal?.();
    };
    d.addEventListener('cancel', batal);
    d.addEventListener('click', klik);
    return () => {
      d.removeEventListener('cancel', batal);
      d.removeEventListener('click', klik);
    };
  }, [onBatal, sibuk]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="judul-konfirmasi"
      aria-describedby="isi-konfirmasi"
      className="m-auto w-[min(92vw,420px)] rounded-2xl border border-jp-hijau-garis bg-jp-krem p-0 text-jp-hijau-tua backdrop:bg-black/40"
    >
      <div className="p-5 sm:p-6">
        <h2 id="judul-konfirmasi" className="font-heading text-lg font-bold">
          {judul}
        </h2>
        <div id="isi-konfirmasi" className="mt-2 text-sm text-jp-hijau-sekunder">
          {children}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={batalRef}
            type="button"
            disabled={sibuk}
            onClick={onBatal}
            className="min-h-[44px] rounded-full border border-jp-hijau-garis bg-white px-5 font-medium text-jp-hijau-tua hover:bg-jp-hijau-muda disabled:opacity-60"
          >
            {labelBatal}
          </button>
          <button
            type="button"
            disabled={sibuk}
            onClick={onYa}
            className="min-h-[44px] rounded-full bg-jp-merah-tanah px-5 font-medium text-white hover:opacity-90 disabled:opacity-60"
          >
            {sibuk ? 'Memproses...' : labelYa}
          </button>
        </div>
      </div>
    </dialog>
  );
}
