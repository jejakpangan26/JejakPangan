// Kelas isian formulir layar internal: latar putih, fokus amber.
export function kelasInput(error) {
  return `w-full min-h-[44px] px-3 rounded-md border bg-jp-putih text-jp-tinta placeholder:text-jp-abu-teks/70 transition-colors focus:outline-none ${
    error
      ? 'border-jp-merah-tanah focus:ring-2 focus:ring-jp-merah-tanah/30'
      : 'border-jp-hijau-garis hover:border-jp-hijau-nonaktif focus:border-jp-amber focus:ring-2 focus:ring-jp-amber/30'
  }`;
}

// Tombol dasar layar internal. Sudutnya sama dengan isian (rounded-md);
// bentuk pil hanya dipakai di landing.
const VARIAN = {
  utama: 'bg-jp-hijau-tua text-jp-krem hover:bg-jp-hijau-sekunder',
  aksen: 'bg-jp-amber text-jp-hijau-tua hover:brightness-95',
  kedua: 'border border-jp-hijau-garis bg-jp-putih text-jp-hijau-tua hover:border-jp-hijau-tua',
  bahaya: 'bg-jp-merah-tanah text-jp-krem hover:brightness-110',
  'bahaya-garis': 'border border-jp-merah-tanah bg-jp-putih text-jp-merah-tanah hover:bg-jp-merah-muda',
  polos: 'text-jp-hijau-tua hover:bg-jp-hijau-muda',
};

const UKURAN = {
  kecil: 'min-h-[44px] px-3 text-sm gap-1.5',
  sedang: 'min-h-[44px] px-5 text-[15px] gap-2',
};

export function kelasTombol({ varian = 'utama', ukuran = 'sedang', penuh = false, className = '' } = {}) {
  return [
    'inline-flex items-center justify-center rounded-md font-medium transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber',
    'disabled:cursor-not-allowed disabled:opacity-60',
    VARIAN[varian] ?? VARIAN.utama,
    UKURAN[ukuran] ?? UKURAN.sedang,
    penuh ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

// Tabel daftar: garis tegas di atas judul kolom, garis tipis antarbaris.
export const TABEL = {
  tabel: 'w-full border-t border-jp-hijau-tua text-sm',
  judul: 'border-b border-jp-hijau-garis py-2.5 pr-4 text-left text-xs font-medium text-jp-abu-teks last:pr-0',
  baris: 'border-b border-jp-hijau-garis hover:bg-jp-putih',
  sel: 'py-3 pr-4 align-baseline text-jp-tinta last:pr-0',
};
