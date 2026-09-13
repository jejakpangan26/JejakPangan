import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import * as phonePin from './providers/phonePin.js';
import * as wallet from './providers/wallet.js';

// Lapisan adapter identitas.
//
// Pertanyaan "petani login pakai PIN atau wallet" (butir no.01) belum dijawab
// tim, dan jawabannya menentukan kolom mana yang jadi identitas utama di DB.
// Supaya itu tidak menghentikan pekerjaan, seluruh sistem hanya berbicara ke
// interface di bawah ini -- bukan ke salah satu implementasinya.
//
// Ganti AUTH_PROVIDER di .env, tidak ada route atau middleware yang berubah.
const PROVIDERS = {
  phone_pin: phonePin,
  wallet,
};

export const authProvider = PROVIDERS[config.AUTH_PROVIDER];

if (!authProvider) {
  throw new Error(`AUTH_PROVIDER '${config.AUTH_PROVIDER}' tidak dikenal. Pilihan: ${Object.keys(PROVIDERS).join(', ')}`);
}

export function issueToken({ userId, role, name }) {
  return jwt.sign(
    { sub: userId, role, name, idp: authProvider.id },
    config.JWT_SECRET,
    { expiresIn: config.JWT_EXPIRES_IN }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, config.JWT_SECRET);
}
