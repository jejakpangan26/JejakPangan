import { describe, expect, it } from 'vitest';
import { databaseLokal, simulasiDiblokir, tolakSimulasi } from '../src/lib/pengamanSimulasi.js';

const LOKAL = 'postgresql://postgres:postgres@localhost:5432/jejakpangan';
const BERSAMA = 'postgresql://postgres.ref:rahasia@db.contoh.supabase.com:5432/postgres';
const cfg = (ubah = {}) => ({ CHAIN_MODE: 'simulated', NODE_ENV: 'development', DATABASE_URL: BERSAMA, ...ubah });

describe('databaseLokal', () => {
  it('mengenali database di komputer sendiri', () => {
    expect(databaseLokal(LOKAL)).toBe(true);
    expect(databaseLokal('postgresql://u:p@127.0.0.1:5432/x')).toBe(true);
    expect(databaseLokal('postgresql://u:p@[::1]:5432/x')).toBe(true);
  });

  it('host lain, termasuk yang menyerupai localhost, bukan lokal', () => {
    expect(databaseLokal(BERSAMA)).toBe(false);
    expect(databaseLokal('postgresql://u:p@localhost.contoh.com:5432/x')).toBe(false);
  });

  it('alamat yang tidak terbaca dianggap bukan lokal', () => {
    expect(databaseLokal('')).toBe(false);
    expect(databaseLokal(undefined)).toBe(false);
  });
});

describe('simulasiDiblokir', () => {
  it('memblokir simulasi ke database bersama, di development maupun production', () => {
    expect(simulasiDiblokir(cfg())).toBe(true);
    expect(simulasiDiblokir(cfg({ NODE_ENV: 'production' }))).toBe(true);
  });

  it('mengizinkan polygon, database lokal, dan test', () => {
    expect(simulasiDiblokir(cfg({ CHAIN_MODE: 'polygon' }))).toBe(false);
    expect(simulasiDiblokir(cfg({ DATABASE_URL: LOKAL }))).toBe(false);
    expect(simulasiDiblokir(cfg({ NODE_ENV: 'test' }))).toBe(false);
  });
});

describe('tolakSimulasi', () => {
  it('melempar 409 dengan kode yang jelas dan tanpa membocorkan alamat database', () => {
    let galat;
    try {
      tolakSimulasi(cfg());
    } catch (err) {
      galat = err;
    }
    expect(galat).toMatchObject({ status: 409, code: 'CHAIN_SIMULATED_BLOCKED' });
    expect(galat.message).not.toContain('supabase');
  });

  it('diam bila diizinkan', () => {
    expect(() => tolakSimulasi(cfg({ CHAIN_MODE: 'polygon' }))).not.toThrow();
  });
});
