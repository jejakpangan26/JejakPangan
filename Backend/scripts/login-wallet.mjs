// Login Admin Pabrik (wallet / SIWE) tanpa Frontend dan tanpa MetaMask, untuk QA.
//
//   LOGIN_WALLET_KEY=0x<kunci> npm run login:wallet --workspace Backend
//   node Backend/scripts/login-wallet.mjs --key 0x<kunci> --api http://localhost:5000/api/v1
//   node Backend/scripts/login-wallet.mjs --detail      (+ nonce & tanda tangan yang dipakai)
//   node Backend/scripts/login-wallet.mjs --sign-only   (tanda tangani saja, verify manual)
//
// Opsi ditulis lewat `node` langsung: PowerShell membuang `--` pada
// `npm run login:wallet -- --opsi`, sehingga opsinya ditelan npm.
//
// --detail dan --sign-only untuk QA: menguji tantangan yang dipakai dua kali
// atau sudah kedaluwarsa, dengan mengirim nonce + tanda tangan itu sendiri ke
// POST /auth/wallet/verify.
//
// Menjalankan alur yang sama dengan Frontend: minta tantangan, tandatangani
// pesannya, kirim tanda tangannya. Mencetak token JWT untuk header
// "Authorization: Bearer <token>".
//
// Kunci privat diambil dari --key atau env LOGIN_WALLET_KEY, tidak pernah
// ditulis di repo. Untuk akun demo Admin Pabrik (akun #1 Hardhat, wallet seed
// db/seed.mjs), salin kunci akun #1 yang dicetak `npx hardhat node`. Kunci itu
// DIPUBLIKASIKAN Hardhat: hanya untuk uji lokal, jangan pernah dipakai di Amoy
// atau mainnet.
import { parseArgs } from 'node:util';
import { Wallet } from 'ethers';

const { values: opsi } = parseArgs({
  options: {
    key: { type: 'string', default: process.env.LOGIN_WALLET_KEY ?? '' },
    api: { type: 'string', default: 'http://localhost:5000/api/v1' },
    detail: { type: 'boolean', default: false },
    'sign-only': { type: 'boolean', default: false },
  },
});

if (!opsi.key) {
  console.error(
    'Kunci privat belum diberikan. Pakai --key 0x<kunci> atau env LOGIN_WALLET_KEY.\n' +
      'Akun demo Admin Pabrik = akun #1 yang dicetak `npx hardhat node` (workspace Blockchain).'
  );
  process.exit(1);
}

const wallet = new Wallet(opsi.key);
const kirim = async (path, body) => {
  const res = await fetch(`${opsi.api}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`${path} gagal (${res.status}): ${json.message ?? ''} ${JSON.stringify(json.error ?? {})}`);
    process.exit(1);
  }
  return json.data;
};

try {
  const tantangan = await kirim('/auth/wallet/challenge', { address: wallet.address });
  const signature = await wallet.signMessage(tantangan.message);
  const bodyVerify = JSON.stringify({ nonce: tantangan.nonce, signature });
  if (opsi['sign-only']) {
    console.log(`Tantangan ditandatangani, BELUM dikirim. Berlaku sampai ${tantangan.expiresAt}.`);
    console.log(`Kirim ke POST ${opsi.api}/auth/wallet/verify dengan body:
`);
    console.log(bodyVerify);
    process.exit(0);
  }
  const hasil = await kirim('/auth/wallet/verify', { nonce: tantangan.nonce, signature });
  console.log(`Masuk sebagai ${hasil.user.name} (${hasil.user.role}), wallet ${wallet.address}\n`);
  console.log(hasil.token);
  if (opsi.detail) console.log(`
Body verify yang sudah dipakai (kirim ulang untuk uji tantangan dipakai dua kali):
${bodyVerify}`);
} catch (err) {
  console.error(`Tidak bisa menghubungi ${opsi.api}: ${err.cause?.code ?? err.message}. Server sudah jalan?`);
  process.exit(1);
}
