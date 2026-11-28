import Panggung from './Panggung';
import TrukDistributor from '../ilustrasi/TrukDistributor';
import { WARNA as W } from '../ilustrasi/warna';

// Bab 4: truk berangkat; serah terima tercatat (centang).
export default function AdeganDistributor({ aktif }) {
  return (
    <Panggung bergerak={aktif} horizon={260}>
      <path d="M -10 408 Q 240 380 490 400 L 490 450 Q 240 430 -10 460 Z" fill="url(#jp-gradasi-tanah)" opacity="0.55" />
      <path d="M -10 432 Q 240 408 490 424" stroke={W.amberMuda} strokeWidth="3" strokeDasharray="18 16" fill="none" />
      <TrukDistributor x={240} y={420} skala={2.4} bergerak={aktif} centang={aktif} />
    </Panggung>
  );
}
