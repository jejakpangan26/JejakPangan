import { describe, expect, it } from 'vitest';
import { samarkanKredensial, tanpaGarisMiringAkhir } from '../src/lib/url.js';

describe('tanpaGarisMiringAkhir', () => {
  it('membuang semua garis miring di akhir', () => {
    expect(tanpaGarisMiringAkhir('https://jejakpangan.com///')).toBe('https://jejakpangan.com');
    expect(tanpaGarisMiringAkhir('https://jejakpangan.com/verify/')).toBe('https://jejakpangan.com/verify');
  });

  it('membiarkan teks tanpa garis miring akhir', () => {
    expect(tanpaGarisMiringAkhir('https://jejakpangan.com')).toBe('https://jejakpangan.com');
    expect(tanpaGarisMiringAkhir('')).toBe('');
    expect(tanpaGarisMiringAkhir('///')).toBe('');
  });

  it('tetap cepat untuk input panjang', () => {
    const panjang = `x${'/'.repeat(100_000)}y`;
    expect(tanpaGarisMiringAkhir(panjang)).toBe(panjang);
  });
});

describe('samarkanKredensial', () => {
  it('menyamarkan user dan password', () => {
    expect(samarkanKredensial('mqtts://user:rahasia@broker.emqx.io:8883')).toBe('mqtts://***@broker.emqx.io:8883');
  });

  it('membiarkan URL tanpa kredensial', () => {
    expect(samarkanKredensial('mqtt://127.0.0.1:1883')).toBe('mqtt://127.0.0.1:1883');
    expect(samarkanKredensial('')).toBe('');
  });

  it('tidak salah membaca @ di path sebagai kredensial', () => {
    expect(samarkanKredensial('mqtt://host:1883/topik@x')).toBe('mqtt://host:1883/topik@x');
  });
});
