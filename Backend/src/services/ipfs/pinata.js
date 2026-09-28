import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';

// IPFS lewat Pinata (PRD F-02 / F-03).
//
// Aktif otomatis begitu PINATA_JWT diisi di .env. Sebelum itu, sistem memakai
// adapter simulasi yang bentuk input/outputnya identik.

export const mode = 'pinata';

const API = 'https://api.pinata.cloud/pinning';
const TIMEOUT_MS = 30_000;
const MAX_RETRY = 3;

// PRD F-02 meminta CID format v1 (bafy...). Tanpa opsi ini Pinata memberi
// CIDv0 (Qm...).
const PINATA_OPTIONS = JSON.stringify({ cidVersion: 1 });

/**
 * PRD F-02: timeout 30 detik, retry otomatis maksimal 3 kali.
 * Retry hanya untuk kegagalan yang memang layak diulang -- timeout dan error
 * 5xx. Penolakan 4xx (file terlalu besar, JWT salah) tidak akan berubah
 * hasilnya meskipun diulang, jadi langsung dilempar ke pemanggil.
 */
async function kirim(path, buildInit, apa) {
  let lastError;

  for (let attempt = 1; attempt <= MAX_RETRY; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await fetch(`${API}/${path}`, { ...buildInit(), signal: controller.signal });

      if (res.ok) {
        const json = await res.json();
        return { cid: json.IpfsHash, size: Number(json.PinSize) || null };
      }

      const body = await res.text().catch(() => '');

      if (res.status >= 400 && res.status < 500) {
        throw new AppError(502, 'IPFS_REJECTED', `Pinata menolak ${apa} (${res.status}).`, body.slice(0, 300));
      }

      lastError = new Error(`Pinata membalas ${res.status}: ${body.slice(0, 200)}`);
    } catch (err) {
      if (err instanceof AppError) throw err;
      lastError = err.name === 'AbortError' ? new Error(`Pinata tidak merespons dalam ${TIMEOUT_MS / 1000} detik`) : err;
    } finally {
      clearTimeout(timer);
    }

    // Jeda bertambah tiap percobaan: 1 detik, lalu 2 detik.
    if (attempt < MAX_RETRY) {
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }

  throw new AppError(
    502,
    'IPFS_UNAVAILABLE',
    `Gagal mengunggah ${apa} ke IPFS setelah ${MAX_RETRY} percobaan. Coba lagi beberapa saat.`,
    lastError?.message
  );
}

export async function pinFile(buffer, { filename, mimeType } = {}) {
  const hasil = await kirim(
    'pinFileToIPFS',
    () => {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mimeType || 'application/octet-stream' }), filename || 'foto.jpg');
      form.append('pinataMetadata', JSON.stringify({ name: filename || 'foto-batch', keyvalues: { app: 'jejakpangan' } }));
      form.append('pinataOptions', PINATA_OPTIONS);
      return { method: 'POST', headers: { Authorization: `Bearer ${config.PINATA_JWT}` }, body: form };
    },
    'foto'
  );
  return { cid: hasil.cid, size: hasil.size ?? buffer.length, simulated: false };
}

/** Metadata batch (JSON ERC-1155) -- CID-nya yang dicatat on-chain. */
export async function pinJson(content, { name } = {}) {
  const hasil = await kirim(
    'pinJSONToIPFS',
    () => ({
      method: 'POST',
      headers: { Authorization: `Bearer ${config.PINATA_JWT}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pinataContent: content,
        pinataMetadata: { name: name || 'metadata-batch', keyvalues: { app: 'jejakpangan' } },
        pinataOptions: { cidVersion: 1 },
      }),
    }),
    'metadata'
  );
  return { cid: hasil.cid, size: hasil.size, simulated: false };
}

export function gatewayUrl(cid) {
  return `${config.PINATA_GATEWAY}/ipfs/${cid}`;
}
