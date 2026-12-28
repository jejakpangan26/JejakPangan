import { lazy, Suspense, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import TandaStatus from '../ui/TandaStatus';
import Seksi from '../ui/Seksi';
import TabSaring from '../ui/TabSaring';
import { bagianAwal, kembaranAlat, komponenAlat, ringkasanBagian, susunDaftarBagian, VARIAN_ALAT, varianSah } from '../../utils/kembaranAlat';
import { relatif, statusAlat } from '../../utils/iotMonitor';
import { formatNumber } from '../../utils/format';
import { TEKS, TITIK } from '../../utils/nadaKelas';

// JointJS (~400 KB) hanya diunduh saat halaman ini dibuka.
const DiagramAlat = lazy(() => import('./DiagramAlat'));

// Opsi rancangan yang terakhir dilihat, hanya untuk kenyamanan di browser ini.
const KUNCI_VARIAN = 'jp-varian-alat';
function bacaVarian() {
  try {
    return varianSah(localStorage.getItem(KUNCI_VARIAN));
  } catch {
    return varianSah(null);
  }
}
function simpanVarian(varian) {
  try {
    localStorage.setItem(KUNCI_VARIAN, varian);
  } catch {
    // Penyimpanan diblokir (mode privat): pilihan berlaku sampai halaman ditutup.
  }
}

// Kembaran visual satu alat: gambar alat yang warnanya mengikuti data, lalu
// daftar bagian (HTML, bisa dipakai keyboard dan pembaca layar) dan rincian
// bagian yang dipilih. Memilih di gambar dan di daftar saling sinkron.
// onLihatMasalah: menggulir ke "Perlu ditangani", satu-satunya tempat masalah
// dirinci (28 Desember 2026).
export default function PanelKembaran({ alat, problems, defs, now, generatedAt, stale, onLihatMasalah }) {
  const [varian, setVarian] = useState(bacaVarian);
  const kembaran = useMemo(
    () => kembaranAlat(alat, problems, defs, { now, generatedAt, stale, varian }),
    [alat, problems, defs, now, generatedAt, stale, varian]
  );
  const umum = statusAlat(alat, problems, now);
  const ringkas = ringkasanBagian(kembaran.bagian);
  // Sampai admin memilih sendiri, yang tersorot selalu bagian terburuk. Bagian
  // yang tidak ada di opsi lain (mis. separator) kembali ke pilihan bawaan.
  const [pilihan, setPilihan] = useState(null);
  const terpilih = pilihan && kembaran.bagian[pilihan] ? pilihan : bagianAwal(kembaran.bagian);
  const bagian = kembaran.bagian[terpilih];
  const gantiVarian = (v) => {
    setVarian(v);
    simpanVarian(v);
  };

  const fakta = [
    alat.lastSeenAt ? `Data terakhir ${relatif(alat.lastSeenAt, now)}` : 'Belum pernah mengirim data',
    kembaran.sampel?.butir ? `sampel ${formatNumber(kembaran.sampel.butir, 0)} butir` : null,
  ].filter(Boolean);

  return (
    <Seksi aria-labelledby="judul-kembaran">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="judul-kembaran" className="font-heading text-lg font-bold text-jp-tinta">
          {alat.label || alat.deviceId}
        </h2>
        <TandaStatus nada={umum.nada} label={umum.label} />
      </div>
      <p className="mt-0.5 text-sm text-jp-abu-teks">
        {fakta.join(', ')}
        {alat.activeBatch && (
          <>
            {', '}
            <Link to={`/admin/batch/${alat.activeBatch.batchId}`} className="text-jp-hijau-tua underline underline-offset-4">
              batch #{alat.activeBatch.tokenId} sedang digiling
            </Link>
          </>
        )}
      </p>
      <p className={`mt-1 text-sm font-medium ${TEKS[ringkas.nada]}`}>{ringkas.teks}</p>

      <div className="jp-kanvas-alat mt-4 border-y border-jp-hijau-garis px-1 py-2 sm:px-3 sm:py-4">
        <Suspense fallback={<div className="h-[560px] animate-pulse rounded-md bg-jp-hijau-muda/40 sm:h-[600px]" />}>
          <DiagramAlat key={varian} varian={varian} kembaran={kembaran} terpilih={terpilih} onPilih={setPilihan} />
        </Suspense>
      </div>

      <CaraMembaca varian={varian} onGantiVarian={gantiVarian} />

      <div className="mt-6 grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="font-heading font-bold text-jp-tinta">Bagian alat</h3>
          <DaftarBagian komponen={komponenAlat(varian)} bagian={kembaran.bagian} terpilih={terpilih} onPilih={setPilihan} />
        </div>

        {bagian && <RincianBagian bagian={bagian} now={now} onLihatMasalah={onLihatMasalah} />}
      </div>
    </Seksi>
  );
}

// Keterangan gambar, arti status, dan pilihan rancangan: dilipat supaya gambar
// dan daftar bagian langsung terlihat.
const ARTI_STATUS = [
  ['hijau', 'Normal', 'Alat mengirim data dalam 24 jam terakhir tanpa masalah.'],
  ['kuning', 'Perlu dicek', 'Ada kejanggalan, misalnya mutu di luar batas atau hasil terlambat. Alatnya kemungkinan sehat.'],
  ['merah', 'Bermasalah', 'Angka tidak masuk akal, data tidak bisa dibaca, atau alat berhenti mengirim data saat batch digiling.'],
  ['abu', 'Menunggu hasil', 'Batch sedang digiling dan sampelnya belum diperiksa.'],
  ['abu', 'Tidak ada kabar', 'Tidak ada data lebih dari sehari. Wajar bila pabrik tidak beroperasi.'],
  ['abu', 'Belum pernah terhubung', 'Alat belum pernah mengirim data ke JejakPangan.'],
  ['abu', 'Tidak dipantau', 'Bagian ini tidak mengirim data, jadi kondisinya hanya bisa dicek langsung di pabrik.'],
];

function CaraMembaca({ varian, onGantiVarian }) {
  return (
    <details className="border-b border-jp-hijau-garis text-sm">
      <summary className="flex min-h-[44px] cursor-pointer items-center font-medium text-jp-hijau-tua underline underline-offset-4">Cara membaca gambar</summary>
      <div className="grid gap-x-10 gap-y-6 pb-5 pt-2 lg:grid-cols-2">
        <dl className="flex flex-col gap-2">
          {ARTI_STATUS.map(([nada, label, arti]) => (
            <div key={label} className="grid gap-x-3 sm:grid-cols-[12rem_minmax(0,1fr)]">
              <dt>
                <TandaStatus nada={nada} label={label} />
              </dt>
              <dd className="text-jp-abu-teks">{arti}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-6">
          <Garis />
          <PilihVarian varian={varian} onGanti={onGantiVarian} />
        </div>
      </div>
    </details>
  );
}

// Dua opsi rancangan dari tim IoT yang belum diputuskan. Status dari data sama
// untuk keduanya; yang berbeda hanya bagian mekanis yang digambar.
function PilihVarian({ varian, onGanti }) {
  const nama = useId();
  const v = VARIAN_ALAT[varian];
  return (
    <fieldset>
      <legend className="font-bold text-jp-tinta">Rancangan alat yang digambar</legend>
      <div className="flex flex-wrap gap-x-6">
        {Object.entries(VARIAN_ALAT).map(([id, opsi]) => (
          <label key={id} className="flex min-h-[44px] cursor-pointer items-center gap-2 text-jp-tinta">
            <input type="radio" name={nama} value={id} checked={varian === id} onChange={() => onGanti(id)} className="size-4 accent-jp-hijau-tua" />
            {opsi.label}
          </label>
        ))}
      </div>
      <p className="text-jp-abu-teks">
        {v.ringkas} Ukuran {v.ukuran}. Rancangan final belum diputuskan tim IoT.
      </p>
    </fieldset>
  );
}

function RincianBagian({ bagian: b, now, onLihatMasalah }) {
  return (
    <div className="min-w-0 text-sm text-jp-tinta" aria-live="polite">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-heading font-bold text-jp-tinta">
          {b.nama}
          {b.namaTeknis && <span className="font-body text-sm font-normal text-jp-abu-teks"> ({b.namaTeknis})</span>}
        </h3>
        <TandaStatus nada={b.nada} label={b.label} />
      </div>

      <p className="mt-2">{b.alasan}</p>
      {b.masalah.length > 0 && (
        <button type="button" onClick={onLihatMasalah} className="min-h-[44px] font-bold text-jp-hijau-tua underline underline-offset-4">
          Lihat di Perlu ditangani
        </button>
      )}

      {b.nilai.length > 0 && (
        <dl className="mt-2 divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">
          {b.nilai.map((n) => (
            <div key={n.key} className="flex items-baseline justify-between gap-3 py-2.5">
              <dt>{n.label}</dt>
              <dd className="text-right">
                <span className="font-bold tabular-nums">{n.teks}</span>{' '}
                <span className={n.nada === 'hijau' ? 'text-jp-abu-teks' : TEKS[n.nada]}>{n.keterangan}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {b.nilai.length > 0 && b.waktuNilai && <p className="mt-1 text-xs text-jp-abu-teks">Diukur {relatif(b.waktuNilai, now)}</p>}

      <p className="mt-3 text-jp-abu-teks">{b.peran}</p>
    </div>
  );
}

// Arti garis di gambar.
function Garis() {
  const garis = [
    ['Aliran data', <line key="a" x1="2" y1="6" x2="30" y2="6" stroke="var(--color-jp-hijau-tua)" strokeWidth="2.5" />],
    ['Perintah ke motor', <line key="b" x1="2" y1="6" x2="30" y2="6" stroke="var(--color-jp-hijau-sekunder)" strokeWidth="2" strokeDasharray="7 5" />],
    ['Daya listrik', <line key="c" x1="2" y1="6" x2="30" y2="6" stroke="var(--color-jp-hijau-nonaktif)" strokeWidth="1.75" />],
    ['Aliran sampel beras', <line key="d" x1="4" y1="6" x2="30" y2="6" stroke="var(--color-jp-amber)" strokeWidth="4.5" strokeLinecap="round" strokeDasharray="0.1 9" />],
  ];
  return (
    <div>
      <p className="font-bold text-jp-tinta">Garis di gambar</p>
      <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1.5 text-jp-tinta">
        {garis.map(([label, svg]) => (
          <li key={label} className="inline-flex items-center gap-2">
            <svg width="32" height="12" aria-hidden="true">
              {svg}
            </svg>
            {label}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-jp-abu-teks">
        Garis data bergerak bila ada data dalam 10 menit terakhir, dan menjadi merah putus-putus bila jalurnya terganggu.
      </p>
    </div>
  );
}

// Laporan QA, QA-03: daftar satu kolom yang ringkas, diurutkan dari yang
// paling mendesak, dengan filter per status. Bagian "Tidak dipantau" digabung
// menjadi satu baris yang bisa dibuka, karena kondisinya memang tidak dikirim
// alat. Tanpa kotak scroll di dalam halaman.
function DaftarBagian({ komponen, bagian, terpilih, onPilih }) {
  const [filter, setFilter] = useState('semua');
  const [lihatTidakDipantau, setLihatTidakDipantau] = useState(false);
  const { utama, tidakDipantau } = susunDaftarBagian(komponen, bagian);

  // Pilihan saringan: satu per label status yang ada, urut sesuai urgensi.
  const chip = [];
  for (const k of [...utama, ...tidakDipantau]) {
    const label = bagian[k.id].label;
    const ada = chip.find((c) => c.label === label);
    if (ada) ada.jumlah += 1;
    else chip.push({ label, nada: bagian[k.id].nada, jumlah: 1 });
  }
  const sesuai = (k) => filter === 'semua' || bagian[k.id].label === filter;
  const daftarUtama = utama.filter(sesuai);
  const gabungTidakDipantau = filter === 'semua' && tidakDipantau.length > 0;
  const daftarTidakDipantau = filter === 'semua' ? (lihatTidakDipantau ? tidakDipantau : []) : tidakDipantau.filter(sesuai);

  const baris = (k) => {
    const b = bagian[k.id];
    const aktif = k.id === terpilih;
    return (
      <li key={k.id}>
        <button
          type="button"
          onClick={() => onPilih(k.id)}
          aria-pressed={aktif}
          className={`flex w-full min-h-[44px] items-center gap-2 px-2 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-jp-amber ${
            aktif ? 'bg-jp-hijau-muda' : 'hover:bg-jp-putih'
          }`}
        >
          <span className={`size-2.5 shrink-0 rounded-full ${TITIK[b.nada]}`} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm text-jp-tinta">{k.nama}</span>
          <span className="shrink-0 text-sm text-jp-abu-teks">{b.label}</span>
        </button>
      </li>
    );
  };

  return (
    <div>
      <TabSaring
        label="Saring bagian menurut status"
        pilihan={[{ value: 'semua', label: 'Semua', jumlah: komponen.length }, ...chip.map((c) => ({ value: c.label, label: c.label, jumlah: c.jumlah }))]}
        nilai={filter}
        onPilih={setFilter}
      />

      <ul className="divide-y divide-jp-hijau-garis border-b border-jp-hijau-garis">
        {daftarUtama.map(baris)}
        {gabungTidakDipantau && (
          <li>
            <button
              type="button"
              aria-expanded={lihatTidakDipantau}
              onClick={() => setLihatTidakDipantau((v) => !v)}
              className="flex w-full min-h-[44px] items-center gap-2 px-2 py-2 text-left text-sm text-jp-abu-teks hover:bg-jp-putih"
            >
              <ChevronRight aria-hidden="true" className={`size-4 shrink-0 transition-transform ${lihatTidakDipantau ? 'rotate-90' : ''}`} />
              {tidakDipantau.length} bagian tidak dipantau
            </button>
          </li>
        )}
        {daftarTidakDipantau.map(baris)}
      </ul>
    </div>
  );
}
