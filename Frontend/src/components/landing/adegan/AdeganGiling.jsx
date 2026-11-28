import { motion } from 'motion/react';
import Panggung from './Panggung';
import Penggilingan from '../ilustrasi/Penggilingan';
import SensorIot from '../ilustrasi/SensorIot';
import KarungQr from '../ilustrasi/KarungQr';
import { useGerak, loop, DIAM } from '../ilustrasi/useGerak';

// Bab 2: karung gabah masuk penggilingan, sensor merekam selama proses.
export default function AdeganGiling({ aktif }) {
  const bergerak = useGerak(aktif);
  return (
    <Panggung bergerak={aktif} horizon={230}>
      <Penggilingan x={250} y={400} skala={1.7} bergerak={aktif} />
      <SensorIot x={168} y={322} skala={2.6} memancar={aktif} />
      <motion.g animate={{ x: bergerak ? [0, 46, 46, 0] : 0, opacity: bergerak ? [1, 1, 0, 0] : 1 }} transition={bergerak ? loop(4.5) : DIAM}>
        <KarungQr x={92} y={428} skala={1.8} berlabel={false} />
      </motion.g>
    </Panggung>
  );
}
