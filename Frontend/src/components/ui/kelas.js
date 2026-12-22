// Kelas isian formulir layar internal: latar putih, sudut membulat, fokus amber.
export function kelasInput(error) {
  return `w-full min-h-[44px] px-4 rounded-xl border bg-jp-putih text-jp-tinta placeholder:text-jp-abu-teks/70 transition-colors focus:outline-none ${
    error
      ? 'border-jp-merah-tanah focus:ring-2 focus:ring-jp-merah-tanah/30'
      : 'border-jp-hijau-garis hover:border-jp-hijau-nonaktif focus:border-jp-amber focus:ring-2 focus:ring-jp-amber/30'
  }`;
}

// Tombol dasar layar internal. Bentuk pil dan ukurannya mengikuti tombol di
// hero landing ("Scan QR Beras", "Pelajari Cara Kerja", "Masuk").
const VARIAN = {
  utama: 'bg-jp-hijau-tua text-jp-krem hover:bg-jp-hijau-sekunder',
  aksen: 'bg-jp-amber text-jp-hijau-tua hover:brightness-95',
  kedua: 'border border-jp-hijau-garis bg-jp-putih text-jp-hijau-tua hover:border-jp-hijau-tua',
  bahaya: 'bg-jp-merah-tanah text-jp-krem hover:brightness-110',
  'bahaya-garis': 'border border-jp-merah-tanah bg-jp-putih text-jp-merah-tanah hover:bg-jp-merah-muda',
  polos: 'text-jp-hijau-tua hover:bg-jp-hijau-muda',
};

const UKURAN = {
  kecil: 'min-h-[40px] px-4 text-sm gap-1.5',
  sedang: 'min-h-[44px] px-5 text-[15px] gap-2',
};

export function kelasTombol({ varian = 'utama', ukuran = 'sedang', penuh = false, className = '' } = {}) {
  return [
    'inline-flex items-center justify-center rounded-full font-medium transition',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber',
    'active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100',
    VARIAN[varian] ?? VARIAN.utama,
    UKURAN[ukuran] ?? UKURAN.sedang,
    penuh ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}
