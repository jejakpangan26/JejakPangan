import { lazy, Suspense, useCallback, useState } from 'react';
import { KUNCI_GOOGLE_MAPS } from '../../utils/peta';

// Kedua peta cukup besar, jadi diunduh hanya saat form petani dibuka. Bila
// berkasnya sendiri gagal diunduh (internet putus), form tetap harus bisa
// dipakai, sehingga kegagalan diganti keterangan, bukan galat halaman.
const muatOsm = () => import('./PemilihTitikOsm').catch(() => ({ default: PetaTidakTersedia }));
const PemilihTitikOsm = lazy(muatOsm);
const PemilihTitikGoogle = lazy(() => import('./PemilihTitikGoogle').catch(muatOsm));

// Diingat sampai halaman dimuat ulang, supaya form berikutnya tidak menunggu
// kegagalan yang sama.
let googleGagal = false;

// Google Maps bila kunci tersedia, OpenStreetMap bila tidak atau bila Google
// gagal. Titik disimpan di form, jadi tidak hilang saat peta berganti.
export default function PemilihTitik({ value, onChange }) {
  const [pakaiGoogle, setPakaiGoogle] = useState(() => Boolean(KUNCI_GOOGLE_MAPS) && !googleGagal);

  const beralihKeOsm = useCallback(() => {
    googleGagal = true;
    setPakaiGoogle(false);
  }, []);

  return (
    <>
      <Suspense fallback={<Kotak>Memuat peta...</Kotak>}>
        {pakaiGoogle ? (
          <PemilihTitikGoogle value={value} onChange={onChange} onGagal={beralihKeOsm} />
        ) : (
          <PemilihTitikOsm value={value} onChange={onChange} />
        )}
      </Suspense>
    </>
  );
}

function PetaTidakTersedia() {
  return (
    <Kotak>
      Peta gagal dimuat. Periksa koneksi internet.
    </Kotak>
  );
}

function Kotak({ children }) {
  return (
    <div className="h-64 sm:h-72 w-full px-4 rounded-lg border border-jp-hijau-garis bg-jp-hijau-muda flex items-center justify-center text-center text-sm text-jp-hijau-sekunder">
      {children}
    </div>
  );
}
