import { useEffect, useRef } from 'react';
import { useMotionValueEvent, useSpring } from 'motion/react';
import { useGerak } from './ilustrasi/useGerak';

// Padi di hero condong seperti tertiup angin ke arah mouse (permintaan Hans,
// 2026-11-29). Rumpun tetap di tempat: PadiHero memutar tiap daun dan
// tangkai dari pangkalnya sebesar var(--angin) x kelenturan helai itu.
//
// Sudut = condong ke posisi mouse + hembusan dari kecepatan mouse yang
// meluruh pelan. Pegas membuat padi berayun lalu tenang, bukan patah-patah.

const CONDONG_MAKS = 5; // derajat, saat mouse di tepi area
const HEMBUSAN_MAKS = 9; // derajat tambahan saat mouse digerakkan cepat
const PELURUHAN = 0.93; // per frame; hembusan reda dalam ~1 detik

export function sudutAngin(posisiNormal, hembusan) {
  const p = Math.max(-1, Math.min(1, posisiNormal));
  const h = Math.max(-HEMBUSAN_MAKS, Math.min(HEMBUSAN_MAKS, hembusan));
  return p * CONDONG_MAKS + h;
}

export function useAnginPadi() {
  const refSvg = useRef(null);
  // Hanya untuk mouse/touchpad; mati saat prefers-reduced-motion atau tombol
  // "Jeda animasi" (WCAG 2.2.2), sama seperti ilustrasi lain di landing.
  const aktif = useGerak(true);
  const pegas = useSpring(0, { stiffness: 55, damping: 6, mass: 1.1 });

  const posisi = useRef(0);
  const hembusan = useRef(0);
  const frame = useRef(0);

  useMotionValueEvent(pegas, 'change', (v) => {
    refSvg.current?.style.setProperty('--angin', v.toFixed(3));
  });

  // Loop per frame selama masih ada hembusan; berhenti sendiri saat reda.
  const mulaiLoop = useRef(() => {});
  useEffect(() => {
    const langkah = () => {
      hembusan.current *= PELURUHAN;
      pegas.set(sudutAngin(posisi.current, hembusan.current));
      if (Math.abs(hembusan.current) > 0.05) {
        frame.current = requestAnimationFrame(langkah);
      } else {
        hembusan.current = 0;
        frame.current = 0;
      }
    };
    mulaiLoop.current = () => {
      if (!frame.current) frame.current = requestAnimationFrame(langkah);
    };
    return () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [pegas]);

  useEffect(() => {
    if (!aktif) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      hembusan.current = 0;
      posisi.current = 0;
      pegas.set(0);
    }
  }, [aktif, pegas]);

  const onPointerMove = (e) => {
    if (!aktif || e.pointerType !== 'mouse' || !refSvg.current) return;
    const r = refSvg.current.getBoundingClientRect();
    posisi.current = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    hembusan.current = Math.max(-HEMBUSAN_MAKS, Math.min(HEMBUSAN_MAKS, hembusan.current + e.movementX * 0.18));
    mulaiLoop.current();
  };

  const onPointerLeave = () => {
    posisi.current = 0;
    hembusan.current = 0;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    pegas.set(0);
  };

  return { refSvg, onPointerMove, onPointerLeave };
}
