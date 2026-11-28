import { useContext, useEffect, useRef, useState } from 'react';
import { motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import Langit from './ilustrasi/Langit';
import Sawah from './ilustrasi/Sawah';
import RumpunPadi from './ilustrasi/RumpunPadi';
import Petani from './ilustrasi/Petani';
import Penggilingan from './ilustrasi/Penggilingan';
import BlokRantai from './ilustrasi/BlokRantai';
import KarungQr from './ilustrasi/KarungQr';
import { GerakLanding } from './ilustrasi/useGerak';
import { WARNA as W } from './ilustrasi/warna';

const PADI_DEPAN = [
  { x: 52, y: 392, s: 1.15, f: 0 },
  { x: 92, y: 380, s: 1, f: 0.7 },
  { x: 205, y: 388, s: 1.1, f: 1.3 },
  { x: 300, y: 384, s: 1.05, f: 0.4 },
  { x: 345, y: 396, s: 1.2, f: 1.9 },
];

const lapis = {
  awal: { opacity: 0, y: 10 },
  tampil: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' } },
};

function usePointerHalus() {
  const [halus, setHalus] = useState(() => window.matchMedia('(pointer: fine)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: fine)');
    const ubah = () => setHalus(mq.matches);
    mq.addEventListener('change', ubah);
    return () => mq.removeEventListener('change', ubah);
  }, []);
  return halus;
}

function TombolJeda() {
  const { dijeda, setDijeda } = useContext(GerakLanding);
  return (
    <button
      type="button"
      aria-pressed={dijeda}
      onClick={() => setDijeda(!dijeda)}
      className="mt-3 min-h-[44px] px-3 text-sm font-medium text-jp-primary underline underline-offset-4 decoration-jp-action"
    >
      {dijeda ? 'Putar animasi' : 'Jeda animasi'}
    </button>
  );
}

export default function HeroDiorama() {
  const wadah = useRef(null);
  const terlihat = useInView(wadah, { amount: 0.2 });
  const kurangiGerak = useReducedMotion();
  const pointerHalus = usePointerHalus();
  const parallaxAktif = pointerHalus && !kurangiGerak;

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const pegas = { stiffness: 60, damping: 18 };
  const depanX = useSpring(useTransform(px, (v) => v * 8), pegas);
  const depanY = useSpring(useTransform(py, (v) => v * 5), pegas);
  const belakangX = useSpring(useTransform(px, (v) => v * -3), pegas);
  const belakangY = useSpring(useTransform(py, (v) => v * -2), pegas);

  const geser = (e) => {
    if (!parallaxAktif) return;
    const r = wadah.current.getBoundingClientRect();
    px.set(((e.clientX - r.left) / r.width) * 2 - 1);
    py.set(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const kembali = () => {
    px.set(0);
    py.set(0);
  };

  return (
    <div className="flex flex-col items-center w-full max-w-sm md:max-w-md lg:max-w-xl">
      <motion.div
        ref={wadah}
        onPointerMove={geser}
        onPointerLeave={kembali}
        className="relative w-full aspect-square"
        initial={kurangiGerak ? false : { opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      >
        <svg viewBox="0 0 400 420" className="w-full h-full" aria-hidden="true">
          <defs>
            <clipPath id="jp-klip-diorama">
              <circle cx="200" cy="200" r="190" />
            </clipPath>
          </defs>
          <ellipse cx="200" cy="404" rx="150" ry="12" fill="url(#jp-gradasi-bayangan)" />
          <motion.g
            clipPath="url(#jp-klip-diorama)"
            initial={kurangiGerak ? false : 'awal'}
            animate="tampil"
            variants={{ tampil: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } } }}
          >
            <motion.g variants={lapis}>
              <motion.g style={{ x: belakangX, y: belakangY }}>
                <Langit x={-10} y={-10} lebar={420} tinggi={250} bergerak={terlihat} matahari={[0.27, 0.32]} />
                <BlokRantai x={305} y={112} skala={0.72} bergerak={terlihat} menyala={2} />
              </motion.g>
            </motion.g>
            <motion.g variants={lapis}>
              <Sawah x={-10} y={176} lebar={420} tinggi={244} matang />
              <Penggilingan x={222} y={262} skala={0.6} bergerak={terlihat} />
            </motion.g>
            <motion.g variants={lapis}>
              <motion.g style={{ x: depanX, y: depanY }}>
                {PADI_DEPAN.slice(0, 2).map((p) => (
                  <RumpunPadi key={p.x} x={p.x} y={p.y} skala={p.s} matang fase={p.f} bergerak={terlihat} />
                ))}
                <Petani x={150} y={372} skala={1.05} pose="panen" bergerak={terlihat} />
                <KarungQr x={262} y={378} skala={0.95} berlabel={false} />
                {PADI_DEPAN.slice(2).map((p) => (
                  <RumpunPadi key={p.x} x={p.x} y={p.y} skala={p.s} matang fase={p.f} bergerak={terlihat} />
                ))}
              </motion.g>
            </motion.g>
          </motion.g>
          <circle cx="200" cy="200" r="190" fill="none" stroke={W.krem} strokeWidth="6" />
          <circle cx="200" cy="200" r="193" fill="none" stroke={W.hijauGaris} strokeWidth="1.5" />
        </svg>
      </motion.div>
      {!kurangiGerak && <TombolJeda />}
    </div>
  );
}
