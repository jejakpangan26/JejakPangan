import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { modeBab } from './gerak';

const LEBAR = '(min-width: 768px)';
const SENTUH = '(pointer: coarse)';

function baca() {
  return {
    lebar: window.matchMedia(LEBAR).matches ? 768 : 0,
    pointerKasar: window.matchMedia(SENTUH).matches,
  };
}

// Ikut berganti saat jendela di-resize melewati 768 px atau jenis pointer berubah.
export function useModeBab() {
  const kurangiGerak = useReducedMotion();
  const [media, setMedia] = useState(baca);

  useEffect(() => {
    const daftar = [window.matchMedia(LEBAR), window.matchMedia(SENTUH)];
    const ubah = () => setMedia(baca());
    daftar.forEach((mq) => mq.addEventListener('change', ubah));
    return () => daftar.forEach((mq) => mq.removeEventListener('change', ubah));
  }, []);

  return modeBab({ ...media, kurangiGerak: Boolean(kurangiGerak) });
}
