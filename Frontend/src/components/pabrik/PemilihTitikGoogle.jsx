import { memo, useCallback, useEffect, useRef } from 'react';
import { APIProvider, Map, Marker, useMap } from '@vis.gl/react-google-maps';
import { KUNCI_GOOGLE_MAPS, WILAYAH_PILOT, keTitik } from '../../utils/peta';

const ZOOM_TITIK = 17;
const BATAS_MUAT_MS = 15_000;
// Di luar komponen supaya identitasnya tetap: APIProvider memuat ulang bila berubah.
const PUSTAKA = ['marker'];
const WADAH = 'h-64 sm:h-72 w-full';

// Pemilih titik di Google Maps (satelit dengan nama jalan dan desa). Ketuk peta
// untuk menaruh titik, seret penanda untuk menggeser. `onGagal` dipanggil bila
// Google tidak bisa dipakai: skrip gagal diunduh, terlalu lama, atau kunci
// ditolak. Tidak ada peristiwa untuk kuota habis.
export default function PemilihTitikGoogle({ value, onChange, onGagal }) {
  const onChangeRef = useRef(onChange);
  const onGagalRef = useRef(onGagal);
  const siapRef = useRef(false);

  useEffect(() => {
    onChangeRef.current = onChange;
    onGagalRef.current = onGagal;
  });

  const tandaiSiap = useCallback(() => {
    siapRef.current = true;
  }, []);
  const gagal = useCallback(() => onGagalRef.current?.(), []);
  const kirim = useCallback((titik) => onChangeRef.current(titik), []);

  useEffect(() => {
    // Nama fungsi ini ditentukan Google; dipanggil saat kunci ditolak. Paket
    // @vis.gl/react-google-maps tidak memasangnya.
    window.gm_authFailure = gagal;
    const timer = setTimeout(() => {
      if (!siapRef.current) gagal();
    }, BATAS_MUAT_MS);
    return () => {
      clearTimeout(timer);
      if (window.gm_authFailure === gagal) delete window.gm_authFailure;
    };
  }, [gagal]);

  return (
    <div
      role="application"
      aria-label="Peta satelit untuk menunjuk titik sawah"
      className={`isolate ${WADAH} rounded-md border border-jp-hijau-garis bg-jp-hijau-muda overflow-hidden`}
    >
      <APIProvider
        apiKey={KUNCI_GOOGLE_MAPS}
        libraries={PUSTAKA}
        language="id"
        region="ID"
        onLoad={tandaiSiap}
        onError={gagal}
      >
        <Peta lat={value?.lat ?? null} lng={value?.lng ?? null} onTitik={kirim} />
      </APIProvider>
    </div>
  );
}

// memo: <Marker> menulis ulang posisinya di setiap render, jadi render dari form
// (mis. nama desa selesai dicari) akan menarik balik penanda yang sedang diseret.
const Peta = memo(function Peta({ lat, lng, onTitik }) {
  const adaTitik = lat !== null && lng !== null;
  const terakhirDikirimRef = useRef(null);

  const pilih = (latLng) => {
    if (!latLng) return;
    const titik = keTitik(latLng);
    terakhirDikirimRef.current = titik;
    onTitik(titik);
  };

  return (
    <Map
      {...(adaTitik
        ? { defaultCenter: { lat, lng }, defaultZoom: ZOOM_TITIK }
        : { defaultBounds: WILAYAH_PILOT })}
      mapTypeId="hybrid"
      tilt={0}
      gestureHandling="greedy"
      clickableIcons={false}
      disableDefaultUI
      zoomControl
      fullscreenControl
      onClick={(e) => pilih(e.detail.latLng)}
    >
      <Pemusat lat={lat} lng={lng} terakhirDikirimRef={terakhirDikirimRef} />
      {adaTitik && (
        <Marker
          position={{ lat, lng }}
          draggable
          icon={{
            path: 0, // google.maps.SymbolPath.CIRCLE
            scale: 12,
            fillColor: '#243E1F',
            fillOpacity: 1,
            strokeColor: '#F8AD2D',
            strokeWeight: 4,
          }}
          onDragEnd={(e) => pilih(e.latLng?.toJSON())}
        />
      )}
    </Map>
  );
});

// Pusatkan hanya bila titik datang dari luar (data tersimpan), bukan dari
// ketukan atau seretan pengguna di peta ini.
function Pemusat({ lat, lng, terakhirDikirimRef }) {
  const map = useMap();
  useEffect(() => {
    if (!map || lat === null || lng === null) return;
    const sendiri = terakhirDikirimRef.current;
    if (sendiri?.lat === lat && sendiri?.lng === lng) return;
    map.moveCamera({ center: { lat, lng }, zoom: Math.max(map.getZoom() ?? 0, ZOOM_TITIK) });
  }, [map, lat, lng, terakhirDikirimRef]);
  return null;
}
