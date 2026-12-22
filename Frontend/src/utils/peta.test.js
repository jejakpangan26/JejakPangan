import { describe, expect, it } from 'vitest';
import { keTitik, urlBukaGoogleMaps, urlPetaKecil } from './peta';

describe('urlPetaKecil', () => {
  it('memakai Google Maps Embed satelit bila ada kunci', () => {
    const url = new URL(urlPetaKecil(-7.123456, 112.654321, 'kunci-uji'));
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/embed/v1/place');
    expect(url.searchParams.get('key')).toBe('kunci-uji');
    expect(url.searchParams.get('q')).toBe('-7.123456,112.654321');
    expect(url.searchParams.get('maptype')).toBe('satellite');
  });

  it('kembali ke OpenStreetMap bila tidak ada kunci', () => {
    const url = new URL(urlPetaKecil(-7.1, 112.6, ''));
    expect(url.hostname).toBe('www.openstreetmap.org');
    expect(url.searchParams.get('marker')).toBe('-7.1,112.6');
  });
});

describe('urlBukaGoogleMaps', () => {
  it('menunjuk titik yang sama', () => {
    expect(new URL(urlBukaGoogleMaps(-7.1, 112.6)).searchParams.get('query')).toBe('-7.1,112.6');
  });
});

describe('keTitik', () => {
  it('membulatkan ke 6 desimal dan membuang field lain', () => {
    expect(keTitik({ lat: -7.12345678, lng: 112.98765432, alt: 1 })).toEqual({
      lat: -7.123457,
      lng: 112.987654,
    });
  });
});
