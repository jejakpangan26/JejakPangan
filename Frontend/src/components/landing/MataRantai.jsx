import { Check, ShieldCheck, Sprout, Truck } from 'lucide-react';
import TombolSegeraHadir from './TombolSegeraHadir';

// Dari Figma "02 · Landing Page": "Dirancang untuk setiap mata rantai" dan
// banner "Punya beras berlabel JejakPangan?".
const KARTU = [
  {
    Ikon: Sprout,
    judul: 'Petani & Penggilingan',
    teks: 'Form sederhana mobile-first, bisa dipakai di HP Android. Cetak QR sendiri, pantau status batch.',
    poin: ['Input batch < 2 menit', 'Notifikasi anomali sensor', 'Cetak label QR'],
    gaya: 'bg-jp-hijau-tua text-jp-krem',
    ikon: 'text-jp-amber',
    teksGaya: 'text-jp-krem/85',
  },
  {
    Ikon: Truck,
    judul: 'Distributor',
    teks: 'Scan QR sebelum menerima. Konfirmasi atau tolak batch dengan foto bukti yang tercatat on-chain.',
    poin: ['Verifikasi keaslian', 'Konfirmasi handoff', 'Catat penolakan'],
    gaya: 'bg-white border border-jp-hijau-garis text-gray-900',
    ikon: 'text-jp-hijau-tua',
    teksGaya: 'text-gray-800',
  },
  {
    Ikon: ShieldCheck,
    judul: 'Konsumen',
    teks: 'Tanpa akun, tanpa aplikasi. Cukup kamera HP untuk melihat asal, mutu & riwayat beras.',
    poin: ['Badge Verified Origin', 'Data mutu & sensor', 'Link PolygonScan'],
    gaya: 'bg-jp-amber-muda text-gray-900',
    ikon: 'text-jp-hijau-tua',
    teksGaya: 'text-gray-800',
  },
];

export default function MataRantai() {
  return (
    <section id="tentang" className="scroll-mt-24 bg-jp-krem px-6 py-20 sm:px-10 lg:py-24">
      <div className="mx-auto max-w-[1200px]">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-jp-amber-teks">Untuk siapa</p>
        <h2 className="mt-3 font-heading text-[32px] font-bold leading-tight tracking-[-0.03em] text-gray-900 sm:text-[36px]">
          Dirancang untuk setiap mata rantai
        </h2>

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {KARTU.map(({ Ikon, judul, teks, poin, gaya, ikon, teksGaya }) => (
            <article key={judul} className={`rounded-[20px] p-8 ${gaya}`}>
              <Ikon aria-hidden="true" className={`size-7 ${ikon}`} strokeWidth={1.75} />
              <h3 className="mt-5 font-heading text-2xl font-bold tracking-[-0.02em]">{judul}</h3>
              <p className={`mt-4 text-[15px] leading-[1.55] ${teksGaya}`}>{teks}</p>
              <ul className="mt-6 flex flex-col gap-3">
                {poin.map((p) => (
                  <li key={p} className="flex items-center gap-3 text-[15px] font-medium">
                    <Check aria-hidden="true" className="size-4 shrink-0 text-jp-amber" strokeWidth={2.5} />
                    {p}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="mt-24 flex flex-col items-start gap-6 rounded-3xl bg-jp-amber px-8 py-10 sm:px-14 sm:py-12 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-heading text-[28px] font-bold leading-tight tracking-[-0.03em] text-jp-hijau-tua sm:text-[32px]">
              Punya beras berlabel JejakPangan?
            </h2>
            <p className="mt-2 text-lg text-jp-hijau-tua">
              Arahkan kamera HP ke QR Code pada kemasan — tanpa unduh aplikasi.
            </p>
          </div>
          <TombolSegeraHadir className="shrink-0">Verifikasi Sekarang</TombolSegeraHadir>
        </div>
      </div>
    </section>
  );
}
