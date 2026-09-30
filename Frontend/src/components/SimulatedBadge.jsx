import { FlaskConical } from 'lucide-react';

// Warna ungu sebelumnya diganti sesuai user-flow.md R13: "Badge Simulasi
// (menggantikan ungu di SimulatedBadge.jsx) | Krem, garis Amber | Hijau tua".
export default function SimulatedBadge() {
  return (
    <div className="inline-flex items-center gap-1.5 px-2 py-1 bg-jp-krem border border-jp-amber rounded-md">
      <FlaskConical className="w-3.5 h-3.5 text-jp-hijau-tua" />
      <span className="text-[10px] font-bold text-jp-hijau-tua tracking-wide uppercase">
        Mode Simulasi
      </span>
    </div>
  );
}
