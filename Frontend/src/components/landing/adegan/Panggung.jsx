import { useId } from 'react';
import Langit from '../ilustrasi/Langit';
import Sawah from '../ilustrasi/Sawah';

// Bingkai bersama lima adegan: kanvas 480×480 bersudut bulat, langit pagi + sawah.
export default function Panggung({ bergerak, matang = false, horizon = 250, matahari = [0.2, 0.3], children }) {
  const klip = `jp-klip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg viewBox="0 0 480 480" className="w-full h-full" aria-hidden="true">
      <defs>
        <clipPath id={klip}>
          <rect width="480" height="480" rx="32" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${klip})`}>
        <Langit lebar={480} tinggi={horizon + 40} bergerak={bergerak} matahari={matahari} />
        <Sawah y={horizon - 60} lebar={480} tinggi={540 - horizon} matang={matang} />
        {children}
      </g>
    </svg>
  );
}
