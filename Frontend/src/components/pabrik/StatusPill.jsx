import { getStatusStyle, getStatusLabel } from '../../utils/batchStatus';

// Pill status batch, dipakai L06/L07/L09 (dan L10 untuk status aktif/nonaktif
// petani lewat variant `tone`). Warna dari utils/batchStatus.js (R13).
export default function StatusPill({ status, label }) {
  const style = getStatusStyle(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${style.bg} ${style.text} ${style.border}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {label ?? getStatusLabel(status)}
    </span>
  );
}
