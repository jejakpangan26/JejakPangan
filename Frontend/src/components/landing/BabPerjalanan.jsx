import { useRef, useState } from 'react';
import { motion, useInView, useMotionValueEvent, useReducedMotion, useScroll } from 'motion/react';
import AdeganTanam from './adegan/AdeganTanam';
import AdeganGiling from './adegan/AdeganGiling';
import AdeganCatat from './adegan/AdeganCatat';
import AdeganDistributor from './adegan/AdeganDistributor';
import AdeganPindai from './adegan/AdeganPindai';
import { babAktif } from './gerak';
import { useModeBab } from './useModeBab';

const BAB = [
  {
    judul: 'Ditanam dan dipanen petani',
    teks: 'Petani merawat padi sampai panen. Datanya didaftarkan pabrik penggilingan mitra.',
    Adegan: AdeganTanam,
  },
  {
    judul: 'Digiling dan diuji mutunya',
    teks: 'Sensor di mesin giling merekam selama proses, lalu beras dinilai dari lima parameter menjadi tingkat mutu dengan acuan SNI.',
    Adegan: AdeganGiling,
    lencana: 'Tingkat mutu',
  },
  {
    judul: 'Dicatat di blockchain',
    teks: 'Hasil ujinya dicatat ke blockchain, sehingga catatannya tidak bisa diubah diam-diam, lalu diberi QR.',
    Adegan: AdeganCatat,
  },
  {
    judul: 'Diterima distributor',
    teks: 'Setiap serah terima dari pabrik ke distributor ikut tercatat.',
    Adegan: AdeganDistributor,
  },
  {
    judul: 'Sampai di tangan Anda',
    teks: 'Pindai QR di kemasan untuk melihat seluruh perjalanannya.',
    Adegan: AdeganPindai,
  },
];

// Teks bab sudah menyebut kelas SNI, jadi lencana ini dekoratif (bukan teks di dalam SVG, RX-UI-19).
function Lencana({ teks, tampil }) {
  return (
    <motion.span
      aria-hidden="true"
      initial={false}
      animate={{ opacity: tampil ? 1 : 0, scale: tampil ? 1 : 0.85 }}
      transition={{ duration: 0.4, ease: 'easeOut', delay: tampil ? 0.3 : 0 }}
      className="absolute top-[9%] right-[8%] rounded-full bg-jp-primary px-3 py-1.5 text-xs sm:text-sm font-bold text-white shadow-md"
    >
      {teks}
    </motion.span>
  );
}

function TeksBab({ bab, i }) {
  return (
    <>
      <span aria-hidden="true" className="font-['Stack_Sans_Headline'] font-bold text-jp-action text-lg">
        {String(i + 1).padStart(2, '0')}
      </span>
      <h3 className="font-['Stack_Sans_Headline'] font-bold text-2xl sm:text-3xl text-gray-900 mt-2 mb-3">{bab.judul}</h3>
      <p className="text-gray-600 text-base sm:text-lg leading-relaxed max-w-md">{bab.teks}</p>
    </>
  );
}

function ModeSticky() {
  const kolomTeks = useRef(null);
  const { scrollYProgress } = useScroll({ target: kolomTeks, offset: ['start center', 'end center'] });
  const [aktif, setAktif] = useState(() => babAktif(scrollYProgress.get(), BAB.length));

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    const baru = babAktif(v, BAB.length);
    setAktif((lama) => (lama === baru ? lama : baru));
  });

  return (
    <div className="grid grid-cols-2 gap-10 lg:gap-16">
      <div>
        <div className="sticky top-24 h-[70vh] flex items-center">
          <div className="relative w-full max-h-full aspect-square">
            {BAB.map((bab, i) => (
              <motion.div
                key={bab.judul}
                className="absolute inset-0"
                initial={false}
                animate={{ opacity: i === aktif ? 1 : 0, y: i === aktif ? 0 : 12 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
              >
                <bab.Adegan aktif={i === aktif} />
                {bab.lencana && <Lencana teks={bab.lencana} tampil={i === aktif} />}
              </motion.div>
            ))}
            <ol aria-hidden="true" className="absolute -right-5 top-1/2 -translate-y-1/2 flex flex-col gap-3">
              {BAB.map((bab, i) => (
                <li
                  key={bab.judul}
                  className={`w-2.5 h-2.5 rounded-full transition-colors duration-300 ${i === aktif ? 'bg-jp-action' : 'bg-jp-hijau-garis'}`}
                />
              ))}
            </ol>
          </div>
        </div>
      </div>
      <div ref={kolomTeks}>
        {BAB.map((bab, i) => (
          <div key={bab.judul} className="min-h-[80vh] flex flex-col justify-center">
            <TeksBab bab={bab} i={i} />
          </div>
        ))}
      </div>
    </div>
  );
}

function BabTumpuk({ bab, i }) {
  const adegan = useRef(null);
  const terlihat = useInView(adegan, { amount: 0.4 });
  const kurangiGerak = useReducedMotion();

  return (
    <article className="flex flex-col items-center text-center">
      <motion.div
        ref={adegan}
        className="relative w-full max-w-md aspect-square mb-6"
        initial={kurangiGerak ? false : { opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
      >
        <bab.Adegan aktif={terlihat} />
        {bab.lencana && <Lencana teks={bab.lencana} tampil />}
      </motion.div>
      <TeksBab bab={bab} i={i} />
    </article>
  );
}

export default function BabPerjalanan() {
  const mode = useModeBab();

  return (
    <section id="cara-kerja" className="scroll-mt-24 bg-white/80 border-y border-gray-100 py-20 sm:py-28">
      <div className="max-w-7xl mx-auto px-6 md:px-12">
        <h2 className="font-['Stack_Sans_Headline'] font-bold text-3xl sm:text-4xl text-gray-900 text-center mb-12 sm:mb-16">
          Cerita satu karung beras
        </h2>
        {mode === 'sticky' ? (
          <ModeSticky />
        ) : (
          <div className="flex flex-col gap-16">
            {BAB.map((bab, i) => (
              <BabTumpuk key={bab.judul} bab={bab} i={i} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
