import { describe, it, expect } from 'vitest';
import { babAktif, modeBab, PANORAMA, posisiPanorama, progresGulir, stasiun, ukurPanorama } from './gerak';

describe('panorama gulir horizontal', () => {
  it('trek lebih lebar dari layar, di HP maupun desktop', () => {
    const hp = ukurPanorama({ lebar: 390, tinggi: 560 });
    expect(hp.tinggiSvg).toBe(476);
    expect(hp.lebarSvg).toBe(Math.round(476 * PANORAMA.rasio));
    expect(hp.lebarIntro).toBe(328);
    expect(hp.jarak).toBeGreaterThan(1800);

    const laptop = ukurPanorama({ lebar: 1440, tinggi: 700 });
    expect(laptop.tinggiSvg).toBe(PANORAMA.svgMaks);
    expect(laptop.jarak).toBe(laptop.lebarTrek - 1440);
    expect(laptop.jarak).toBeGreaterThan(1000);
  });

  it('layar sangat lebar dan pendek: trek muat, jarak nol', () => {
    expect(ukurPanorama({ lebar: 4000, tinggi: 400 }).jarak).toBe(0);
  });

  it('progres gulir hanya berjalan selama panel menempel', () => {
    const dasar = { atasPanel: 88, tinggiBagian: 2800, tinggiPanel: 800 };
    expect(progresGulir({ ...dasar, atasBagian: 300 })).toBe(0);
    expect(progresGulir({ ...dasar, atasBagian: 88 })).toBe(0);
    expect(progresGulir({ ...dasar, atasBagian: 88 - 1000 })).toBe(0.5);
    expect(progresGulir({ ...dasar, atasBagian: -5000 })).toBe(1);
    expect(progresGulir({ ...dasar, tinggiBagian: 800, atasBagian: -50 })).toBe(0);
  });

  it('butir mulai di awal jalur, tiba di ujung, dan dekat tengah layar di antaranya', () => {
    for (const ukuran of [{ lebar: 1440, tinggi: 700 }, { lebar: 390, tinggi: 560 }]) {
      const u = ukurPanorama(ukuran);
      expect(posisiPanorama(0, u)).toMatchObject({ x: -0, butir: 0 });
      expect(posisiPanorama(1, u)).toMatchObject({ x: -u.jarak, butir: 1 });
      // Saat tengah panorama ada di tengah layar, butir sekitar separuh jalan.
      const tengah = (u.awalPanorama + u.lebarSvg / 2 - u.lebar / 2) / u.jarak;
      expect(posisiPanorama(tengah, u).lokal).toBeCloseTo(0.5, 5);
      expect(Math.abs(posisiPanorama(tengah, u).butir - 0.5)).toBeLessThan(0.05);
    }
  });
});

const AMBANG = [0.04, 0.27, 0.5, 0.73, 0.96];

describe('stasiun', () => {
  it('belum ada titik dilewati sebelum titik pertama', () => {
    expect(stasiun(0, AMBANG, 0.04)).toEqual({ lewat: 0, aktif: -1 });
  });
  it('aktif saat butir dalam jendela titik, dan titik itu terhitung lewat', () => {
    expect(stasiun(0.04, AMBANG, 0.04)).toEqual({ lewat: 1, aktif: 0 });
    expect(stasiun(0.25, AMBANG, 0.04)).toEqual({ lewat: 2, aktif: 1 });
  });
  it('di antara titik: tidak ada yang aktif, yang sudah lewat tetap terhitung', () => {
    expect(stasiun(0.4, AMBANG, 0.04)).toEqual({ lewat: 2, aktif: -1 });
  });
  it('di ujung jalur semua titik sudah lewat', () => {
    expect(stasiun(1, AMBANG, 0.04)).toEqual({ lewat: 5, aktif: 4 });
  });
});

describe('babAktif', () => {
  it('membagi progres rata ke 5 bab', () => {
    expect(babAktif(0, 5)).toBe(0);
    expect(babAktif(0.19, 5)).toBe(0);
    expect(babAktif(0.2, 5)).toBe(1);
    expect(babAktif(0.5, 5)).toBe(2);
    expect(babAktif(0.99, 5)).toBe(4);
    expect(babAktif(1, 5)).toBe(4);
  });
  it('meng-clamp progres di luar 0..1', () => {
    expect(babAktif(-0.3, 5)).toBe(0);
    expect(babAktif(1.4, 5)).toBe(4);
  });
});

describe('modeBab', () => {
  it('sticky hanya untuk layar lebar dengan mouse dan gerak diizinkan', () => {
    expect(modeBab({ lebar: 1280, pointerKasar: false, kurangiGerak: false })).toBe('sticky');
    expect(modeBab({ lebar: 768, pointerKasar: false, kurangiGerak: false })).toBe('sticky');
  });
  it('tumpuk untuk ponsel, perangkat sentuh, atau kurangi gerak', () => {
    expect(modeBab({ lebar: 767, pointerKasar: false, kurangiGerak: false })).toBe('tumpuk');
    expect(modeBab({ lebar: 1024, pointerKasar: true, kurangiGerak: false })).toBe('tumpuk');
    expect(modeBab({ lebar: 1280, pointerKasar: false, kurangiGerak: true })).toBe('tumpuk');
  });
});
