import { Link } from 'react-router-dom';
import logo from '../../assets/logo.png';

// Footer dari Figma "02 · Landing Page".
// - "Dashboard Petani" di desain diganti "Dashboard Pabrik": petani tidak
//   punya akun di sistem ini; dashboard yang ada milik pabrik.
// - "Verifikasi QR" belum punya halaman, jadi teks biasa bertanda segera.
// - Teknologi dan kontak ditampilkan sebagai teks. Domain resmi:
//   jejakpangan.com (aktif sejak 2026-11-28).
const kelasTautan =
  'text-[13px] text-jp-krem/80 transition-colors hover:text-jp-krem focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber rounded';

export default function FooterLanding() {
  return (
    <footer className="bg-jp-hijau-tua px-6 py-14 text-jp-krem sm:px-10">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-10 lg:flex-row lg:justify-between">
        <div className="max-w-[420px]">
          <div className="flex items-center gap-2.5">
            <img src={logo} alt="" className="size-8" />
            <span className="font-heading text-lg font-bold tracking-tight">JejakPangan</span>
          </div>
          <p className="mt-4 text-[13px] leading-[1.6] text-jp-krem/75">
            Sistem ketertelusuran pangan berbasis Blockchain &amp; IoT. Dikembangkan oleh ITS Chapter — Indonesia
            Blockchain Center bersama BRIDA Surabaya.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 sm:gap-16">
          <div>
            <h2 className="text-[13px] font-semibold text-jp-amber">Produk</h2>
            <ul className="mt-4 flex flex-col gap-3">
              <li className="text-[13px] text-jp-krem/80">
                Verifikasi QR <span className="text-jp-krem/65">(segera)</span>
              </li>
              <li><Link to="/login" className={kelasTautan}>Dashboard Pabrik</Link></li>
              <li><Link to="/daftar" className={kelasTautan}>Daftar Admin Pabrik</Link></li>
              <li><Link to="/login" className={kelasTautan}>Dashboard Distributor</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-jp-amber">Teknologi</h2>
            <ul className="mt-4 flex flex-col gap-3 text-[13px] text-jp-krem/80">
              <li>Polygon PoS</li>
              <li>IPFS (Pinata)</li>
              <li>Sensor IoT</li>
            </ul>
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-jp-amber">Kontak</h2>
            <ul className="mt-4 flex flex-col gap-3 text-[13px] text-jp-krem/80">
              <li>jejakpangan.com</li>
              <li>ITS Surabaya</li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
