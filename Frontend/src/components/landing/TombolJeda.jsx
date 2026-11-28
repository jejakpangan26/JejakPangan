import { useContext } from 'react';
import { useReducedMotion } from 'motion/react';
import { GerakLanding } from './ilustrasi/useGerak';

// Jeda global semua loop ilustrasi landing (WCAG 2.2.2). Dulu di hero
// diorama; hero Figma statis, jadi dipindah ke bagian perjalanan.
export default function TombolJeda({ className = '' }) {
  const { dijeda, setDijeda } = useContext(GerakLanding);
  const kurangiGerak = useReducedMotion();
  if (kurangiGerak) return null;
  return (
    <button
      type="button"
      aria-pressed={dijeda}
      onClick={() => setDijeda(!dijeda)}
      className={`min-h-[44px] px-3 text-sm font-medium text-jp-primary underline underline-offset-4 decoration-jp-action ${className}`}
    >
      {dijeda ? 'Putar animasi' : 'Jeda animasi'}
    </button>
  );
}
