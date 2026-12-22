import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { default as logo } from '../assets/logo.png';
import DefsIlustrasi from '../components/landing/ilustrasi/Defs';
import { GerakLanding } from '../components/landing/ilustrasi/useGerak';
import HeroLanding from '../components/landing/HeroLanding';
import MataRantai from '../components/landing/MataRantai';
import FooterLanding from '../components/landing/FooterLanding';
import { gulirKe } from '../utils/gulirHalus';
import useAuthStore from '../store/useAuthStore';
import { sesiBerlaku } from '../utils/sesi';
import { getLoginDestination, LABEL_KE_DASHBOARD } from '../utils/roles';
import PanoramaPerjalanan from '../components/landing/PanoramaPerjalanan';
import BabPerjalanan from '../components/landing/BabPerjalanan';
import LatarParallax from '../components/landing/LatarParallax';
import logoIts from '../assets/mitra/its.png';
import logoTelkom from '../assets/mitra/telkom-university.png';
import logoPemkot from '../assets/mitra/pemkot-surabaya.png';
import logoBrida from '../assets/mitra/brida-surabaya.png';

// Logo mitra/sponsor, versi monokrom PNG (dibuat dari logo asli, latar
// transparan). Urutan = urutan tampil di marquee.
const MITRA = [
  { src: logoIts, nama: 'Institut Teknologi Sepuluh Nopember (ITS)' },
  { src: logoTelkom, nama: 'Telkom University' },
  { src: logoPemkot, nama: 'Pemerintah Kota Surabaya' },
  { src: logoBrida, nama: 'BRIDA Kota Surabaya' },
];
// Satu "set" marquee = MITRA diulang beberapa kali, supaya satu set lebih
// lebar dari layar terlebar; dua set identik digeser -50% -> 0 tanpa celah.
const ULANG_PER_SET = 3;

export default function Landing() {
  const role = useAuthStore((st) => st.role);
  const token = useAuthStore((st) => st.token);
  const kedaluwarsa = useAuthStore((st) => st.kedaluwarsa);
  const adaSesi = Boolean(role && LABEL_KE_DASHBOARD[role] && sesiBerlaku(token, kedaluwarsa));
  const [dijeda, setDijeda] = useState(false);
  const gerak = useMemo(() => ({ dijeda, setDijeda }), [dijeda]);

  return (
    <GerakLanding.Provider value={gerak}>
    {/* isolate: latar parallax (-z-10) tampil di atas warna dasar ini, di belakang isi. */}
    <div className="relative isolate bg-jp-krem text-jp-primary min-h-screen font-body">
      <LatarParallax />
      <DefsIlustrasi />
      <style>
        {`
          @keyframes jp-geser-kanan {
            0% { transform: translateX(-50%); }
            100% { transform: translateX(0); }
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
            <a href="#tentang" onClick={(e) => { e.preventDefault(); gulirKe('tentang'); }} className="hidden text-[15px] font-medium text-gray-900 transition-colors hover:text-jp-hijau-sekunder md:block">Tentang</a>
            <a href="#perjalanan" onClick={(e) => { e.preventDefault(); gulirKe('perjalanan'); }} className="hidden text-[15px] font-medium text-gray-900 transition-colors hover:text-jp-hijau-sekunder md:block">Cara Kerja</a>
            <a href="#mitra" onClick={(e) => { e.preventDefault(); gulirKe('mitra'); }} className="hidden text-[15px] font-medium text-gray-900 transition-colors hover:text-jp-hijau-sekunder md:block">Mitra</a>
            {/* Sesi masih aktif (mis. menekan Back dari dashboard): langsung ke
                dashboard perannya. Sesi wallet yang terputus sudah diakhiri
                services/jagaWallet.js, jadi tombol kembali menjadi "Masuk". */}
            <Link
              to={adaSesi ? getLoginDestination(role) : '/login'}
              className="inline-flex h-11 items-center rounded-full bg-jp-amber px-6 text-[15px] font-semibold text-jp-hijau-tua transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-hijau-tua sm:h-12"
            >
              {adaSesi ? (
                <>
                  <span className="sm:hidden">Dashboard</span>
                  <span className="hidden sm:inline">{LABEL_KE_DASHBOARD[role]}</span>
                </>
              ) : (
                'Masuk'
              )}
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
          
          {/* Bergerak dari kiri ke kanan. Dua set identik: set kedua dan
              ulangan di dalam set hanya dekoratif (alt kosong), jadi pembaca
              layar menyebut tiap mitra satu kali. */}
          <div
            className="jp-marquee flex min-w-max items-center"
            style={{ animation: 'jp-geser-kanan 40s linear infinite', animationPlayState: dijeda ? 'paused' : undefined }} // ryux-ignore RX-A11Y-08: berhenti lewat tombol "Jeda animasi" di bagian perjalanan, hover, dan prefers-reduced-motion (.jp-marquee). Sengaja tidak bisa difokus (tabIndex): pengguna keyboard menjeda lewat tombol itu.
            role="group"
            aria-label="Logo mitra"
          >
            {[0, 1].map((set) => (
              <div key={set} className="flex shrink-0 items-center gap-16 pr-16 sm:gap-24 sm:pr-24">
                {Array.from({ length: ULANG_PER_SET }, (_, ulang) =>
                  MITRA.map((m) => (
                    <img
                      key={`${set}-${ulang}-${m.nama}`}
                      src={m.src}
                      alt={set === 0 && ulang === 0 ? m.nama : ''}
                      className="h-10 w-auto object-contain opacity-60 transition-opacity duration-300 hover:opacity-100 sm:h-14"
                      draggable="false"
                    />
                  ))
                )}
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
