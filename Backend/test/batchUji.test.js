import { beforeEach, describe, expect, it, vi } from 'vitest';
import { selaluBatchUji } from '../src/lib/batchUji.js';

const { query, withTransaction, batch } = vi.hoisted(() => ({
  query: vi.fn(async () => ({ rows: [], rowCount: 0 })),
  withTransaction: vi.fn(),
  batch: { batch_id: 'b-1', token_id: '81', status: 'iot_complete', hash_version: '2', unit_count: 1, is_test: true },
}));

vi.mock('../src/db/pool.js', () => ({ query, withTransaction, pool: {} }));
vi.mock('../src/services/locks.js', () => ({ withBatchLock: (_id, fn) => fn() }));
vi.mock('../src/services/batches.js', async (asli) => ({ ...(await asli()), ambilBatch: async () => ({ ...batch }) }));

const { aksiTersedia, bentukBatch, labelStatus } = await import('../src/services/batches.js');
const { commitBatch, retryPendingCommits } = await import('../src/services/commit.js');
const { hapusBatchUji } = await import('../src/services/milling.js');

const BERSAMA = 'postgresql://u:p@db.contoh.com:5432/x';
const LOKAL = 'postgresql://u:p@localhost:5432/x';

beforeEach(() => {
  query.mockClear();
  withTransaction.mockClear();
  batch.is_test = true;
});

describe('selaluBatchUji', () => {
  it('hanya untuk Backend laptop yang memakai database bersama', () => {
    expect(selaluBatchUji({ NODE_ENV: 'development', DATABASE_URL: BERSAMA })).toBe(true);
    expect(selaluBatchUji({ NODE_ENV: 'development', DATABASE_URL: LOKAL })).toBe(false);
    expect(selaluBatchUji({ NODE_ENV: 'production', DATABASE_URL: BERSAMA })).toBe(false);
    expect(selaluBatchUji({ NODE_ENV: 'test', DATABASE_URL: BERSAMA })).toBe(false);
  });
});

describe('batch uji tidak dicatat ke blockchain', () => {
  it('commit ditolak tanpa menulis apa pun', async () => {
    await expect(commitBatch('81')).rejects.toMatchObject({ status: 409, message: expect.stringContaining('Batch uji') });
    expect(query).not.toHaveBeenCalled();
    expect(withTransaction).not.toHaveBeenCalled();
  });

  it('worker melewati batch uji', async () => {
    await retryPendingCommits();
    expect(query.mock.calls[0][0]).toContain('NOT is_test');
  });

  it('tidak menawarkan aksi commit, dan statusnya tidak menyebut menunggu', () => {
    expect(aksiTersedia(batch, 'admin')).not.toContain('commit');
    expect(aksiTersedia({ ...batch, is_test: false }, 'admin')).toContain('commit');
    expect(labelStatus(batch)).toBe('Selesai diuji');
    expect(labelStatus({ ...batch, is_test: false })).toContain('menunggu pencatatan');
    expect(bentukBatch(batch, { role: 'admin' })).toMatchObject({ isTest: true, statusLabel: 'Selesai diuji' });
  });
});

describe('hapus batch uji', () => {
  it('hanya ditawarkan ke Admin JejakPangan', () => {
    expect(aksiTersedia(batch, 'admin')).toContain('deleteTest');
    expect(aksiTersedia(batch, 'mill_operator')).not.toContain('deleteTest');
    expect(aksiTersedia({ ...batch, is_test: false }, 'admin')).not.toContain('deleteTest');
    expect(aksiTersedia({ ...batch, tx_hash: '0xabc' }, 'admin')).not.toContain('deleteTest');
  });

  it('batch biasa ditolak tanpa menyentuh database', async () => {
    batch.is_test = false;
    await expect(hapusBatchUji('81', { id: 'u-1' })).rejects.toMatchObject({ status: 409 });
    expect(query).not.toHaveBeenCalled();
  });

  it('409 bila database tidak menghapus apa pun', async () => {
    await expect(hapusBatchUji('81', { id: 'u-1' })).rejects.toMatchObject({ status: 409 });
    expect(query.mock.calls[0][0]).toMatch(/DELETE FROM batches .*is_test AND tx_hash IS NULL/);
  });
});
