// Gaya kolom isian di halaman masuk dan daftar: ikon di kiri, tinggi 48 px.
export const kelasInput = (adaGalat) =>
  `w-full h-12 pl-11 pr-4 rounded-xl border bg-white text-base text-jp-hijau-tua placeholder:text-jp-hijau-sekunder/70 transition-colors focus:outline-none focus:ring-2 ${
    adaGalat
      ? 'border-jp-merah-tanah focus:ring-jp-merah-tanah/30'
      : 'border-jp-hijau-garis focus:border-jp-hijau-tua focus:ring-jp-amber/50'
  }`;
