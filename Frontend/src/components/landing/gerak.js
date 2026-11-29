export function babAktif(progres, jumlahBab) {
  const p = Math.min(Math.max(progres, 0), 1);
  return Math.min(Math.floor(p * jumlahBab), jumlahBab - 1);
}

// Titik i aktif selama progres di (ambang[i] - jendela, ambang[i] + jendela];
// begitu jendela itu dimasuki, titik terhitung sudah dilewati di putaran ini.
export function stasiun(progres, ambang, jendela) {
  let lewat = 0;
  let aktif = -1;
  ambang.forEach((a, i) => {
    if (progres > a - jendela) lewat = i + 1;
    if (aktif === -1 && progres > a - jendela && progres <= a + jendela) aktif = i;
  });
  return { lewat, aktif };
}

// Sticky + scroll-scrub tersendat di perangkat sentuh (address bar berubah
// tinggi saat scroll), jadi hanya dipakai di layar lebar dengan mouse.
export function modeBab({ lebar, pointerKasar, kurangiGerak }) {
  return lebar >= 768 && !pointerKasar && !kurangiGerak ? 'sticky' : 'tumpuk';
}

// ── Panorama "Dari sawah sampai ke piring Anda": gulir horizontal ─────────
// Trek = [pengantar] [panorama] [penutup], digeser ke kiri sesuai gulir
// vertikal biasa (scroll tidak dibajak: tidak ada wheel listener, tidak ada
// snap paksa). Panel menempel (sticky) setinggi layar selama trek bergeser.

export const PANORAMA = {
  rasio: 1600 / 410, // viewBox panorama setelah langit atas dipotong
  tinggiLabel: 84, // baris nama tahap di bawah gambar
  svgMin: 200,
  svgMaks: 520,
  celah: 48,
  tepi: 24,
  jalurAwal: 96, // titik awal dan akhir jalur butir (koordinat viewBox)
  jalurAkhir: 1504,
  lebarViewBox: 1600,
};

// Ukuran trek untuk jendela selebar `lebar` dan setinggi `tinggi` (px).
// `jarak` = berapa px trek harus bergeser = berapa px gulir yang dibutuhkan.
export function ukurPanorama({ lebar, tinggi }) {
  const P = PANORAMA;
  const tinggiSvg = Math.round(Math.min(P.svgMaks, Math.max(P.svgMin, tinggi - P.tinggiLabel)));
  const lebarSvg = Math.round(tinggiSvg * P.rasio);
  const lebarIntro = Math.round(Math.min(500, lebar * 0.84));
  const lebarOutro = Math.round(Math.min(420, lebar * 0.8));
  const awalPanorama = P.tepi + lebarIntro + P.celah;
  const lebarTrek = awalPanorama + lebarSvg + P.celah + lebarOutro + P.tepi;
  return { lebar, tinggiSvg, lebarSvg, lebarIntro, lebarOutro, awalPanorama, lebarTrek, jarak: Math.max(0, lebarTrek - lebar) };
}

// Progres gulir bagian (0..1) selama panelnya menempel. atasBagian = top
// bagian di layar, atasPanel = posisi top sticky (tinggi navbar).
export function progresGulir({ atasBagian, atasPanel, tinggiBagian, tinggiPanel }) {
  const jalan = tinggiBagian - tinggiPanel;
  if (jalan <= 0) return 0;
  return Math.min(1, Math.max(0, (atasPanel - atasBagian) / jalan));
}

// Bagian panorama (0 = tepi kiri, 1 = tepi kanan) yang ada di tengah layar.
function lokalTengah(p, u) {
  return (p * u.jarak + u.lebar / 2 - u.awalPanorama) / u.lebarSvg;
}

function butirTengah(p, u) {
  const P = PANORAMA;
  const x = lokalTengah(p, u) * P.lebarViewBox;
  return Math.min(1, Math.max(0, (x - P.jalurAwal) / (P.jalurAkhir - P.jalurAwal)));
}

// Posisi trek dan lapis parallax untuk progres `p`. Butir mengikuti tengah
// layar selama panorama lewat, lalu dinormalkan supaya tepat 0 di awal gulir
// dan 1 di akhir (di layar lebar, tengah layar tidak sempat mencapai ujung
// jalur). `lokal` tidak dibatasi, dipakai untuk menggeser lapis jauh.
export function posisiPanorama(p, u) {
  const awal = butirTengah(0, u);
  const akhir = butirTengah(1, u);
  const mentah = butirTengah(p, u);
  const butir = akhir > awal ? Math.min(1, Math.max(0, (mentah - awal) / (akhir - awal))) : mentah;
  return { x: -p * u.jarak, butir, lokal: lokalTengah(p, u) };
}
