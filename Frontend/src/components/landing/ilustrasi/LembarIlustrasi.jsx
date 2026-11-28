import { useState } from 'react';
import DefsIlustrasi from './Defs';
import Langit from './Langit';
import Sawah from './Sawah';
import RumpunPadi from './RumpunPadi';
import Petani from './Petani';
import Penggilingan from './Penggilingan';
import SensorIot from './SensorIot';
import BlokRantai from './BlokRantai';
import KarungQr from './KarungQr';
import TrukDistributor from './TrukDistributor';
import PonselPindai from './PonselPindai';

// Lembar pratinjau set ilustrasi, hanya dirutekan di mode dev (/dev/ilustrasi).
function Baris({ bergerak, y }) {
  return (
    <g transform={`translate(0 ${y})`}>
      <RumpunPadi x={60} y={150} bergerak={bergerak} />
      <RumpunPadi x={130} y={150} bergerak={bergerak} matang fase={0.6} />
      <Petani x={220} y={150} bergerak={bergerak} pose="berdiri" />
      <Petani x={300} y={150} bergerak={bergerak} pose="panen" />
      <Penggilingan x={450} y={150} bergerak={bergerak} />
      <SensorIot x={600} y={150} skala={2} memancar={bergerak} />
      <BlokRantai x={720} y={150} bergerak={bergerak} menyala={bergerak ? 2 : -1} />
      <KarungQr x={830} y={150} skala={1.4} berlabel={bergerak} />
      <TrukDistributor x={960} y={150} bergerak={bergerak} centang={bergerak} />
      <PonselPindai x={1110} y={150} skala={1.3} centang={bergerak} />
    </g>
  );
}

export default function LembarIlustrasi() {
  const [bergerak, setBergerak] = useState(true);

  return (
    <main className="min-h-screen bg-jp-bg p-6 text-jp-primary">
      <DefsIlustrasi />
      <h1 className="font-['Stack_Sans_Headline'] font-bold text-2xl mb-2">Set ilustrasi landing</h1>
      <button type="button" className="mb-4 underline" onClick={() => setBergerak((b) => !b)}>
        {bergerak ? 'Baris bawah: diam' : 'Baris bawah: bergerak'}
      </button>
      <svg viewBox="0 0 1200 760" className="w-full h-auto bg-white rounded-xl" aria-hidden="true">
        <Langit lebar={1200} tinggi={220} bergerak />
        <Sawah y={130} lebar={1200} tinggi={150} matang />
        <Baris bergerak={false} y={280} />
        <Baris bergerak={bergerak} y={500} />
      </svg>
    </main>
  );
}
