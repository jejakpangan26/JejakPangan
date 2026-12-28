import { beforeEach, describe, expect, it, vi } from 'vitest';

// Memastikan pengaman terpasang di setiap jalur yang menulis catatan blockchain,
// dan menolak SEBELUM ada yang ditulis ke database.
const { query, withTransaction, batch } = vi.hoisted(() => ({
  query: vi.fn(async () => ({ rows: [], rowCount: 0 })),
  withTransaction: vi.fn(),
  batch: { batch_id: 'b-1', token_id: '81', status: 'iot_complete', hash_version: '2', unit_count: 1 },
}));

vi.mock('../src/config.js', async (asli) => {
  const { config } = await asli();
  return { config: { ...config, NODE_ENV: 'development', CHAIN_MODE: 'simulated', DATABASE_URL: 'postgresql://u:p@db.contoh.com:5432/x' } };
});
vi.mock('../src/db/pool.js', () => ({ query, withTransaction, pool: {} }));
vi.mock('../src/services/locks.js', () => ({ withBatchLock: (_id, fn) => fn() }));
vi.mock('../src/services/batches.js', async (asli) => ({ ...(await asli()), ambilBatch: async () => ({ ...batch }) }));

const { commitBatch, retryPendingCommits } = await import('../src/services/commit.js');
const { burnBatch } = await import('../src/services/burn.js');
const { acceptBatch, rejectBatch } = await import('../src/services/handoff.js');
const simulasi = await import('../src/services/chain/simulated.js');

const DITOLAK = { status: 409, code: 'CHAIN_SIMULATED_BLOCKED' };
const tanpaTulisan = () => {
  expect(query).not.toHaveBeenCalled();
  expect(withTransaction).not.toHaveBeenCalled();
};

describe('simulasi ke database bersama', () => {
  beforeEach(() => {
    query.mockClear();
    withTransaction.mockClear();
    batch.status = 'iot_complete';
  });

  it('commit ditolak tanpa menambah percobaan gagal atau alert', async () => {
    await expect(commitBatch('81')).rejects.toMatchObject(DITOLAK);
    tanpaTulisan();
  });

  it('worker tidak mencoba mencatat', async () => {
    await expect(retryPendingCommits()).resolves.toBe(0);
    tanpaTulisan();
  });

  it('burn ditolak', async () => {
    batch.status = 'on_chain_minted';
    await expect(burnBatch('81', { reason: 'uji', confirmTokenId: 81, actorId: null })).rejects.toMatchObject(DITOLAK);
    tanpaTulisan();
  });

  it('terima dan tolak oleh distributor ditolak', async () => {
    batch.status = 'on_chain_minted';
    await expect(acceptBatch('81', { condition: 'Baik' }, { id: 'u-1' })).rejects.toMatchObject(DITOLAK);
    await expect(rejectBatch('81', { reason: 'uji' }, { id: 'u-1' })).rejects.toMatchObject(DITOLAK);
    tanpaTulisan();
  });

  it('adapter simulasi sendiri juga menolak', async () => {
    const onSent = vi.fn();
    await expect(simulasi.recordBatch({ tokenId: 81, dataHash: 'a', onSent })).rejects.toMatchObject(DITOLAK);
    await expect(simulasi.recordHandoff({ tokenId: 81, to: '0x0', amount: 1, reportHash: 'a' })).rejects.toMatchObject(DITOLAK);
    await expect(simulasi.burnBatch({ tokenId: 81, onSent })).rejects.toMatchObject(DITOLAK);
    expect(onSent).not.toHaveBeenCalled();
    tanpaTulisan();
  });
});
