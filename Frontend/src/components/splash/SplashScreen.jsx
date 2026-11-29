import { useEffect, useState } from 'react';
import logo from '../../assets/logo.png';
import { DURASI_KELUAR_MS, DURASI_SPLASH_MS } from './splashSesi';

// Splash 01 / 01b (Figma "JejakPangan — UI Design"). Ditumpuk di atas app
// (fixed), sehingga rute di bawahnya tetap dimuat selama splash tampil.
// z-[100]: di atas navbar landing (sticky z-50), supaya layar muat menutupi
// seluruh layar; navbar baru terlihat setelah splash selesai.
//
// Teks status di desain ("Menyambungkan ke jaringan Polygon...") diganti
// "Memuat JejakPangan..." karena app tidak menyambung ke Polygon saat dibuka.
// Versi "v1.2" di desain mobile tidak dipakai: belum ada nomor versi rilis.
export default function SplashScreen({ onSelesai }) {
  const [keluar, setKeluar] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setKeluar(true), DURASI_SPLASH_MS);
    const t2 = setTimeout(onSelesai, DURASI_SPLASH_MS + DURASI_KELUAR_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onSelesai]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`jp-splash fixed inset-0 z-[100] overflow-hidden bg-jp-hijau-tua font-body text-jp-krem transition-opacity duration-300 motion-reduce:transition-none ${
        keluar ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Cahaya amber di tengah dan lingkaran garis: dekorasi. */}
      <div aria-hidden="true" className="jp-splash-cahaya absolute inset-0" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <span className="absolute rounded-full border border-jp-amber/30 size-[500px] -left-[180px] -top-[170px] sm:size-[900px] sm:-left-[300px] sm:-top-[260px]" />
        <span className="absolute hidden rounded-full border border-jp-amber/30 sm:block size-[360px] -right-[100px] -top-[120px]" />
        <span className="absolute rounded-full border border-jp-amber/30 size-[460px] -right-[230px] -bottom-[200px] sm:size-[620px] sm:-right-[200px] sm:-bottom-[240px]" />
      </div>

      <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
        <img src={logo} alt="" className="h-[110px] w-auto sm:h-[140px]" />
        <p className="mt-6 font-heading text-3xl font-bold tracking-tight sm:mt-8 sm:text-5xl">JejakPangan</p>
        <p className="mt-5 max-w-[16rem] text-base leading-relaxed text-jp-krem/85 sm:mt-8 sm:max-w-none sm:text-lg">
          Jejak setiap butir beras, terverifikasi blockchain.
        </p>

        <div className="absolute inset-x-0 bottom-28 flex flex-col items-center sm:static sm:mt-24">
          <div className="h-1 w-[140px] overflow-hidden rounded-full bg-jp-krem/20 sm:w-60">
            <div
              className="jp-splash-bar h-full rounded-full bg-jp-amber"
              style={{ animationDuration: `${DURASI_SPLASH_MS}ms` }}
            />
          </div>
          <p className="mt-4 hidden text-sm text-jp-krem/75 sm:block">Memuat JejakPangan...</p>
          <span className="sr-only sm:hidden">Memuat JejakPangan...</span>
        </div>
      </div>

      <p className="absolute inset-x-0 bottom-14 px-6 text-center text-[13px] text-jp-krem/65 sm:bottom-8">
        <span className="sm:hidden">ITS Chapter · Indonesia Blockchain Center</span>
        <span className="hidden sm:inline">
          ITS Chapter · Indonesia Blockchain Center — Program Abdi Masyarakat
        </span>
      </p>
    </div>
  );
}
