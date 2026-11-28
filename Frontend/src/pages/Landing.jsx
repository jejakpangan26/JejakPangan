import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { default as logo } from '../assets/logo.png';
import DefsIlustrasi from '../components/landing/ilustrasi/Defs';
import { GerakLanding } from '../components/landing/ilustrasi/useGerak';
import HeroLanding from '../components/landing/HeroLanding';
import MataRantai from '../components/landing/MataRantai';
import FooterLanding from '../components/landing/FooterLanding';
import PanoramaPerjalanan from '../components/landing/PanoramaPerjalanan';
import BabPerjalanan from '../components/landing/BabPerjalanan';
import { default as partner1 } from '../assets/partner-1.png';
import { default as partner2 } from '../assets/partner-2.png';
import { default as partner3 } from '../assets/partner-3.png';
import { default as partner4 } from '../assets/partner-4.png';

export default function Landing() {
  const [dijeda, setDijeda] = useState(false);
  const gerak = useMemo(() => ({ dijeda, setDijeda }), [dijeda]);

  return (
    <GerakLanding.Provider value={gerak}>
    <div className="bg-jp-krem text-jp-primary min-h-screen font-body">
      <DefsIlustrasi />
      <style>
        {`
          @keyframes translateX {
            0% { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
          .jp-marquee:hover, .jp-marquee:focus-within {
            animation-play-state: paused;
          }
          @media (prefers-reduced-motion: reduce) {
            .jp-marquee { animation-play-state: paused; }
          }
        `}
      </style>

      {/* NAVBAR (Figma 02 · Landing Page) */}
      <nav className="jp-nav sticky top-0 z-50 border-b border-jp-hijau-garis/70 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-[72px] w-full max-w-[1200px] items-center justify-between px-6 sm:h-[88px] sm:px-10 lg:px-0">
          <Link to="/" className="flex min-h-[44px] items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-jp-amber">
            <img src={logo} className="size-7 sm:size-8" alt="" />
            <span className="font-heading text-xl font-bold tracking-tight text-jp-hijau-tua sm:text-2xl">JejakPangan</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-8">
            {/* "Dampak" di Figma tidak dipasang: bagiannya tidak ada di halaman ini. */}
            <a href="#tentang" className="hidden text-[15px] font-medium text-gray-900 transition-colors hover:text-jp-hijau-sekunder md:block">Tentang</a>
            <a href="#perjalanan" className="hidden text-[15px] font-medium text-gray-900 transition-colors hover:text-jp-hijau-sekunder md:block">Cara Kerja</a>
            <a href="#mitra" className="hidden text-[15px] font-medium text-gray-900 transition-colors hover:text-jp-hijau-sekunder md:block">Mitra</a>
            <Link to="/login" className="inline-flex h-11 items-center rounded-full bg-jp-amber px-6 text-[15px] font-semibold text-jp-hijau-tua transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-hijau-tua sm:h-12">
              Masuk
            </Link>
          </div>
        </div>
      </nav>

      <HeroLanding />

      <PanoramaPerjalanan />
      <BabPerjalanan />

      <MataRantai />

      {/* SECTION DIDUKUNG OLEH */}
      <section id="mitra" className="scroll-mt-24 px-6 md:px-12 pb-20 bg-jp-krem overflow-hidden">
        <div className="max-w-6xl mx-auto text-center mb-8 sm:mb-12">
          <h2 className="text-jp-hijau-sekunder font-bold uppercase tracking-widest text-xs sm:text-sm">
            Didukung & Dipercaya Oleh
          </h2>
        </div>
        
        <div className="w-full flex overflow-hidden whitespace-nowrap relative">
          <div className="absolute top-0 left-0 w-32 h-full bg-gradient-to-r from-jp-krem to-transparent z-10"></div>
          <div className="absolute top-0 right-0 w-32 h-full bg-gradient-to-l from-jp-krem to-transparent z-10"></div>
          
          <div
            className="jp-marquee flex items-center gap-16 sm:gap-24 min-w-max"
            style={{ animation: 'translateX 25s linear infinite', animationPlayState: dijeda ? 'paused' : undefined }} // ryux-ignore RX-A11Y-08: berhenti lewat tombol "Jeda animasi" di bagian perjalanan, hover, fokus keyboard, dan prefers-reduced-motion (.jp-marquee).
            tabIndex={0}
            role="group"
            aria-label="Logo mitra, jeda dengan hover atau fokus"
          >
            {[1, 2, 3].map((group) => (
              <div key={group} className="flex items-center gap-16 sm:gap-24">
                <img src={partner1} alt="Partner 1" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-[filter,opacity] duration-300" />
                <img src={partner2} alt="Partner 2" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-[filter,opacity] duration-300" />
                <img src={partner3} alt="Partner 3" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-[filter,opacity] duration-300" />
                <img src={partner4} alt="Partner 4" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-[filter,opacity] duration-300" />
              </div>
            ))}
          </div>
        </div>
      </section>

      <FooterLanding />
    </div>
    </GerakLanding.Provider>
  );
}
