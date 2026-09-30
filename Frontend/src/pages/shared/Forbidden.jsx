import { Link } from 'react-router-dom';

// L17 (403): dipakai ProtectedRoute saat user sudah login tapi role-nya
// tidak diizinkan untuk layar yang dituju. Tidak diarahkan ke /login --
// sesinya masih sah, cuma tidak berhak.
export default function Forbidden() {
  return (
    <div className="min-h-screen bg-jp-krem flex flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="font-['Stack_Sans_Headline'] font-bold text-2xl text-jp-hijau-tua">
        Akses ditolak
      </p>
      <p className="text-jp-hijau-sekunder max-w-sm">
        Akun ini tidak berhak membuka halaman ini.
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
