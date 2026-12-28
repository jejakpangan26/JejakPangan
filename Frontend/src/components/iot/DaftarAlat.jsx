import { useState } from 'react';
import Seksi, { JudulSeksi } from '../ui/Seksi';
import TandaStatus from '../ui/TandaStatus';
import { kelasTombol } from '../ui/kelas';
import { alatTampil, masalahAktif, relatif } from '../../utils/iotMonitor';

// Di atas jumlah ini daftar diringkas, supaya gambar alat tidak terdorong jauh
// ke bawah.
const MAKS_ALAT = 6;

const KOLOM = 'md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] md:items-baseline md:gap-4';

// Semua RiceGrader dalam satu daftar; memilih satu baris mengganti gambar dan
// hasil ukur di bawahnya. Tampil juga saat alatnya baru satu. Alat baru muncul
// sendiri setelah mengirim data pertamanya (Backend sentuhPerangkat).
// urut: hasil urutkanAlat().
export default function DaftarAlat({ urut, problems, terpilih, onPilih, now }) {
  const [semua, setSemua] = useState(false);
  const tampil = alatTampil(urut, terpilih, semua ? Infinity : MAKS_ALAT);

  return (
    <Seksi aria-labelledby="judul-daftar-alat">
      <JudulSeksi id="judul-daftar-alat" keterangan="RiceGrader baru muncul di sini setelah mengirim data pertamanya.">
        Daftar alat
      </JudulSeksi>

      {urut.length === 0 ? (
        <p className="text-sm text-jp-abu-teks">Belum ada alat terdaftar.</p>
      ) : (
        <>
          <div aria-hidden="true" className={`hidden border-t border-jp-hijau-garis px-3 py-2.5 text-xs font-medium text-jp-abu-teks ${KOLOM}`}>
            <span>Alat</span>
            <span>Status</span>
            <span>Data terakhir</span>
            <span>Batch</span>
            <span>Masalah</span>
          </div>
          <ul className="divide-y divide-jp-hijau-garis border-y border-jp-hijau-garis">
            {tampil.map(({ alat, status }) => (
              <li key={alat.deviceId}>
                <BarisAlat
                  alat={alat}
                  status={status}
                  jumlahMasalah={problems.filter((m) => m.deviceId === alat.deviceId && masalahAktif(m, now)).length}
                  aktif={alat.deviceId === terpilih}
                  onPilih={onPilih}
                  now={now}
                />
              </li>
            ))}
          </ul>
          {urut.length > MAKS_ALAT && (
            <button
              type="button"
              aria-expanded={semua}
              onClick={() => setSemua((v) => !v)}
              className={kelasTombol({ varian: 'kedua', ukuran: 'kecil', className: 'mt-3' })}
            >
              {semua ? 'Ringkas daftar' : `Tampilkan semua ${urut.length} alat`}
            </button>
          )}
        </>
      )}
    </Seksi>
  );
}

function BarisAlat({ alat, status, jumlahMasalah, aktif, onPilih, now }) {
  return (
    <button
      type="button"
      aria-pressed={aktif}
      onClick={() => onPilih(alat.deviceId)}
      className={`block min-h-[48px] w-full px-3 py-3 text-left text-sm text-jp-tinta transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-jp-amber ${KOLOM} ${
        aktif ? 'bg-jp-hijau-muda' : 'hover:bg-jp-putih'
      }`}
    >
      <span className="block min-w-0">
        <span className="block break-words font-bold">{alat.label || alat.deviceId}</span>
        {alat.label && <span className="block break-words text-xs text-jp-abu-teks">{alat.deviceId}</span>}
      </span>
      <span className="block">
        <TandaStatus nada={status.nada} label={status.label} />
      </span>
      <span className={alat.lastSeenAt ? 'block text-jp-abu-teks md:text-jp-tinta' : 'hidden text-jp-abu-teks md:block'}>
        <span className="md:hidden">Data terakhir </span>
        {alat.lastSeenAt ? relatif(alat.lastSeenAt, now) : '-'}
      </span>
      <span className={alat.activeBatch ? 'block text-jp-abu-teks md:text-jp-tinta' : 'hidden text-jp-abu-teks md:block'}>
        <span className="md:hidden">Mengukur batch </span>
        {alat.activeBatch ? `#${alat.activeBatch.tokenId}` : '-'}
      </span>
      <span className={jumlahMasalah ? 'block' : 'hidden text-jp-abu-teks md:block'}>
        {jumlahMasalah ? (
          <>
            {jumlahMasalah} <span className="md:hidden">masalah </span>belum ditangani
          </>
        ) : (
          '-'
        )}
      </span>
    </button>
  );
}
