import Tombol from './Tombol';

// Keadaan memuat, kosong, dan galat yang dipakai bersama layar internal.

export function Pemuat({ teks = 'Memuat...' }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10">
      <span
        aria-hidden="true"
        className="size-5 animate-spin rounded-full border-2 border-jp-hijau-garis border-t-jp-hijau-tua motion-reduce:animate-none"
      />
      <span className="text-sm text-jp-abu-teks">{teks}</span>
    </div>
  );
}

export function Kosong({ judul, children, aksi }) {
  return (
    <div className="border-y border-jp-hijau-garis py-6">
      {judul && <p className="font-medium text-jp-tinta">{judul}</p>}
      {children && <p className="mt-0.5 max-w-prose text-sm text-jp-abu-teks">{children}</p>}
      {aksi && <div className="mt-4">{aksi}</div>}
    </div>
  );
}

export function Galat({ pesan = 'Tidak bisa memuat data. Periksa koneksi lalu coba lagi.', onUlang }) {
  return (
    <div role="alert" className="border-y border-jp-merah-tanah py-6">
      <p className="text-jp-merah-tanah">{pesan}</p>
      {onUlang && (
        <Tombol varian="kedua" onClick={onUlang} className="mt-4">
          Muat ulang
        </Tombol>
      )}
    </div>
  );
}
