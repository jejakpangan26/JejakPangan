import { lazy, Suspense, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Cpu, Package, ScanLine } from 'lucide-react';
import PilStatus from './PilStatus';
import { bagianAwal, kembaranAlat, komponenAlat, ringkasanBagian, VARIAN_ALAT, varianSah } from '../../utils/kembaranAlat';
import { jenisMasalah, relatif, rincianMasalah, statusAlat } from '../../utils/iotMonitor';
import { formatNumber } from '../../utils/format';
import { KOTAK, TEKS, TITIK } from '../../utils/nadaKelas';

// JointJS (~400 KB) hanya diunduh saat halaman ini dibuka.
const DiagramAlat = lazy(() => import('./DiagramAlat'));

const JENIS_LABEL = { mesin: 'Bagian mesin', sensor: 'Sensor', kendali: 'Pengendali', listrik: 'Kelistrikan', jaringan: 'Jalur data' };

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
export default function PanelKembaran({ alat, problems, defs, now, generatedAt, stale }) {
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

  return (
    <section className="rounded-2xl border border-jp-hijau-garis bg-white overflow-hidden" aria-labelledby="judul-kembaran">
      <div className="p-4 sm:p-5 flex flex-col gap-3 border-b border-jp-hijau-garis">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-jp-hijau-sekunder">Kembaran alat</p>
            <h2 id="judul-kembaran" className="font-heading font-bold text-lg sm:text-xl text-jp-hijau-tua flex items-center gap-2">
              <Cpu className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="truncate">{alat.label || 'RiceGrader'}</span>
            </h2>
            <p className="text-xs text-jp-hijau-sekunder">
              {alat.deviceId} · {alat.isMillDevice ? 'alat di mesin giling' : 'alat lain'}
            </p>
          </div>
          <PilStatus nada={umum.nada} label={umum.label} />
        </div>

        <p className={`flex items-start gap-2 text-sm font-medium ${TEKS[ringkas.nada]}`}>
          <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${TITIK[ringkas.nada]}`} aria-hidden="true" />
          {ringkas.teks}
        </p>

        <ul className="flex flex-wrap gap-2 text-xs text-jp-hijau-tua">
          <Fakta ikon={Clock}>{alat.lastSeenAt ? `Data terakhir ${relatif(alat.lastSeenAt, now)}` : 'Belum pernah mengirim data'}</Fakta>
          <Fakta ikon={Package}>
            {alat.activeBatch ? (
              <Link to={`/dashboard/batch/${alat.activeBatch.batchId}`} className="underline">
                Batch #{alat.activeBatch.tokenId} sedang digiling
              </Link>
            ) : (
              'Tidak ada batch digiling'
            )}
          </Fakta>
          {kembaran.sampel?.butir ? <Fakta ikon={ScanLine}>Sampel terakhir {formatNumber(kembaran.sampel.butir, 0)} butir</Fakta> : null}
        </ul>
      </div>

      <PilihVarian varian={varian} onGanti={gantiVarian} />

      <div className="jp-kanvas-alat px-1 py-2 sm:px-3 sm:py-4">
        <Suspense fallback={<div className="h-[560px] sm:h-[600px] animate-pulse rounded-xl bg-jp-hijau-muda/40" />}>
          <DiagramAlat key={varian} varian={varian} kembaran={kembaran} terpilih={terpilih} onPilih={setPilihan} />
        </Suspense>
      </div>

      <Legenda />

      <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] border-t border-jp-hijau-garis">
        <div>
          <h3 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">Bagian alat</h3>
          <p className="text-xs text-jp-hijau-sekunder mb-2">Pilih bagian di gambar atau di daftar ini untuk melihat rinciannya.</p>
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2">
            {komponenAlat(varian).map((k) => {
              const b = kembaran.bagian[k.id];
              const aktif = k.id === terpilih;
              return (
                <li key={k.id}>
                  <button
                    type="button"
                    onClick={() => setPilihan(k.id)}
                    aria-pressed={aktif}
                    className={`w-full min-h-[48px] text-left rounded-lg border px-3 py-2 transition-colors ${
                      aktif ? 'border-jp-amber bg-jp-amber-muda ring-1 ring-jp-amber' : 'border-jp-hijau-garis bg-jp-krem hover:border-jp-hijau-tua'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-jp-hijau-tua">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${TITIK[b.nada]}`} aria-hidden="true" />
                      <span className="truncate">{k.nama}</span>
                    </span>
                    <span className="block pl-[18px] text-[11px] text-jp-hijau-sekunder">{b.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {bagian && <RincianBagian bagian={bagian} defs={defs} now={now} />}
      </div>
    </section>
  );
}

// Dua opsi rancangan dari tim IoT yang belum diputuskan. Status dari data sama
// untuk keduanya; yang berbeda hanya bagian mekanis yang digambar.
function PilihVarian({ varian, onGanti }) {
  const nama = useId();
  const v = VARIAN_ALAT[varian];
  return (
    <fieldset className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 border-b border-jp-hijau-garis">
      <legend className="sr-only">Rancangan alat</legend>
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-xs font-bold uppercase tracking-wide text-jp-hijau-sekunder" aria-hidden="true">
          Rancangan
        </span>
        <div className="inline-flex rounded-lg border border-jp-hijau-garis bg-jp-krem p-0.5">
          {Object.entries(VARIAN_ALAT).map(([id, opsi]) => (
            <label key={id} className="relative">
              <input type="radio" name={nama} value={id} checked={varian === id} onChange={() => onGanti(id)} className="peer sr-only" />
              <span className="flex items-center min-h-[40px] px-3 rounded-md text-sm font-medium cursor-pointer text-jp-hijau-sekunder transition-colors hover:text-jp-hijau-tua peer-checked:bg-jp-hijau-tua peer-checked:text-jp-krem peer-focus-visible:ring-2 peer-focus-visible:ring-jp-amber">
                {opsi.label}
              </span>
            </label>
          ))}
        </div>
      </div>
      <p className="text-xs text-jp-hijau-sekunder">
        {v.ringkas} Ukuran {v.ukuran}. Opsi final belum diputuskan tim IoT; status dari data sama untuk kedua opsi.
      </p>
    </fieldset>
  );
}

function Fakta({ ikon: Ikon, children }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-full border border-jp-hijau-garis bg-jp-krem px-2.5 py-1">
      <Ikon className="w-3.5 h-3.5 text-jp-hijau-sekunder" aria-hidden="true" />
      {children}
    </li>
  );
}

function RincianBagian({ bagian: b, defs, now }) {
  return (
    <div className={`rounded-xl border p-4 flex flex-col gap-3 ${KOTAK[b.nada]}`} aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-jp-hijau-sekunder">{JENIS_LABEL[b.jenis]}</p>
          <h3 className="font-heading font-bold text-lg text-jp-hijau-tua">{b.nama}</h3>
          {b.namaTeknis && <p className="text-xs text-jp-hijau-sekunder">{b.namaTeknis}</p>}
        </div>
        <PilStatus nada={b.nada} label={b.label} />
      </div>

      <p className="text-sm text-jp-hijau-tua">{b.alasan}</p>

      {b.nilai.length > 0 && b.waktuNilai && (
        <p className="-mb-2 text-xs text-jp-hijau-sekunder">Hasil terakhir yang dipakai, diukur {relatif(b.waktuNilai, now)}:</p>
      )}
      {b.nilai.length > 0 && (
        <dl className="rounded-lg bg-white/70 border border-jp-hijau-garis divide-y divide-jp-hijau-garis">
          {b.nilai.map((n) => (
            <div key={n.key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <dt className="text-jp-hijau-sekunder">{n.label}</dt>
              <dd className="flex items-center gap-2 text-right">
                <span className="font-bold text-jp-hijau-tua tabular-nums">{n.teks}</span>
                <span className={`inline-flex items-center gap-1 text-xs ${TEKS[n.nada]}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${TITIK[n.nada]}`} aria-hidden="true" />
                  {n.keterangan}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      {b.masalah.length > 0 && (
        <ul className="flex flex-col gap-2">
          {b.masalah.map((m) => {
            const jenis = jenisMasalah(m);
            const rincian = rincianMasalah(m, defs);
            return (
              <li key={m.id} className="rounded-lg bg-white/70 border border-jp-hijau-garis p-3 text-sm text-jp-hijau-tua">
                <p className="font-bold">{jenis.judul}</p>
                <p className="text-xs text-jp-hijau-sekunder">{relatif(m.at, now)}</p>
                {rincian.length > 0 && (
                  <ul className="mt-1 list-disc pl-4">
                    {rincian.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-1">
                  <span className="font-medium">Yang perlu dilakukan: </span>
                  {jenis.tindakan}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-sm text-jp-hijau-tua">
        <span className="font-medium">Fungsinya: </span>
        {b.peran}
      </p>
    </div>
  );
}

// Arti garis dan lencana di gambar. Ikon lencana sama dengan di diagram.
function Legenda() {
  const garis = [
    ['Aliran data', <line key="a" x1="2" y1="6" x2="30" y2="6" stroke="var(--color-jp-hijau-tua)" strokeWidth="2.5" />],
    ['Perintah ke motor', <line key="b" x1="2" y1="6" x2="30" y2="6" stroke="var(--color-jp-hijau-sekunder)" strokeWidth="2" strokeDasharray="7 5" />],
    ['Daya listrik', <line key="c" x1="2" y1="6" x2="30" y2="6" stroke="var(--color-jp-hijau-nonaktif)" strokeWidth="1.75" />],
    ['Aliran sampel beras', <line key="d" x1="4" y1="6" x2="30" y2="6" stroke="var(--color-jp-amber)" strokeWidth="4.5" strokeLinecap="round" strokeDasharray="0.1 9" />],
  ];
  const lencana = [
    ['hijau', 'Normal'],
    ['kuning', 'Perlu dicek'],
    ['merah', 'Bermasalah'],
    ['abu', 'Tidak dipantau / belum ada data'],
  ];
  return (
    <div className="px-4 sm:px-5 pb-4 flex flex-col gap-2 text-xs text-jp-hijau-sekunder">
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        {garis.map(([label, svg]) => (
          <li key={label} className="inline-flex items-center gap-2">
            <svg width="32" height="12" aria-hidden="true">
              {svg}
            </svg>
            {label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
        {lencana.map(([nada, label]) => (
          <li key={nada} className="inline-flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${TITIK[nada]}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      <p>
        Garis data bergerak bila ada data dalam 10 menit terakhir; merah putus-putus bila jalurnya terganggu. Bagian bergaris putus-putus tidak
        mengirim data, jadi kondisinya hanya bisa dicek langsung di pabrik.
      </p>
    </div>
  );
}
