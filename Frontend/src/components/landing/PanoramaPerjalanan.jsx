import { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from 'motion/react';
import Langit from './ilustrasi/Langit';
import Sawah from './ilustrasi/Sawah';
import RumpunPadi from './ilustrasi/RumpunPadi';
import Petani from './ilustrasi/Petani';
import Penggilingan from './ilustrasi/Penggilingan';
import SensorIot from './ilustrasi/SensorIot';
import BlokRantai from './ilustrasi/BlokRantai';
import KarungQr from './ilustrasi/KarungQr';
import TrukDistributor from './ilustrasi/TrukDistributor';
import PonselPindai from './ilustrasi/PonselPindai';
import TombolJeda from './TombolJeda';
import { useGerak, putar } from './ilustrasi/useGerak';
import { WARNA as W } from './ilustrasi/warna';
import { stasiun } from './gerak';

const LEBAR = 1600;
const TINGGI = 500;
// Bagian atas langit dipotong supaya objek, bukan langit kosong, yang dominan.
const POTONG_ATAS = 90;
const TANAH = 400;
const TITIK_X = [150, 475, 800, 1125, 1450];
// Jalur: pembuka pendek, empat segmen S yang identik (panjang sama), penutup pendek,
// sehingga posisi titik sepanjang jalur mendekati AMBANG_TITIK.
const AMBANG_TITIK = [0.04, 0.27, 0.5, 0.73, 0.96];
const JENDELA = 0.04;
const JALUR =
  `M 96 430 L 150 430 ` +
  TITIK_X.slice(0, 4).map((x) => `C ${x + 110} 470 ${x + 215} 390 ${x + 325} 430`).join(' ') +
  ` L 1504 430`;

const LABEL = ['Petani', 'Penggilingan & uji mutu', 'Tercatat di blockchain', 'Distributor', 'Anda'];

export default function PanoramaPerjalanan() {
  const bagian = useRef(null);
  const jalurRef = useRef(null);
  const terlihat = useInView(bagian, { amount: 0.3 });
  const sudahMasuk = useInView(bagian, { amount: 0.3, once: true });
  const kurangiGerak = useReducedMotion();
  const berjalan = useGerak(terlihat);

  const progres = useMotionValue(kurangiGerak ? 1 : 0);
  const [tahap, setTahap] = useState(() => stasiun(kurangiGerak ? 1 : 0, AMBANG_TITIK, JENDELA));

  useMotionValueEvent(progres, 'change', (v) => {
    const baru = stasiun(v, AMBANG_TITIK, JENDELA);
    setTahap((lama) => (lama.lewat === baru.lewat && lama.aktif === baru.aktif ? lama : baru));
  });

  useEffect(() => {
    if (kurangiGerak) {
      progres.set(1);
      return undefined;
    }
    if (!berjalan || !sudahMasuk) return undefined;
    // Lanjut dari posisi sekarang (setelah jeda), lalu berulang dari 0.
    // `batal` mencegah loop baru dimulai oleh promise yang selesai karena stop().
    let batal = false;
    const sisa = 1 - progres.get();
    let kontrol = animate(progres, 1, { duration: 9 * sisa, ease: 'linear', delay: progres.get() === 0 ? 0.9 : 0 });
    kontrol.then(() => {
      if (batal) return;
      progres.set(0);
      kontrol = animate(progres, [0, 1], putar(9));
    });
    return () => {
      batal = true;
      kontrol.stop();
    };
  }, [berjalan, sudahMasuk, kurangiGerak, progres]);

  const titikButir = (p) => {
    const jalur = jalurRef.current;
    if (!jalur) return { x: 96, y: 430 };
    return jalur.getPointAtLength(p * jalur.getTotalLength());
  };
  const butirX = useTransform(progres, (p) => titikButir(p).x);
  const butirY = useTransform(progres, (p) => titikButir(p).y);

  const lewat = (i) => tahap.lewat > i;
  const muncul = (i) => ({
    initial: kurangiGerak ? false : { opacity: 0, x: -16 },
    animate: sudahMasuk ? { opacity: 1, x: 0 } : undefined,
    transition: { duration: 0.5, ease: 'easeOut', delay: i * 0.12 },
  });

  return (
    <section id="perjalanan" ref={bagian} className="scroll-mt-24 bg-jp-bg py-20 sm:py-28">
      <div className="max-w-7xl mx-auto px-6 md:px-12 text-center mb-10 sm:mb-14">
        <h2 className="font-['Stack_Sans_Headline'] font-bold text-3xl sm:text-4xl text-gray-900 mb-4">
          Dari sawah sampai ke piring Anda
        </h2>
        <p className="text-gray-600 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
          Setiap karung beras menempuh perjalanan panjang. Ikuti sebutir beras dari tangan petani sampai ke tangan Anda.
        </p>
        <TombolJeda className="mt-2" />
      </div>

      <div className="max-w-7xl mx-auto md:px-12">
        <p className="md:hidden px-6 mb-2 text-sm font-medium text-jp-secondary" aria-hidden="true">geser →</p>
        <div className="overflow-x-auto md:overflow-visible snap-x snap-mandatory md:snap-none">
          <div className="relative w-[192vw] md:w-full">
            <svg viewBox={`0 ${POTONG_ATAS} ${LEBAR} ${TINGGI - POTONG_ATAS}`} className="block w-full h-auto rounded-3xl" aria-hidden="true">
              <defs>
                {/* pathLength milik Motion menimpa strokeDasharray, jadi jalur "tergambar" lewat klip. */}
                <clipPath id="jp-klip-jalur">
                  <motion.rect
                    x="0"
                    y={POTONG_ATAS}
                    width={LEBAR}
                    height={TINGGI}
                    style={{ originX: 0 }}
                    initial={kurangiGerak ? false : { scaleX: 0 }}
                    animate={sudahMasuk || kurangiGerak ? { scaleX: 1 } : undefined}
                    transition={{ duration: 0.7, ease: 'easeOut', delay: 0.6 }}
                  />
                </clipPath>
              </defs>
              <Langit y={POTONG_ATAS} lebar={LEBAR} tinggi={320 - POTONG_ATAS} bergerak={berjalan} matahari={[0.12, 0.3]} />
              <Sawah y={210} lebar={LEBAR} tinggi={290} />

              <motion.g {...muncul(0)}>
                <RumpunPadi x={62} y={TANAH + 6} skala={1.7} matang bergerak={berjalan} />
                <Petani x={165} y={TANAH} skala={1.7} pose="panen" bergerak={berjalan} />
                <RumpunPadi x={262} y={TANAH + 10} skala={1.6} matang fase={1.1} bergerak={berjalan} />
              </motion.g>
              <motion.g {...muncul(1)}>
                <Penggilingan x={440} y={TANAH} skala={1.2} bergerak={berjalan} />
                <SensorIot x={384} y={TANAH - 54} skala={1.9} memancar={tahap.aktif === 1 || (kurangiGerak && lewat(1))} />
              </motion.g>
              <motion.g {...muncul(2)}>
                <BlokRantai x={800} y={TANAH - 126} skala={1.5} jumlah={3} bergerak={berjalan} menyala={lewat(2) ? 2 : -1} />
                <KarungQr x={800} y={TANAH} skala={2} berlabel={lewat(2)} />
              </motion.g>
              <motion.g {...muncul(3)}>
                <TrukDistributor x={1125} y={TANAH} skala={1.5} bergerak={berjalan} centang={lewat(3)} />
              </motion.g>
              <motion.g {...muncul(4)}>
                <PonselPindai x={1450} y={TANAH + 34} skala={2.1} centang={lewat(4)} />
              </motion.g>

              <path
                ref={jalurRef}
                d={JALUR}
                fill="none"
                stroke={W.amber}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="2 14"
                clipPath="url(#jp-klip-jalur)"
              />
              <motion.g style={{ x: butirX, y: butirY }}>
                <circle r="18" fill="url(#jp-gradasi-matahari)" />
                <circle r="7" fill={W.amber} />
                <circle r="3" cx="-2" cy="-2" fill={W.amberMuda} />
              </motion.g>
            </svg>

            <ol className="relative h-12 mt-3">
              {LABEL.map((teks, i) => (
                <li
                  key={teks}
                  className="absolute top-0 -translate-x-1/2 w-28 sm:w-36 text-center text-sm sm:text-base font-medium text-jp-primary snap-center"
                  style={{ left: `${(TITIK_X[i] / LEBAR) * 100}%` }}
                >
                  {teks}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
