import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, Droplet, Link2, ShieldCheck } from 'lucide-react';
import PadiHero from './ilustrasi/PadiHero';
import TombolSegeraHadir from './TombolSegeraHadir';
import { gulirKe } from '../../utils/gulirHalus';
import { useAnginPadi } from './useAnginPadi';

// Hero dari Figma "02 · Landing Page".
//
// Dua kartu di samping padi adalah CONTOH tampilan data batch, bukan batch
// nyata; ditandai "Contoh" agar tidak terbaca sebagai data sungguhan.
const SOROTAN = [
  { judul: 'SHA-256', sub: 'Hash data batch' },
  { judul: 'Polygon PoS', sub: 'Tercatat permanen' },
  { judul: '< 3 detik', sub: 'Waktu verifikasi' },
];

export default function HeroLanding() {
  const angin = useAnginPadi();
  const bagian = useRef(null);
  const kurangiGerak = useReducedMotion();
  // Parallax kedalaman saat hero digulir keluar: cahaya paling jauh (paling
  // lambat), lalu padi, lalu dua kartu contoh yang terasa paling dekat.
  const { scrollYProgress } = useScroll({ target: bagian, offset: ['start start', 'end start'] });
  const yCahaya = useTransform(scrollYProgress, [0, 1], [0, 140]);
  const yPadi = useTransform(scrollYProgress, [0, 1], [0, 60]);
  const yKartuAir = useTransform(scrollYProgress, [0, 1], [0, -50]);
  const yKartuBatch = useTransform(scrollYProgress, [0, 1], [0, -110]);
  const gerak = (y) => (kurangiGerak ? undefined : { y });
  return (
    <section ref={bagian} className="jp-hero relative overflow-hidden">
      <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-6 pt-14 pb-16 sm:px-10 lg:grid-cols-[minmax(0,600px)_1fr] lg:gap-6 lg:px-0 lg:pt-[88px] lg:pb-14">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-jp-hijau-muda px-4 py-2 text-[13px] font-medium text-jp-hijau-tua">
            <ShieldCheck aria-hidden="true" className="size-4" strokeWidth={2} />
            Blockchain + IoT · Pilot Gresik, Sidoarjo &amp; Madura
          </p>

          <h1 className="mt-7 font-heading text-[40px] font-bold leading-[1.05] tracking-[-0.035em] text-gray-900 sm:text-[56px] lg:text-[64px]">
            Infrastruktur Kepercayaan Digital <span className="text-jp-hijau-tua">Rantai Pasok Beras</span>
          </h1>

          <p className="mt-8 max-w-[600px] text-lg leading-[1.6] text-jp-secondary">
            Setiap kilogram beras dari Jawa Timur kini membawa riwayat perjalanannya — dari sawah, penggilingan,
            hingga distributor — yang terverifikasi secara kriptografis dan dapat dicek siapa pun dalam hitungan
            detik.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <TombolSegeraHadir>Scan QR Beras</TombolSegeraHadir>
            <a
              href="#perjalanan"
              onClick={(e) => {
                e.preventDefault();
                gulirKe('perjalanan');
              }}
              className="inline-flex h-12 items-center gap-2.5 rounded-full border border-jp-hijau-garis bg-white px-6 text-[15px] font-medium text-jp-hijau-tua transition-colors hover:border-jp-hijau-tua focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jp-amber"
            >
              Pelajari Cara Kerja
              <ArrowRight aria-hidden="true" className="size-[18px]" />
            </a>
          </div>

          <dl className="mt-12 flex flex-wrap gap-x-8 gap-y-4">
            {SOROTAN.map((s) => (
              <div key={s.judul} className="flex flex-col-reverse">
                <dt className="mt-1 text-[13px] text-jp-secondary">{s.sub}</dt>
                <dd className="font-heading text-lg font-bold text-jp-hijau-tua">{s.judul}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div
          className="relative mx-auto aspect-[560/460] w-full max-w-[560px]"
          onPointerMove={angin.onPointerMove}
          onPointerLeave={angin.onPointerLeave}
        >
          <motion.div aria-hidden="true" className="jp-hero-cahaya absolute inset-[-8%]" style={gerak(yCahaya)} />
          <motion.div className="absolute inset-0" style={gerak(yPadi)}>
            <PadiHero refSvg={angin.refSvg} className="absolute bottom-[2%] left-[15%] w-[76%]" />
          </motion.div>

          <motion.div
            className="absolute left-0 top-[24%] flex items-center gap-3 rounded-xl bg-jp-hijau-tua px-4 py-3 text-jp-krem shadow-[0_12px_30px_-12px_rgb(36_62_31/0.6)]"
            style={gerak(yKartuAir)}
          >
            <Droplet aria-hidden="true" className="size-4 text-jp-amber" strokeWidth={2.2} />
            <div className="text-[13px] leading-tight">
              <p className="font-medium">Kadar air 13,2%</p>
              <p className="mt-1 text-jp-krem/80">Lolos SNI 6128:2020</p>
            </div>
          </motion.div>

          <motion.div
            className="absolute bottom-[14%] right-[4%] w-[205px] rounded-2xl bg-white p-4 shadow-[0_20px_40px_-16px_rgb(36_62_31/0.35)]"
            style={gerak(yKartuBatch)}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-jp-hijau-muda px-2.5 py-1 text-xs font-medium text-jp-hijau-tua">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-jp-hijau-sekunder" />
                Terverifikasi
              </span>
              <span className="text-xs text-jp-secondary">Contoh</span>
            </div>
            <p className="mt-3 text-[15px] font-semibold text-gray-900">Pandan Wangi · 250 kg</p>
            <p className="mt-2 text-[13px] text-jp-secondary">Batch #JP-0142 · Gresik</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-jp-ungu">
              <Link2 aria-hidden="true" className="size-3.5" />
              0x8f3a…c21e
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
