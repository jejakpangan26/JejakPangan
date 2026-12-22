import Tombol from './Tombol';

// Keadaan memuat, kosong, dan galat yang dipakai bersama layar internal.

export function Pemuat({ teks = 'Memuat...' }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 py-14">
      <span
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-[3px] border-jp-hijau-garis border-t-jp-hijau-tua"
      />
      <span className="text-sm text-jp-abu-teks">{teks}</span>
    </div>
  );
}

export function Kosong({ ikon: Ikon, judul, children, aksi }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-jp-hijau-garis px-6 py-10 text-center">
      {Ikon && (
        <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-jp-hijau-muda text-jp-hijau-tua">
          <Ikon aria-hidden="true" className="size-5" />
        </span>
      )}
      {judul && <p className="font-medium text-jp-tinta">{judul}</p>}
      {children && <p className="max-w-sm text-sm text-jp-abu-teks">{children}</p>}
      {aksi && <div className="mt-2">{aksi}</div>}
    </div>
  );
}

export function Galat({ pesan = 'Tidak bisa memuat data. Periksa koneksi lalu coba lagi.', onUlang }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-jp-merah-tanah/30 bg-jp-merah-muda px-6 py-8 text-center"
    >
      <p className="text-jp-merah-tanah">{pesan}</p>
      {onUlang && (
        <Tombol varian="kedua" onClick={onUlang}>
          Muat ulang
        </Tombol>
      )}
    </div>
  );
}
