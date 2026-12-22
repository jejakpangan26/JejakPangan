import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import logo from '../../assets/logo.png';

// Kerangka halaman masuk dan daftar (Figma "JejakPangan — UI Design", frame
// 03 · Login): panel merek hijau di kiri, formulir di kanan. Di layar sempit
// panel hanya menampilkan logo; headline dan poin tampil mulai lg.

const KEUNGGULAN = [
  'Data batch di-hash SHA-256 & dicatat di Polygon',
  'Sensor IoT memantau kadar air & berat secara real-time',
  'QR Code siap cetak untuk setiap kemasan',
];

export default function KerangkaMasuk({ headline, children }) {
  return (
    <div className="min-h-screen bg-jp-krem font-body text-jp-hijau-tua lg:grid lg:grid-cols-[43fr_57fr]">
      <aside className="relative overflow-hidden bg-jp-hijau-tua text-jp-krem px-6 py-5 sm:px-10 lg:flex lg:flex-col lg:px-16 lg:py-14">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute hidden lg:block rounded-full border border-jp-amber/30 size-[700px] left-[180px] top-[380px]"
        />
        <Link to="/" className="relative inline-flex items-center gap-3 min-h-[44px] w-fit rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-jp-amber">
          <img src={logo} alt="" className="size-9 lg:size-[42px]" />
          <span className="font-heading text-xl lg:text-2xl font-bold tracking-tight">JejakPangan</span>
        </Link>

        <div className="relative hidden lg:flex lg:flex-1 lg:flex-col lg:justify-center">
          <h2 className="font-heading font-bold text-[44px] leading-[1.15] tracking-[-0.03em] max-w-[480px]">
            {headline}
          </h2>
          <ul className="mt-8 flex flex-col gap-4">
            {KEUNGGULAN.map((teks) => (
              <li key={teks} className="flex items-center gap-3 text-base text-jp-krem/90">
                <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-jp-amber" strokeWidth={2} />
                {teks}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative hidden lg:block text-[13px] text-jp-krem/65">
          © 2026 JejakPangan · ITS Chapter — Indonesia Blockchain Center
        </p>
      </aside>

      <main className="flex items-start justify-center px-6 py-10 sm:px-10 sm:py-16 lg:items-center lg:py-14">
        <div className="w-full max-w-[420px]">{children}</div>
      </main>
    </div>
  );
}
