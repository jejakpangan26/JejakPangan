import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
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
import { posisiPanorama, progresGulir, stasiun, ukurPanorama } from './gerak';

const LEBAR = 1600;
const TINGGI = 500;
// Bagian atas langit dipotong supaya objek, bukan langit kosong, yang dominan.
const POTONG_ATAS = 90;
const TANAH = 400;
const VIEWBOX = `0 ${POTONG_ATAS} ${LEBAR} ${TINGGI - POTONG_ATAS}`;
// Bukit jauh digambar lebih lebar dari panorama supaya tetap menutup tepi
// saat lapisnya digeser untuk parallax.
const LEBIH_BUKIT = 200;
const TITIK_X = [150, 475, 800, 1125, 1450];
// Jalur: pembuka pendek, empat segmen S yang identik (panjang sama), penutup pendek,
// sehingga posisi titik sepanjang jalur mendekati AMBANG_TITIK.
const AMBANG_TITIK = [0.04, 0.27, 0.5, 0.73, 0.96];
const JENDELA = 0.04;
const JALUR =
  `M 96 430 L 150 430 ` +
  TITIK_X.slice(0, 4).map((x) => `C ${x + 110} 470 ${x + 215} 390 ${x + 325} 430`).join(' ') +
  ` L 1504 430`;
// Di bawah ini, trek dianggap muat di layar: tidak menempel, butir berjalan sendiri.
const JARAK_MIN = 80;

// Teks HTML sungguhan (bukan di dalam SVG). Isi mengikuti "Fakta produk" di
// docs/superpowers/specs/2026-11-28-landing-cerita-beras-design.md.
const STASIUN = [
  { judul: 'Petani', teks: 'Padi dirawat sampai panen' },
  { judul: 'Penggilingan & uji mutu', teks: 'Mutunya diukur alat IoT' },
  { judul: 'Tercatat di blockchain', teks: 'Catatannya dikunci, lalu diberi QR' },
  { judul: 'Distributor', teks: 'Serah terima ikut tercatat' },
  { judul: 'Anda', teks: 'Pindai QR, lihat jejaknya' },
];

const JUDUL = 'Dari sawah sampai ke piring Anda';
const PENGANTAR = 'Setiap karung beras menempuh perjalanan panjang. Ikuti sebutir beras dari tangan petani sampai ke tangan Anda.';

// "Kurangi gerak": tanpa geser, tanpa butir berjalan; seluruh cerita tetap
// utuh (butir di ujung, semua tahap tercentang). Bentuknya sama dengan versi
// sebelum gulir horizontal: gambar selebar layar, bisa digeser di HP.
export default function PanoramaPerjalanan() {
  const kurangiGerak = useReducedMotion();
  return kurangiGerak ? <PanoramaStatis /> : <PanoramaGerak />;
}

function PanoramaGerak() {
  const bagian = useRef(null);
  const panel = useRef(null);
  const jendela = useRef(null);
  const ukuranRef = useRef(null);
  const atasPanelRef = useRef(0);
  const [ukuran, setUkuran] = useState(null);
  const [tinggiBagian, setTinggiBagian] = useState(null);

  // Bagian ini bisa setinggi beberapa layar, jadi ambang "terlihat" kecil.
  const terlihat = useInView(bagian, { amount: 'some' });
  const sudahMasuk = useInView(bagian, { amount: 0.08, once: true });
  const berjalan = useGerak(terlihat);

  const xTrek = useMotionValue(0);
  const butir = useMotionValue(0);
  const geserAwan = useMotionValue(0);
  const geserBukit = useMotionValue(0);
  const [tahap, setTahap] = useState(() => stasiun(0, AMBANG_TITIK, JENDELA));
  const gulir = ukuran !== null && ukuran.jarak >= JARAK_MIN;

  useMotionValueEvent(butir, 'change', (v) => {
    const baru = stasiun(v, AMBANG_TITIK, JENDELA);
    setTahap((lama) => (lama.lewat === baru.lewat && lama.aktif === baru.aktif ? lama : baru));
  });

  // Menerapkan progres gulir ke trek, butir, dan lapis parallax.
  const terapkan = useCallback(() => {
    const u = ukuranRef.current;
    const s = bagian.current;
    const p = panel.current;
    if (!u || !s || !p) return;
    if (u.jarak < JARAK_MIN) {
      xTrek.set((u.lebar - u.lebarTrek) / 2);
      geserAwan.set(0);
      geserBukit.set(0);
      return;
    }
    const r = s.getBoundingClientRect();
    const prog = progresGulir({ atasBagian: r.top, atasPanel: atasPanelRef.current, tinggiBagian: r.height, tinggiPanel: p.offsetHeight });
    const pos = posisiPanorama(prog, u);
    xTrek.set(pos.x);
    butir.set(pos.butir);
    // Lapis jauh bergeser ke kanan relatif terhadap gambar = tampak lebih lambat.
    const tengah = Math.min(1, Math.max(-1, pos.lokal - 0.5));
    geserAwan.set(tengah * 0.24 * u.lebarSvg);
    geserBukit.set(tengah * ((LEBIH_BUKIT - 15) / LEBAR) * u.lebarSvg);
  }, [xTrek, butir, geserAwan, geserBukit]);

  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, 'change', terapkan);

  // Ukuran trek mengikuti jendela (tinggi panel = 100svh - navbar, jadi tidak
  // berubah saat address bar HP muncul/hilang di tengah gulir).
  useLayoutEffect(() => {
    const ukur = () => {
      const j = jendela.current;
      const p = panel.current;
      if (!j || !p) return;
      atasPanelRef.current = parseFloat(getComputedStyle(p).top) || 0;
      const u = ukurPanorama({ lebar: j.clientWidth, tinggi: j.clientHeight });
      ukuranRef.current = u;
      setUkuran((lama) => (lama && lama.lebarTrek === u.lebarTrek && lama.tinggiSvg === u.tinggiSvg && lama.lebar === u.lebar ? lama : u));
      setTinggiBagian(u.jarak >= JARAK_MIN ? p.offsetHeight + u.jarak : null);
      terapkan();
    };
    ukur();
    const amati = new ResizeObserver(ukur);
    amati.observe(jendela.current);
    return () => amati.disconnect();
  }, [terapkan]);

  useEffect(() => {
    terapkan();
  }, [tinggiBagian, terapkan]);

  // Trek muat di layar (layar sangat lebar): butir berjalan sendiri berulang,
  // seperti versi sebelumnya, selama bagian terlihat dan animasi tidak dijeda.
  useEffect(() => {
    if (gulir || !ukuran || !berjalan || !sudahMasuk) return undefined;
    let batal = false;
    const sisa = 1 - butir.get();
    let kontrol = animate(butir, 1, { duration: 9 * sisa, ease: 'linear', delay: butir.get() === 0 ? 0.9 : 0 });
    kontrol.then(() => {
      if (batal) return;
      butir.set(0);
      kontrol = animate(butir, [0, 1], putar(9));
    });
    return () => {
      batal = true;
      kontrol.stop();
    };
  }, [gulir, ukuran, berjalan, sudahMasuk, butir]);

  return (
    <section
      id="perjalanan"
      ref={bagian}
      aria-labelledby="judul-perjalanan"
      className="relative scroll-mt-24"
      style={tinggiBagian ? { height: tinggiBagian } : undefined}
    >
      <div ref={panel} className="jp-panggung sticky top-[72px] sm:top-[88px] flex flex-col overflow-hidden">
        <div ref={jendela} className="relative flex-1 min-h-0">
          {ukuran && (
            <motion.div className="absolute inset-y-0 left-0 flex items-center will-change-transform" style={{ x: xTrek, width: ukuran.lebarTrek }}>
              <div className="flex items-center h-full" style={{ paddingLeft: 24, paddingRight: 24, gap: 48 }}>
                <Pengantar lebar={ukuran.lebarIntro} gulir={gulir} />
                <div className="shrink-0" style={{ width: ukuran.lebarSvg }}>
                  <Lanskap
                    tinggi={ukuran.tinggiSvg}
                    butir={butir}
                    tahap={tahap}
                    berjalan={berjalan}
                    sudahMasuk={sudahMasuk}
                    geserAwan={geserAwan}
                    geserBukit={geserBukit}
                  />
                  <LabelStasiun tahap={tahap} />
                </div>
                <Penutup lebar={ukuran.lebarOutro} />
              </div>
            </motion.div>
          )}
        </div>
        <Kemajuan butir={butir} tahap={tahap} />
      </div>
    </section>
  );
}

function Pengantar({ lebar, gulir }) {
  return (
    <div className="shrink-0" style={{ width: lebar }}>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-jp-amber-teks">Cara kerja</p>
      <h2 id="judul-perjalanan" className="mt-3 font-heading font-bold text-[32px] leading-[1.1] tracking-[-0.03em] text-gray-900 sm:text-5xl">
        {JUDUL}
      </h2>
      <p className="mt-4 text-base sm:text-lg leading-relaxed text-gray-600">{PENGANTAR}</p>
      {gulir && (
        <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-sm font-medium text-jp-hijau-tua shadow-sm">
          <span aria-hidden="true" className="jp-isyarat-geser">
            →
          </span>
          Gulir ke bawah untuk mengikuti perjalanannya
        </p>
      )}
    </div>
  );
}

function Penutup({ lebar }) {
  return (
    <div className="shrink-0" style={{ width: lebar }}>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-jp-amber-teks">Selanjutnya</p>
      <p className="mt-3 font-heading font-bold text-2xl sm:text-3xl leading-tight tracking-[-0.02em] text-gray-900">Lihat setiap tahap dari dekat</p>
      <p className="mt-3 text-base leading-relaxed text-gray-600">
        Lima bab berikut menceritakan apa yang terjadi di setiap tahap, dan bagaimana catatannya dijaga supaya bisa Anda percaya.
      </p>
      <p className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-jp-hijau-tua">
        <span aria-hidden="true">↓</span> Lanjutkan gulir
      </p>
    </div>
  );
}

// Empat lapis: langit (diam), matahari + awan (paling lambat), bukit jauh
// (lambat), dan sawah + semua tokoh (ikut gambar). Semua aria-hidden; ceritanya
// ada di label HTML.
function Lanskap({ tinggi, butir, tahap, berjalan, sudahMasuk, geserAwan, geserBukit, statis = false }) {
  const jalurRef = useRef(null);
  const lewat = (i) => tahap.lewat > i;
  const muncul = (i) => ({
    initial: statis ? false : { opacity: 0, x: -16 },
    animate: sudahMasuk || statis ? { opacity: 1, x: 0 } : undefined,
    transition: { duration: 0.5, ease: 'easeOut', delay: i * 0.12 },
  });
  // Posisi butir dihitung dari <path> jalur, yang baru ada setelah render
  // pertama; jadi dipasang ulang di layout effect (termasuk untuk mode statis,
  // yang butirnya diam di ujung jalur).
  const butirX = useMotionValue(96);
  const butirY = useMotionValue(430);
  const pindahkan = useCallback(
    (p) => {
      const jalur = jalurRef.current;
      if (!jalur) return;
      const titik = jalur.getPointAtLength(p * jalur.getTotalLength());
      butirX.set(titik.x);
      butirY.set(titik.y);
    },
    [butirX, butirY]
  );
  useMotionValueEvent(butir, 'change', pindahkan);
  useLayoutEffect(() => pindahkan(butir.get()), [pindahkan, butir]);
  const lapis = 'absolute inset-0 h-full w-full';

  return (
    <div className="relative overflow-hidden rounded-3xl" style={{ height: tinggi, aspectRatio: tinggi ? undefined : `${LEBAR} / ${TINGGI - POTONG_ATAS}` }} aria-hidden="true">
      <svg viewBox={VIEWBOX} preserveAspectRatio="none" className={lapis}>
        <rect x="0" y={POTONG_ATAS} width={LEBAR} height={320 - POTONG_ATAS} fill="url(#jp-gradasi-langit)" />
        <rect x="0" y="300" width={LEBAR} height="200" fill={W.amberMuda} />
      </svg>
      <motion.svg viewBox={VIEWBOX} className={lapis} style={{ x: geserAwan }}>
        <Langit y={POTONG_ATAS} lebar={LEBAR} tinggi={320 - POTONG_ATAS} bergerak={berjalan} matahari={[0.12, 0.3]} latar={false} />
      </motion.svg>
      <motion.svg
        viewBox={`${-LEBIH_BUKIT} ${POTONG_ATAS} ${LEBAR + LEBIH_BUKIT * 2} ${TINGGI - POTONG_ATAS}`}
        className="absolute inset-y-0 h-full"
        style={{ x: geserBukit, left: `${(-LEBIH_BUKIT / LEBAR) * 100}%`, width: `${((LEBAR + LEBIH_BUKIT * 2) / LEBAR) * 100}%` }}
      >
        <Sawah x={-LEBIH_BUKIT} y={210} lebar={LEBAR + LEBIH_BUKIT * 2} tinggi={290} lapis="jauh" />
      </motion.svg>
      <svg viewBox={VIEWBOX} className={lapis}>
        <defs>
          {/* pathLength milik Motion menimpa strokeDasharray, jadi jalur "tergambar" lewat klip. */}
          <clipPath id="jp-klip-jalur">
            <motion.rect
              x="0"
              y={POTONG_ATAS}
              width={LEBAR}
              height={TINGGI}
              style={{ originX: 0 }}
              initial={statis ? false : { scaleX: 0 }}
              animate={sudahMasuk || statis ? { scaleX: 1 } : undefined}
              transition={{ duration: 0.7, ease: 'easeOut', delay: 0.6 }}
            />
          </clipPath>
        </defs>
        <Sawah y={210} lebar={LEBAR} tinggi={290} lapis="dekat" />

        <motion.g {...muncul(0)}>
          <RumpunPadi x={62} y={TANAH + 6} skala={1.7} matang bergerak={berjalan} />
          <Petani x={165} y={TANAH} skala={1.7} pose="panen" bergerak={berjalan} />
          <RumpunPadi x={262} y={TANAH + 10} skala={1.6} matang fase={1.1} bergerak={berjalan} />
        </motion.g>
        <motion.g {...muncul(1)}>
          <Penggilingan x={440} y={TANAH} skala={1.2} bergerak={berjalan} />
          <SensorIot x={384} y={TANAH - 54} skala={1.9} memancar={tahap.aktif === 1 || (statis && lewat(1))} />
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
    </div>
  );
}

function LabelStasiun({ tahap }) {
  return (
    <ol className="relative mt-4 h-[68px]">
      {STASIUN.map((s, i) => {
        const aktif = tahap.aktif === i;
        return (
          <li
            key={s.judul}
            className="absolute top-0 w-36 -translate-x-1/2 text-center sm:w-44"
            style={{ left: `${(TITIK_X[i] / LEBAR) * 100}%` }}
            aria-current={aktif ? 'step' : undefined}
          >
            <span
              className={`block text-sm font-medium leading-snug text-jp-primary sm:text-base underline-offset-4 transition-colors ${
                aktif ? 'underline decoration-jp-action decoration-2' : ''
              }`}
            >
              {s.judul}
            </span>
            <span className="mt-0.5 block text-xs leading-snug text-gray-600 sm:text-sm">{s.teks}</span>
          </li>
        );
      })}
    </ol>
  );
}

// Penunjuk kemajuan di bawah panel: lima titik tahap, garis terisi mengikuti butir.
function Kemajuan({ butir, tahap }) {
  return (
    <div className="shrink-0 border-t border-jp-hijau-garis/70 bg-jp-krem/85 px-6 py-3 backdrop-blur-sm sm:py-4">
      <div className="mx-auto flex max-w-3xl items-center gap-4">
        <ol className="flex flex-1 items-center" aria-hidden="true">
          {STASIUN.map((s, i) => (
            <li key={s.judul} className={`flex items-center ${i < STASIUN.length - 1 ? 'flex-1' : ''}`}>
              <span
                className={`size-3 shrink-0 rounded-full border-2 transition-colors duration-300 ${
                  tahap.lewat > i ? 'border-jp-action bg-jp-action' : 'border-jp-hijau-garis bg-white'
                }`}
              />
              {i < STASIUN.length - 1 && <IsiGaris butir={butir} i={i} />}
            </li>
          ))}
        </ol>
        <TombolJeda className="shrink-0" />
      </div>
      <p className="mt-1 text-center text-sm font-medium text-jp-hijau-tua">
        {tahap.lewat > 0 ? `${Math.min(tahap.lewat, STASIUN.length)}/5 · ${STASIUN[Math.min(tahap.lewat, STASIUN.length) - 1].judul}` : 'Mulai dari sawah'}
      </p>
    </div>
  );
}

function IsiGaris({ butir, i }) {
  const isi = useTransform(butir, (v) => Math.min(1, Math.max(0, (v - AMBANG_TITIK[i]) / (AMBANG_TITIK[i + 1] - AMBANG_TITIK[i]))));
  return (
    <span className="relative mx-1 h-0.5 flex-1 overflow-hidden rounded-full bg-jp-hijau-garis">
      <motion.span className="absolute inset-0 origin-left bg-jp-action" style={{ scaleX: isi }} />
    </span>
  );
}

function PanoramaStatis() {
  const butir = useMotionValue(1);
  const nol = useMotionValue(0);
  const tahap = stasiun(1, AMBANG_TITIK, JENDELA);
  return (
    <section id="perjalanan" aria-labelledby="judul-perjalanan" className="scroll-mt-24 py-20 sm:py-28">
      <div className="mx-auto mb-10 max-w-7xl px-6 text-center sm:mb-14 md:px-12">
        <h2 id="judul-perjalanan" className="mb-4 font-heading text-3xl font-bold text-gray-900 sm:text-4xl">
          {JUDUL}
        </h2>
        <p className="mx-auto max-w-2xl text-base leading-relaxed text-gray-600 sm:text-lg">{PENGANTAR}</p>
      </div>
      <div className="mx-auto max-w-7xl md:px-12">
        <p className="mb-2 px-6 text-sm font-medium text-jp-secondary md:hidden" aria-hidden="true">
          geser →
        </p>
        <div className="overflow-x-auto md:overflow-visible">
          <div className="w-[192vw] px-6 md:w-full md:px-0">
            <Lanskap tinggi={null} butir={butir} tahap={tahap} berjalan={false} sudahMasuk statis geserAwan={nol} geserBukit={nol} />
            <LabelStasiun tahap={tahap} />
          </div>
        </div>
      </div>
    </section>
  );
}
