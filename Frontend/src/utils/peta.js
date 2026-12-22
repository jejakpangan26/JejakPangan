// Dipakai pemilih titik (form petani) dan peta kecil (Batch Baru). Tanpa kunci,
// keduanya memakai OpenStreetMap.
export const KUNCI_GOOGLE_MAPS = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();

// Pandangan awal bila petani belum punya titik: wilayah pilot
// (Gresik, Sidoarjo, Madura).
export const WILAYAH_PILOT = { south: -7.6, west: 112.35, north: -6.85, east: 114.0 };

// 6 desimal, sekitar 10 cm.
const bulatkan = (n) => Math.round(n * 1e6) / 1e6;
export const keTitik = ({ lat, lng }) => ({ lat: bulatkan(lat), lng: bulatkan(lng) });

export function urlPetaKecil(lat, lng, kunci = KUNCI_GOOGLE_MAPS) {
  if (kunci) {
    // Maps Embed API: gratis tanpa batas pemuatan.
    const params = new URLSearchParams({
      key: kunci,
      q: `${lat},${lng}`,
      zoom: '17',
      maptype: 'satellite',
      language: 'id',
      region: 'ID',
    });
    return `https://www.google.com/maps/embed/v1/place?${params}`;
  }
  // Kotak ~650 m ke tiap sisi: sawah dan desa sekitarnya masih terbaca.
  const d = 0.006;
  const bbox = [lng - d, lat - d, lng + d, lat + d].join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
}

export const urlBukaGoogleMaps = (lat, lng) =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
