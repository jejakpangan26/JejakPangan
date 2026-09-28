import { FlaskConical } from 'lucide-react';

export default function SimulatedBadge() {
  return (
    <div className="inline-flex items-center gap-1.5 px-2 py-1 bg-purple-50 border border-purple-200 rounded-md">
      <FlaskConical className="w-3.5 h-3.5 text-purple-600" />
      <span className="text-[10px] font-bold text-purple-700 tracking-wide uppercase">
        Mode Simulasi
      </span>
    </div>
  );
}
