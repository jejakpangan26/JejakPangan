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

// URL untuk browser selalu lewat server ini (GET /api/v1/files/:cid), sama
// seperti mode simulasi. Gateway khusus Pinata menolak request tanpa gateway
// key, dan key itu tidak boleh sampai ke browser. Pihak ketiga yang mau
// memverifikasi tanpa server kita tetap bisa memakai CID-nya di gateway IPFS
// mana pun.
export function gatewayUrl(cid, baseUrl = '') {
  return `${baseUrl}/api/v1/files/${cid}`;
}

const GATEWAY_TIMEOUT_MS = 15_000;
// Foto dibatasi 5 MB saat diunggah (PRD F-02); metadata jauh lebih kecil.
// Batas ini mencegah file tak terduga dimuat utuh ke memori.
const MAKS_BYTE_GATEWAY = 6 * 1024 * 1024;

/**
 * Mengambil isi file dari gateway Pinata, dengan gateway key dikirim sebagai
 * header (bukan query string, supaya tidak tercatat di log akses mana pun).
 * Opsi gateway/key/timeoutMs hanya untuk test.
 */
export async function fetchFromGateway(
  cid,
  { gateway = config.PINATA_GATEWAY, key = config.PINATA_GATEWAY_KEY, timeoutMs = GATEWAY_TIMEOUT_MS } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const gagal = (detail) =>
    new AppError(502, 'IPFS_UNAVAILABLE', 'File IPFS sedang tidak bisa diambil. Coba lagi beberapa saat.', detail);

  try {
    const res = await fetch(`${gateway}/ipfs/${cid}`, {
      headers: key ? { 'x-pinata-gateway-token': key } : {},
      signal: controller.signal,
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw gagal(`Gateway menjawab ${res.status}`);
    }

    const panjang = Number(res.headers.get('content-length'));
    if (panjang > MAKS_BYTE_GATEWAY) {
      await res.body?.cancel();
      throw gagal(`File ${panjang} byte melebihi batas ${MAKS_BYTE_GATEWAY}`);
    }
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > MAKS_BYTE_GATEWAY) throw gagal(`File ${data.length} byte melebihi batas ${MAKS_BYTE_GATEWAY}`);
    return data;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw gagal(err.name === 'AbortError' ? `Timeout ${timeoutMs} ms` : err.message);
  } finally {
    clearTimeout(timer);
  }
}
