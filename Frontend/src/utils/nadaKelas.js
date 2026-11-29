// Kelas Tailwind per "nada" status (hijau | kuning | merah | abu), dipakai
// halaman Monitoring IoT, panel kembaran alat, dan Ringkasan supaya warna
// status sama di semua layar. Status selalu tampil bersama label/ikon, tidak
// pernah warna saja.
export const KOTAK = {
  merah: 'bg-jp-merah-muda border-jp-merah-tanah',
  kuning: 'bg-jp-amber-muda border-jp-amber',
  hijau: 'bg-jp-hijau-muda border-jp-hijau-tua',
  abu: 'bg-jp-krem border-jp-hijau-garis',
};

export const TEKS = {
  merah: 'text-jp-merah-tanah',
  kuning: 'text-jp-hijau-tua',
  hijau: 'text-jp-hijau-tua',
  abu: 'text-jp-hijau-sekunder',
};

export const TITIK = {
  merah: 'bg-jp-merah-tanah',
  kuning: 'bg-jp-amber',
  hijau: 'bg-jp-hijau-tua',
  abu: 'bg-jp-hijau-nonaktif',
};
