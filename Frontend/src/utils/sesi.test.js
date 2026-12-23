import { describe, it, expect } from 'vitest';
import {
  BATAS_SESI_MS,
  PERINGATAN_SESI_MS,
  expDariToken,
  hitungKedaluwarsa,
  perluPeringatanSesi,
  sesiBerlaku,
  teksSisaSesi,
} from './sesi';

function jwt(payload) {
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'HS256' })}.${b64(payload)}.tanda`;
}

const T0 = 1_800_000_000_000;

describe('expDariToken', () => {
  it('membaca exp dalam milidetik', () => {
    expect(expDariToken(jwt({ exp: 1_800_000_100 }))).toBe(1_800_000_100_000);
  });
  it('null untuk token rusak atau tanpa exp', () => {
    expect(expDariToken('bukan-jwt')).toBeNull();
    expect(expDariToken(jwt({ sub: 1 }))).toBeNull();
    expect(expDariToken(null)).toBeNull();
  });
});

describe('hitungKedaluwarsa', () => {
  it('dibatasi 1 jam walau token berlaku 24 jam', () => {
    const token = jwt({ exp: (T0 + 24 * 3600_000) / 1000 });
    expect(hitungKedaluwarsa(token, T0)).toBe(T0 + BATAS_SESI_MS);
  });
  it('ikut exp token bila lebih cepat dari 1 jam', () => {
    const token = jwt({ exp: (T0 + 10 * 60_000) / 1000 });
    expect(hitungKedaluwarsa(token, T0)).toBe(T0 + 10 * 60_000);
  });
  it('tanpa exp terbaca tetap 1 jam', () => {
    expect(hitungKedaluwarsa('x', T0)).toBe(T0 + BATAS_SESI_MS);
  });
});

describe('sesiBerlaku', () => {
  it('berlaku sebelum kedaluwarsa, tidak setelahnya', () => {
    expect(sesiBerlaku('t', T0 + 1, T0)).toBe(true);
    expect(sesiBerlaku('t', T0, T0)).toBe(false);
  });
  it('tidak berlaku tanpa token atau tanpa waktu kedaluwarsa', () => {
    expect(sesiBerlaku(null, T0 + 1, T0)).toBe(false);
    expect(sesiBerlaku('t', undefined, T0)).toBe(false);
  });
});

describe('perluPeringatanSesi', () => {
  const token = 'abc';
  it('belum perlu saat sisa lebih dari 5 menit', () => {
    expect(perluPeringatanSesi(token, T0 + PERINGATAN_SESI_MS + 1, T0)).toBe(false);
  });
  it('perlu saat sisa 5 menit atau kurang', () => {
    expect(perluPeringatanSesi(token, T0 + PERINGATAN_SESI_MS, T0)).toBe(true);
    expect(perluPeringatanSesi(token, T0 + 1000, T0)).toBe(true);
  });
  it('tidak perlu bila sesi sudah habis atau tidak ada token', () => {
    expect(perluPeringatanSesi(token, T0, T0)).toBe(false);
    expect(perluPeringatanSesi(null, T0 + 1000, T0)).toBe(false);
  });
});

describe('teksSisaSesi', () => {
  it('dibulatkan ke bawah dalam menit', () => {
    expect(teksSisaSesi(T0 + 4 * 60_000 + 59_000, T0)).toBe('4 menit');
  });
  it('di bawah 1 menit', () => {
    expect(teksSisaSesi(T0 + 30_000, T0)).toBe('kurang dari 1 menit');
  });
});
