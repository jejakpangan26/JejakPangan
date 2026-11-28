import { describe, it, expect } from 'vitest';
import { parseTrustProxy } from '../src/lib/trustProxy.js';

describe('parseTrustProxy', () => {
  it('kosong atau false berarti tidak percaya proxy', () => {
    expect(parseTrustProxy('')).toBe(false);
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('  ')).toBe(false);
  });

  it('angka menjadi jumlah hop', () => {
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy('2')).toBe(2);
  });

  it('true dan nilai lain diteruskan', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('loopback')).toBe('loopback');
  });
});
