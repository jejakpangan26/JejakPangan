import Panggung from './Panggung';
import Petani from '../ilustrasi/Petani';
import RumpunPadi from '../ilustrasi/RumpunPadi';

const PADI = [
  [60, 410, 1.6, 0], [150, 440, 1.8, 0.8], [330, 430, 1.7, 1.4], [420, 400, 1.5, 0.3], [250, 470, 1.9, 1.9],
];

// Bab 1: petani memanen di sawah yang menguning.
export default function AdeganTanam({ aktif }) {
  return (
    <Panggung bergerak={aktif} matang>
      {PADI.slice(0, 2).map(([x, y, s, f]) => (
        <RumpunPadi key={x} x={x} y={y} skala={s} matang fase={f} bergerak={aktif} />
      ))}
      <Petani x={245} y={410} skala={2.2} pose="panen" bergerak={aktif} />
      {PADI.slice(2).map(([x, y, s, f]) => (
        <RumpunPadi key={x} x={x} y={y} skala={s} matang fase={f} bergerak={aktif} />
      ))}
    </Panggung>
  );
}
