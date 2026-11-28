import { createContext, useContext } from 'react';
import { useReducedMotion } from 'motion/react';

// Tombol jeda global di landing (WCAG 2.2.2): semua loop ilustrasi membaca ini.
export const GerakLanding = createContext({ dijeda: false, setDijeda: () => {} });

export function useGerak(bergerak) {
  const kurangiGerak = useReducedMotion();
  const { dijeda } = useContext(GerakLanding);
  return Boolean(bergerak) && !kurangiGerak && !dijeda;
}

// Semua transisi berulang lewat sini. Hanya dipakai saat useGerak() = true,
// jadi berhenti oleh tombol jeda, prefers-reduced-motion, dan saat di luar layar.
export function loop(detik, tunda = 0, ease = 'easeInOut') {
  return { duration: detik, repeat: Infinity, ease, delay: tunda };
}

export function putar(detik) {
  return loop(detik, 0, 'linear');
}

export const DIAM = { duration: 0.4, ease: 'easeOut' };
