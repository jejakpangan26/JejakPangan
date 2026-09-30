import { Link } from 'react-router-dom';

// L17 (404): catch-all untuk path yang tidak terdaftar di App.jsx.
export default function NotFound() {
  return (
    <div className="min-h-screen bg-jp-krem flex flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="font-['Stack_Sans_Headline'] font-bold text-2xl text-jp-hijau-tua">
        Halaman tidak ditemukan
      </p>
      <p className="text-jp-hijau-sekunder max-w-sm">
        Alamat yang dibuka tidak ada di JejakPangan.
      </p>
      <Link
        to="/"
        className="min-h-[44px] flex items-center px-6 rounded-lg border border-jp-hijau-tua text-jp-hijau-tua font-medium hover:bg-jp-hijau-muda transition-colors"
      >
        Kembali ke beranda
      </Link>
    </div>
  );
}
