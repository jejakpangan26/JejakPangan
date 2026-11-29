import { WARNA as W } from './warna';

// Titik (x,y) = pojok kiri atas, tepat di garis cakrawala. Statis (bertekstur,
// tidak pernah dianimasikan). `matang` = petak sawah menguning siap panen.
// `lapis`: 'semua' (bawaan), 'jauh' (hanya bukit jauh), atau 'dekat' (tanpa
// bukit jauh). Panorama perjalanan memisahkan keduanya untuk efek parallax.
export default function Sawah({ x = 0, y = 0, lebar = 400, tinggi = 160, matang = false, lapis = 'semua' }) {
  const L = lebar;
  const T = tinggi;
  const petak = matang ? 'url(#jp-gradasi-sawah-kuning)' : 'url(#jp-gradasi-sawah)';
  const bukitJauh = (
    <path d={`M 0 ${T * 0.18} Q ${L * 0.22} ${-T * 0.08} ${L * 0.45} ${T * 0.12} T ${L} ${T * 0.05} L ${L} ${T} L 0 ${T} Z`} fill="url(#jp-gradasi-bukit-jauh)" />
  );
  if (lapis === 'jauh') return <g transform={`translate(${x} ${y})`}>{bukitJauh}</g>;

  return (
    <g transform={`translate(${x} ${y})`}>
      {lapis === 'semua' && bukitJauh}
      <path d={`M 0 ${T * 0.32} Q ${L * 0.3} ${T * 0.14} ${L * 0.62} ${T * 0.3} T ${L} ${T * 0.24} L ${L} ${T} L 0 ${T} Z`} fill="url(#jp-gradasi-bukit-dekat)" opacity="0.85" />
      <g filter="url(#jp-noise)">
        <path d={`M 0 ${T * 0.46} Q ${L * 0.5} ${T * 0.36} ${L} ${T * 0.44} L ${L} ${T} L 0 ${T} Z`} fill={petak} />
        <path d={`M 0 ${T * 0.62} Q ${L * 0.5} ${T * 0.54} ${L} ${T * 0.6} L ${L} ${T * 0.66} Q ${L * 0.5} ${T * 0.6} 0 ${T * 0.68} Z`} fill="url(#jp-gradasi-air)" opacity="0.75" />
        <path d={`M 0 ${T * 0.82} Q ${L * 0.5} ${T * 0.75} ${L} ${T * 0.8} L ${L} ${T * 0.85} Q ${L * 0.5} ${T * 0.8} 0 ${T * 0.87} Z`} fill="url(#jp-gradasi-air)" opacity="0.6" />
      </g>
      {[0.5, 0.7, 0.9].map((t) => (
        <path key={t} d={`M 0 ${T * t} Q ${L * 0.5} ${T * (t - 0.08)} ${L} ${T * (t - 0.02)}`} stroke={W.hijauTua} strokeWidth="1" opacity="0.25" fill="none" />
      ))}
    </g>
  );
}
