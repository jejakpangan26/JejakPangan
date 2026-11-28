import { motion } from 'motion/react';
import Panggung from './Panggung';
import KarungQr from '../ilustrasi/KarungQr';
import BlokRantai from '../ilustrasi/BlokRantai';
import { DIAM } from '../ilustrasi/useGerak';

// Bab 3: karung mendapat label QR; blok terakhir menyala dan terkait ke rantai.
export default function AdeganCatat({ aktif }) {
  return (
    <Panggung bergerak={aktif} horizon={300} matahari={[0.8, 0.25]}>
      <motion.g initial={false} animate={{ y: aktif ? 0 : 10, opacity: aktif ? 1 : 0.85 }} transition={DIAM}>
        <BlokRantai x={240} y={190} skala={2} jumlah={4} bergerak={aktif} menyala={aktif ? 3 : -1} />
      </motion.g>
      <KarungQr x={240} y={430} skala={3.2} berlabel={aktif} />
    </Panggung>
  );
}
