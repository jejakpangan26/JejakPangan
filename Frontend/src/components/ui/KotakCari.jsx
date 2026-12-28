import { Search } from 'lucide-react';
import { kelasInput } from './kelas';

// Isian cari di atas daftar. `label` dibaca pembaca layar.
export default function KotakCari({ label, className = '', ...sisa }) {
  return (
    <div className={`relative ${className}`}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-jp-abu-teks" />
      <input type="search" aria-label={label} className={`${kelasInput()} pl-9`} {...sisa} />
    </div>
  );
}
