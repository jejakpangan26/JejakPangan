import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';

// Upload foto ke IPFS lewat Pinata (F-02).
//
// Aktif otomatis begitu PINATA_JWT diisi di .env. Sebelum itu, sistem memakai
// adapter simulasi yang bentuk input/outputnya identik.

export const mode = 'pinata';

const PIN_URL = 'https://api.pinata.cloud/pinning/pinFileToIPFS';
const TIMEOUT_MS = 30_000;
const MAX_RETRY = 3;

/**
 * PRD F-02 meminta: timeout 30 detik, retry otomatis maksimal 3 kali.
 * Retry hanya untuk kegagalan yang memang layak diulang -- timeout dan error
 * 5xx. Menolak file karena terlalu besar (4xx) tidak akan berubah hasilnya
 * meskipun diulang, jadi langsung dilempar ke pemanggil.
 */
export async function pinFile(buffer, { filename, mimeType } = {}) {
  let lastError;

  for (let attempt = 1; attempt <= MAX_RETRY; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mimeType || 'application/octet-stream' }), filename || 'foto.jpg');
      form.append(
        'pinataMetadata',
        JSON.stringify({ name: filename || 'foto-batch', keyvalues: { app: 'jejakpangan' } })
      );

      const res = await fetch(PIN_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.PINATA_JWT}` },
        body: form,
        signal: controller.signal,
      });

      if (res.ok) {
        const json = await res.json();
        return { cid: json.IpfsHash, size: Number(json.PinSize) || buffer.length, simulated: false };
      }

      const body = await res.text().catch(() => '');

      if (res.status >= 400 && res.status < 500) {
        throw new AppError(
          502,
          'IPFS_REJECTED',
          `Pinata menolak file ini (${res.status}). Periksa ukuran dan format foto.`,
          body.slice(0, 300)
        );
      }

      lastError = new Error(`Pinata membalas ${res.status}: ${body.slice(0, 200)}`);
    } catch (err) {
      if (err instanceof AppError) throw err;
      lastError = err.name === 'AbortError' ? new Error(`Pinata tidak merespons dalam ${TIMEOUT_MS / 1000} detik`) : err;
    } finally {
      clearTimeout(timer);
    }

    // Jeda bertambah tiap percobaan, supaya tidak menghantam API yang sedang
    // bermasalah: 1 detik, lalu 2 detik.
    if (attempt < MAX_RETRY) {
      await new Promise((r) => setTimeout(r, attempt * 1000));
    }
  }

  throw new AppError(
    502,
    'IPFS_UNAVAILABLE',
    `Gagal mengunggah foto ke IPFS setelah ${MAX_RETRY} percobaan. Coba lagi beberapa saat.`,
    lastError?.message
  );
}

export function gatewayUrl(cid) {
  return `${config.PINATA_GATEWAY}/ipfs/${cid}`;
}
