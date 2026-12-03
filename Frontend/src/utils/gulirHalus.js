// Gulir halus ke sebuah bagian halaman (permintaan Hans, 2026-11-29: tombol
// "Pelajari Cara Kerja" bergulir pelan, bukan melompat). scroll-behavior CSS
// terlalu cepat dan durasinya tidak bisa diatur, jadi dianimasikan sendiri.

export const DURASI_GULIR_MS = 1200;

// Pelan di awal dan akhir, cepat di tengah.
export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

// Posisi di tengah animasi: dari `awal` ke `tujuan` pada waktu `berlalu` ms.
export function posisiGulir(awal, tujuan, berlalu, durasi = DURASI_GULIR_MS) {
  const t = Math.min(1, Math.max(0, berlalu / durasi));
  return awal + (tujuan - awal) * easeInOutCubic(t);
}

let animasiAktif = null;

export function gulirKe(id, durasi = DURASI_GULIR_MS) {
  const el = document.getElementById(id);
  if (!el) return;

  // scroll-margin-top (scroll-mt-24) menjaga judul tidak tertutup navbar sticky.
  const jarakAtas = Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const tujuan = Math.max(0, el.getBoundingClientRect().top + window.scrollY - jarakAtas);
  const awal = window.scrollY;

  const fokuskan = () => {
    // Pengguna keyboard ikut pindah ke bagian itu, tanpa memicu gulir lagi.
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  };

  const kurangiGerak = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (kurangiGerak || Math.abs(tujuan - awal) < 2) {
    window.scrollTo(0, tujuan);
    fokuskan();
    return;
  }

  if (animasiAktif) animasiAktif.batal();

  let mulai = null;
  let frame = 0;
  // Pengguna menggulir sendiri di tengah animasi: animasi berhenti, tidak melawan.
  const batal = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('wheel', batal);
    window.removeEventListener('touchstart', batal);
    window.removeEventListener('keydown', batal);
    animasiAktif = null;
  };
  window.addEventListener('wheel', batal, { passive: true });
  window.addEventListener('touchstart', batal, { passive: true });
  window.addEventListener('keydown', batal);

  const langkah = (waktu) => {
    if (mulai === null) mulai = waktu;
    const berlalu = waktu - mulai;
    window.scrollTo(0, posisiGulir(awal, tujuan, berlalu, durasi));
    if (berlalu < durasi) {
      frame = requestAnimationFrame(langkah);
    } else {
      batal();
      fokuskan();
    }
  };
  frame = requestAnimationFrame(langkah);
  animasiAktif = { batal };
}
