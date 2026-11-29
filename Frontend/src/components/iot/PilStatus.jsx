import { KOTAK, TEKS, TITIK } from '../../utils/nadaKelas';

// Pil status alat/bagian: titik warna + label, tidak pernah warna saja.
export default function PilStatus({ nada = 'abu', label, kecil = false }) {
  return (
    <span
      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border font-bold ${KOTAK[nada]} ${TEKS[nada]} ${
        kecil ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <span className={`w-2 h-2 rounded-full ${TITIK[nada]}`} aria-hidden="true" />
      {label}
    </span>
  );
}
