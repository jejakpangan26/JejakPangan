import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { WILAYAH_PILOT, keTitik } from '../../utils/peta';

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const BATAS_AWAL = [
  [WILAYAH_PILOT.south, WILAYAH_PILOT.west],
  [WILAYAH_PILOT.north, WILAYAH_PILOT.east],
];
const ZOOM_TITIK = 16;

const ikonTitik = L.divIcon({
  className: '',
  html: '<span class="block w-6 h-6 rounded-full bg-jp-hijau-tua border-4 border-jp-amber"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

// Pemilih titik di peta (Leaflet + tile OpenStreetMap). Ketuk peta untuk
// menaruh titik, seret penanda untuk menggeser. `onChange` dipanggil hanya
// untuk perubahan dari tangan pengguna, bukan saat `value` berubah dari luar.
export default function PemilihTitikOsm({ value, onChange }) {
  const wadahRef = useRef(null);
  const petaRef = useRef(null);
  const penandaRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const terakhirDikirimRef = useRef(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    const peta = L.map(wadahRef.current, { worldCopyJump: true }).fitBounds(BATAS_AWAL);
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(peta);

    peta.on('click', (e) => {
      const titik = keTitik(e.latlng.wrap());
      terakhirDikirimRef.current = titik;
      onChangeRef.current(titik);
    });

    petaRef.current = peta;
    return () => {
      peta.remove();
      petaRef.current = null;
      penandaRef.current = null;
    };
  }, []);

  const lat = value?.lat ?? null;
  const lng = value?.lng ?? null;

  useEffect(() => {
    const peta = petaRef.current;
    if (!peta) return;

    if (lat === null || lng === null) {
      penandaRef.current?.remove();
      penandaRef.current = null;
      terakhirDikirimRef.current = null;
      return;
    }

    if (penandaRef.current) {
      penandaRef.current.setLatLng([lat, lng]);
    } else {
      const penanda = L.marker([lat, lng], { icon: ikonTitik, draggable: true, keyboard: false });
      penanda.on('dragend', () => {
        const titik = keTitik(penanda.getLatLng().wrap());
        terakhirDikirimRef.current = titik;
        onChangeRef.current(titik);
      });
      penanda.addTo(peta);
      penandaRef.current = penanda;
    }

    // Pusatkan hanya bila titik datang dari luar (data tersimpan), bukan dari
    // ketukan atau seretan pengguna di peta ini.
    const sendiri = terakhirDikirimRef.current;
    const dariPengguna = sendiri && sendiri.lat === lat && sendiri.lng === lng;
    if (!dariPengguna) peta.setView([lat, lng], Math.max(peta.getZoom(), ZOOM_TITIK));
  }, [lat, lng]);

  return (
    <div
      ref={wadahRef}
      role="application"
      aria-label="Peta untuk menunjuk titik sawah"
      className="isolate h-64 sm:h-72 w-full rounded-md border border-jp-hijau-garis overflow-hidden"
    />
  );
}
