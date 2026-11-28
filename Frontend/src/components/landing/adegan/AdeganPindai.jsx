import Panggung from './Panggung';
import PonselPindai from '../ilustrasi/PonselPindai';
import KarungQr from '../ilustrasi/KarungQr';

// Bab 5: tangan memindai QR di kemasan; layar hanya ikon dan garis.
export default function AdeganPindai({ aktif }) {
  return (
    <Panggung bergerak={aktif} horizon={290} matahari={[0.75, 0.3]}>
      <KarungQr x={150} y={440} skala={3} berlabel />
      <PonselPindai x={330} y={500} skala={3.4} centang={aktif} />
    </Panggung>
  );
}
