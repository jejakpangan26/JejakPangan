import { Link } from 'react-router-dom';
import { Search, ShieldCheck, Smartphone, TrendingUp, Thermometer } from 'lucide-react';
import { default as logo } from '../assets/logo.png';
import { default as hero } from '../assets/hero.png';
import { default as partner1 } from '../assets/partner-1.png';
import { default as partner2 } from '../assets/partner-2.png';
import { default as partner3 } from '../assets/partner-3.png';
import { default as partner4 } from '../assets/partner-4.png';

export default function Landing() {
  return (
    <div className="bg-white text-jp-primary min-h-screen font-sans">
      <style>
        {`
          @keyframes translateX {
            0% { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
        `}
      </style>

      {/* NAVBAR */}
      <nav className="bg-white/80 backdrop-blur-md border-b border-gray-100 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto w-full flex justify-between items-center py-4 px-4 sm:px-6 md:px-12">
          <div className="flex items-center gap-2 sm:gap-3">
            <img src={logo} className="h-10 sm:h-12 object-contain" alt="Logo JejakPangan" />
            <span className="font-['Stack_Sans_Headline'] font-bold text-xl sm:text-2xl tracking-tight text-jp-primary">Jejak Pangan</span>
          </div>
          <div className="flex items-center gap-4 sm:gap-6">
            <a href="#tentang" className="hover:text-jp-action transition-colors hidden md:block text-sm sm:text-base font-medium">Tentang</a>
            <a href="#cara-kerja" className="hover:text-jp-action transition-colors hidden md:block text-sm sm:text-base font-medium">Cara Kerja</a>
            <Link to="/login" className="bg-jp-action text-white px-4 py-2 sm:px-6 sm:py-2.5 rounded-full text-sm sm:text-base font-medium hover:bg-opacity-90 transition-all">
              Masuk
            </Link>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="relative flex justify-center min-h-[calc(100vh-80px)] bg-gradient-to-br from-jp-bg to-white overflow-hidden">
        {/* Dekorasi Background */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-jp-action/10 rounded-full blur-[80px] -translate-y-1/2 translate-x-1/3 pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-jp-primary/5 rounded-full blur-[60px] translate-y-1/3 -translate-x-1/4 pointer-events-none"></div>
        
        <div className="max-w-7xl mx-auto w-full flex flex-col md:flex-row items-center px-6 md:px-12 py-12 gap-10 md:gap-12 z-10">
          <div className="w-full md:w-1/2 flex flex-col items-center md:items-start text-center md:text-left">
            <h1 className="font-['Stack_Sans_Headline'] font-bold text-4xl sm:text-5xl md:text-6xl leading-[1.15] mb-6 text-gray-900">
              Infrastruktur Kepercayaan Digital <span className="text-jp-primary">Rantai Pasok Beras</span>
            </h1>
            <p className="text-gray-600 text-base sm:text-lg mb-10 max-w-xl leading-relaxed">
              Setiap kilogram beras dari Jawa Timur kini membawa riwayat perjalanannya yang terverifikasi secara kriptografis. Dapat diakses siapapun dalam hitungan detik.
            </p>
            <div>
              <a href="#tentang" className="bg-jp-primary text-white px-6 py-3 sm:px-8 sm:py-4 rounded-full font-medium hover:bg-opacity-90 transition-all shadow-lg hover:shadow-xl">
                Pelajari Lebih Lanjut
              </a>
            </div>
          </div>
          <div className="w-full md:w-1/2 flex justify-center">
            <div className="relative">
              <img src={hero} alt="Ilustrasi jejak pangan digital" className="w-full max-w-md lg:max-w-xl object-contain drop-shadow-xl" />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION MASALAH */}
      <section id="tentang" className="px-6 md:px-12 py-20 sm:py-28 bg-white relative">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="font-['Stack_Sans_Headline'] font-bold text-3xl sm:text-4xl mb-12 sm:mb-16 text-gray-900">
            Kenapa JejakPangan Diperlukan?
          </h2>
          
          <div className="flex flex-col md:flex-row gap-6 sm:gap-8 mb-10 sm:mb-12 text-left">
            <div className="flex-1 bg-jp-bg p-8 sm:p-10 rounded-2xl border border-gray-100 shadow-sm transition-all hover:shadow-md">
              <h3 className="font-['Stack_Sans_Headline'] text-4xl sm:text-5xl font-bold text-jp-action mb-4">20 Juta+</h3>
              <p className="text-gray-600 text-base sm:text-lg leading-relaxed">
                Kasus keracunan pangan terjadi setiap tahun di Indonesia berdasarkan data BPOM.
              </p>
            </div>
            <div className="flex-1 bg-jp-bg p-8 sm:p-10 rounded-2xl border border-gray-100 shadow-sm transition-all hover:shadow-md">
              <h3 className="font-['Stack_Sans_Headline'] text-4xl sm:text-5xl font-bold text-jp-primary mb-4">74,9%</h3>
              <p className="text-gray-600 text-base sm:text-lg leading-relaxed">
                Disebabkan oleh bakteri patogen akibat rantai pasok yang panjang dan tidak terintegrasi.
              </p>
            </div>
          </div>
          
          <p className="text-gray-500 text-sm sm:text-base max-w-2xl mx-auto leading-relaxed">
            Berangkat dari urgensi tersebut, JejakPangan memulai langkah awalnya melalui wilayah pilot produksi beras di Gresik, Sidoarjo, dan Madura.
          </p>
        </div>
      </section>

      {/* SECTION VALUE PROPOSITION */}
      <section className="px-6 md:px-12 py-20 sm:py-28 bg-jp-primary text-white relative overflow-hidden">
        <div className="max-w-6xl mx-auto text-center relative z-10">
          <h2 className="font-['Stack_Sans_Headline'] font-bold text-3xl sm:text-4xl mb-12 sm:mb-16 text-white">
            Apa yang JejakPangan Selesaikan
          </h2>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-6 text-left">
            {[
              { title: "Trace-back", desc: "Pelacakan cepat saat insiden keamanan pangan", icon: <Search className="w-8 h-8 text-white/80" /> },
              { title: "Anti-Fraud", desc: "Cegah pemalsuan lewat data immutable", icon: <ShieldCheck className="w-8 h-8 text-white/80" /> },
              { title: "Kepercayaan", desc: "Konsumen cukup scan QR di kemasan", icon: <Smartphone className="w-8 h-8 text-white/80" /> },
              { title: "Nilai Tawar", desc: "Sertifikasi digital bagi petani lokal", icon: <TrendingUp className="w-8 h-8 text-white/80" /> },
              { title: "Real-time IoT", desc: "Pantau kualitas dan suhu gudang", icon: <Thermometer className="w-8 h-8 text-white/80" /> }
            ].map((prop, idx) => (
              <div key={idx} className="bg-white/10 p-6 rounded-xl border border-white/10 flex flex-col items-start gap-4 transition-all hover:bg-white/15">
                <div>{prop.icon}</div>
                <div>
                  <h4 className="font-bold text-white mb-2">{prop.title}</h4>
                  <p className="text-gray-300 text-sm leading-relaxed">{prop.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION CARA KERJA */}
      <section id="cara-kerja" className="px-6 md:px-12 py-20 sm:py-28 bg-jp-bg relative">
        <div className="max-w-6xl mx-auto text-center">
          <h2 className="font-['Stack_Sans_Headline'] font-bold text-3xl sm:text-4xl mb-16 sm:mb-24 text-gray-900">
            Cara Kerja Sistem
          </h2>
          
          <div className="flex flex-col md:flex-row items-center justify-between gap-12 md:gap-6 relative">
            <div className="hidden md:block absolute top-10 left-16 right-16 h-1 bg-gray-200 -z-10"></div>
            <div className="block md:hidden absolute top-0 bottom-0 left-1/2 w-1 bg-gray-200 -translate-x-1/2 -z-10"></div>
            
            {[
              "Petani Input Data",
              "Ter-hash ke Blockchain",
              "QR Code Dicetak",
              "Konsumen Scan Instan"
            ].map((step, idx) => (
              <div key={idx} className="flex flex-col items-center bg-jp-bg z-10 w-full sm:w-48 text-center gap-4 py-2">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-jp-action text-white flex items-center justify-center font-['Stack_Sans_Headline'] font-bold text-2xl shadow-md ring-8 ring-jp-bg">
                  {idx + 1}
                </div>
                <h3 className="font-bold text-gray-800 text-base sm:text-lg px-4 md:px-0 bg-jp-bg mt-2">{step}</h3>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION DIDUKUNG OLEH */}
      <section className="px-6 md:px-12 py-16 bg-white overflow-hidden border-t border-gray-100">
        <div className="max-w-6xl mx-auto text-center mb-8 sm:mb-12">
          <h2 className="text-gray-400 font-bold uppercase tracking-widest text-xs sm:text-sm">
            Didukung & Dipercaya Oleh
          </h2>
        </div>
        
        <div className="w-full flex overflow-hidden whitespace-nowrap relative">
          <div className="absolute top-0 left-0 w-32 h-full bg-gradient-to-r from-white to-transparent z-10"></div>
          <div className="absolute top-0 right-0 w-32 h-full bg-gradient-to-l from-white to-transparent z-10"></div>
          
          <div 
            className="flex items-center gap-16 sm:gap-24 min-w-max" 
            style={{ animation: 'translateX 25s linear infinite' }}
          >
            {[1, 2, 3].map((group) => (
              <div key={group} className="flex items-center gap-16 sm:gap-24">
                <img src={partner1} alt="Partner 1" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all duration-300" />
                <img src={partner2} alt="Partner 2" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all duration-300" />
                <img src={partner3} alt="Partner 3" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all duration-300" />
                <img src={partner4} alt="Partner 4" className="h-10 sm:h-14 object-contain grayscale opacity-40 hover:grayscale-0 hover:opacity-100 transition-all duration-300" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-gray-900 text-white py-12 px-6 md:px-12">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex flex-col items-center md:items-start gap-5">
            <div className="bg-white px-4 py-2.5 rounded-lg flex items-center gap-3">
              <img src={logo} alt="Logo JejakPangan" className="h-6 sm:h-7" />
              <span className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-primary">Jejak Pangan</span>
            </div>
            <p className="text-sm text-gray-400 text-center md:text-left max-w-sm sm:max-w-md leading-relaxed">
              Program PKM Pemberdayaan Kemitraan Masyarakat <br/> Institut Teknologi Sepuluh Nopember (ITS)
            </p>
          </div>
          <div className="text-sm text-gray-500 text-center md:text-right">
            &copy; {new Date().getFullYear()} JejakPangan.<br/>Seluruh hak cipta dilindungi.
          </div>
        </div>
      </footer>
    </div>
  );
}
