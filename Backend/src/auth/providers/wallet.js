import { getAddress, isAddress, verifyMessage } from 'ethers';
import { z } from 'zod';
import { config } from '../../config.js';
import { query } from '../../db/pool.js';
import { badRequest, unauthorized } from '../../lib/errors.js';
import { pastikanAkunBolehMasuk } from '../statusAkun.js';
import { newNonce } from '../../lib/ids.js';

// Login wallet untuk Admin Pabrik ("Connect Wallet" di diagram v1.2), memakai
// Sign-In with Ethereum (EIP-4361).
//
// Alurnya dua langkah:
//   1. createChallenge(address)  -> server menyusun pesan EIP-4361 lengkap,
//      menyimpannya bersama nonce sekali pakai, lalu mengirimnya ke klien.
//   2. authenticate(nonce, sig)  -> klien menandatangani pesan itu APA ADANYA
//      (personal_sign), server memulihkan alamat dari tanda tangan.
//
// Pesan disusun dan disimpan oleh server, bukan dikirim balik oleh klien.
// Akibatnya server tidak perlu mem-parse pesan buatan klien -- sumber bug
// klasik SIWE seperti domain atau chain ID yang diganti diam-diam.
//
// Login TIDAK memicu transaksi blockchain dan tidak memakan gas. Minting tetap
// dilakukan wallet operasional backend (PRD F-03), bukan wallet Admin Pabrik.


// Sama dengan jawaban untuk wallet yang tidak terdaftar; juga dipakai
// routes/auth.js untuk akun yang masuk lewat pintu yang salah.
export const PESAN_GAGAL = 'Wallet ini belum terdaftar. Admin Pabrik dapat mendaftar lewat halaman Daftar.';

export const id = 'wallet';

const STATEMENT =
  'Masuk ke dasbor JejakPangan. Permintaan ini hanya membuktikan kepemilikan wallet, ' +
  'tidak memicu transaksi blockchain, dan tidak memakan biaya gas.';

const challengeSchema = z.object({
  address: z.string().refine((a) => isAddress(a), 'Alamat wallet tidak valid'),
});

const credentialsSchema = z.object({
  nonce: z.string().min(8, 'Nonce tidak valid').max(64),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/, 'Format tanda tangan tidak valid'),
});

function parse(schema, body, message) {
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    throw badRequest(
      message,
      parsed.error.issues.map((i) => ({ field: i.path.join('.') || '(root)', message: i.message }))
    );
  }
  return parsed.data;
}

/** Pesan EIP-4361, persis sesuai tata bahasa spesifikasinya. */
export function buildSiweMessage({ domain, address, statement, uri, chainId, nonce, issuedAt, expirationTime }) {
  return [
    `${domain} wants you to sign in with your Ethereum account:`,
    address,
    '',
    statement,
    '',
    `URI: ${uri}`,
    'Version: 1',
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expirationTime}`,
  ].join('\n');
}

/**
 * Domain dan URI pesan untuk situs yang dibuka staf (header Origin).
 *
 * MetaMask membandingkan domain di pesan dengan situs yang meminta tanda
 * tangan. Bila berbeda, misalnya staf membuka www.jejakpangan.com sedangkan
 * SIWE_DOMAIN berisi jejakpangan.com, MetaMask menampilkan peringatan merah
 * bahwa permintaan masuk datang dari situs lain. Karena itu domain mengikuti
 * Origin, tetapi HANYA untuk origin yang terdaftar di CORS_ORIGINS. Origin lain,
 * atau permintaan tanpa Origin (skrip, QA lewat API), memakai SIWE_DOMAIN dan
 * SIWE_URI. Situs palsu pun tetap menerima pesan berdomain JejakPangan, dan
 * MetaMask memperingatkan korbannya.
 */
export function siweAsal(origin) {
  if (typeof origin === 'string' && config.corsOrigins.includes(origin)) {
    try {
      const url = new URL(origin);
      return { domain: url.host, uri: url.origin };
    } catch {
      // Bukan URL yang sah: pakai nilai bawaan di bawah.
    }
  }
  return { domain: config.SIWE_DOMAIN, uri: config.SIWE_URI };
}

export async function createChallenge(body, { origin } = {}) {
  const { address } = parse(challengeSchema, body, 'Alamat wallet tidak valid');

  // EIP-4361 mewajibkan alamat dalam format checksum EIP-55 di dalam pesan.
  const checksummed = getAddress(address);
  const nonce = newNonce();
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + config.SIWE_TTL_SEC * 1000);
  const { domain, uri } = siweAsal(origin);

  const message = buildSiweMessage({
    domain,
    address: checksummed,
    statement: STATEMENT,
    uri,
    chainId: config.CHAIN_ID,
    nonce,
    issuedAt: issuedAt.toISOString(),
    expirationTime: expiresAt.toISOString(),
  });

  // Tantangan dibuat untuk alamat apa pun, terdaftar atau tidak, supaya
  // endpoint ini tidak bisa dipakai menebak wallet mana yang punya akun.
  await query(
    `INSERT INTO auth_challenges (nonce, address, message, expires_at) VALUES ($1, $2, $3, $4)`,
    [nonce, checksummed.toLowerCase(), message, expiresAt]
  );

  // Bersih-bersih oportunistik; tabel ini tidak perlu job terpisah.
  query(`DELETE FROM auth_challenges WHERE expires_at < now() - interval '1 day'`).catch(() => {});

  return { nonce, message, expiresAt: expiresAt.toISOString() };
}

export function parseCredentials(body) {
  return parse(credentialsSchema, body, 'Data login wallet tidak valid');
}

// Membuktikan pemilik wallet: tanda tangan cocok dengan tantangan yang masih
// berlaku, lalu tantangan itu dipakai habis. Mengembalikan alamat (huruf
// kecil). Dipakai login dan pendaftaran Admin Pabrik dengan wallet.
export async function buktikanWallet({ nonce, signature }) {
  const { rows } = await query(
    `SELECT address, message FROM auth_challenges
      WHERE nonce = $1 AND used_at IS NULL AND expires_at > now()`,
    [nonce]
  );
  const challenge = rows[0];
  if (!challenge) {
    throw unauthorized('Tantangan login tidak ditemukan, kedaluwarsa, atau sudah dipakai. Minta tantangan baru.');
  }

  let recovered;
  try {
    recovered = verifyMessage(challenge.message, signature);
  } catch {
    throw unauthorized('Tanda tangan tidak valid');
  }

  if (recovered.toLowerCase() !== challenge.address) {
    throw unauthorized('Tanda tangan tidak berasal dari wallet yang meminta login');
  }

  // Nonce ditandai terpakai SETELAH tanda tangan terbukti sah, dan secara
  // atomik: dua request dengan tanda tangan yang sama tidak bisa sama-sama lolos.
  const pakai = await query(
    `UPDATE auth_challenges SET used_at = now() WHERE nonce = $1 AND used_at IS NULL RETURNING nonce`,
    [nonce]
  );
  if (pakai.rows.length === 0) {
    throw unauthorized('Tantangan login ini sudah dipakai. Minta tantangan baru.');
  }

  return challenge.address;
}

export async function authenticate(credentials) {
  const alamat = await buktikanWallet(credentials);
  const { rows: users } = await query(
    `SELECT id, name, role, is_active, status FROM users WHERE wallet_address = $1 LIMIT 1`,
    [alamat]
  );
  const user = users[0];

  // Pesan ini aman diberikan: hanya pemilik wallet yang bisa sampai ke sini.
  if (!user) {
    throw unauthorized(PESAN_GAGAL);
  }
  pastikanAkunBolehMasuk(user);

  return { userId: user.id, role: user.role, name: user.name, identifier: alamat };
}
