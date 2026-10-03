import { useEffect, useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import api from '../services/api';

// Kartu lokasi sawah: peta kecil (embed OpenStreetMap, tanpa API key), nama
// wilayah dari GET /geo/wilayah, dan koordinat mentah. Seluruh area peta adalah
// tautan ke Google Maps di titik yang sama -- di HP langsung membuka aplikasi
// Google Maps.
export default function LokasiSawah({ lat, lng, caption }) {
  const key = `${lat},${lng}`;
  // Hasil disimpan bersama kunci koordinatnya: status "memuat" diturunkan dari
  // kunci yang belum cocok, bukan setState sinkron di badan effect.
  const [hasil, setHasil] = useState({ key: null, wilayah: null, gagal: false });

  useEffect(() => {
    let aktif = true;
    api
      .get('/geo/wilayah', { params: { lat, lng } })
      .then((response) => {
        if (aktif) setHasil({ key, wilayah: response.data?.data ?? null, gagal: false });
      })
      .catch(() => {
        if (aktif) setHasil({ key, wilayah: null, gagal: true });
      });
    return () => {
      aktif = false;
    };
  }, [key, lat, lng]);

  const memuat = hasil.key !== key;
  const wilayah = memuat ? null : hasil.wilayah;

  // Kotak ~650 m ke tiap sisi: sawah dan desa sekitarnya masih terbaca.
  const d = 0.006;
  const bbox = [lng - d, lat - d, lng + d, lat + d].join(',');
  const petaUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  const nilai = (v) => (memuat ? 'Memuat...' : v || '-');

  return (
    <div className="rounded-lg border border-jp-hijau-garis bg-jp-hijau-muda overflow-hidden">
      <div className="relative h-44 sm:h-52 bg-jp-hijau-garis">
        <iframe
          title="Peta lokasi sawah"
          src={petaUrl}
          loading="lazy"
          tabIndex={-1}
          className="w-full h-full border-0 pointer-events-none"
        />
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Buka lokasi sawah di Google Maps"
          className="absolute inset-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-jp-amber"
        >
          {/* Pojok kanan atas: pojok kanan bawah dipakai atribusi OpenStreetMap. */}
          <span className="absolute top-2 right-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-jp-krem text-jp-hijau-tua text-xs font-medium shadow-sm group-hover:bg-jp-amber transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
            Buka di Google Maps
          </span>
        </a>
      </div>

      <div className="p-3 text-sm text-jp-hijau-tua">
        {caption && (
          <p className="flex items-center gap-1.5 text-xs text-jp-hijau-sekunder mb-2">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            {caption}
          </p>
        )}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2">
          <Baris label="Kab/Kota" value={nilai(wilayah?.kabKota)} />
          <Baris label="Kecamatan" value={nilai(wilayah?.kecamatan)} />
          <Baris label="Kel/Desa" value={nilai(wilayah?.kelDesa)} />
          <Baris label="Koordinat" value={`${lat}, ${lng}`} />
        </dl>
        {!memuat && hasil.gagal && (
          <p className="text-xs text-jp-hijau-sekunder mt-2">
            Nama wilayah belum bisa dimuat. Peta dan koordinat tetap bisa dipakai.
          </p>
        )}
        {wilayah?.sumber === 'osm' && (
          <p className="text-xs text-jp-hijau-sekunder mt-2">
            Nama wilayah dari OpenStreetMap, bisa kurang tepat. Cek di peta bila ragu.
          </p>
        )}
      </div>
    </div>
  );
}

function Baris({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-jp-hijau-sekunder">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  );
}
