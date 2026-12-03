import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { AppError } from '../lib/errors.js';
import * as phonePin from './providers/phonePin.js';
import * as wallet from './providers/wallet.js';

// Lapisan adapter identitas.
//
// Setiap metode login adalah satu modul dengan interface yang sama
// (parseCredentials, authenticate). Per PRD v1.2 lebih dari satu metode aktif
// bersamaan: Admin Pabrik lewat wallet, distributor dan Admin Sistem lewat
// HP + PIN. Metode mana yang boleh dipakai diatur AUTH_PROVIDERS di .env.
const PROVIDERS = { phone_pin: phonePin, wallet };

export const enabledProviders = config.authProviders;

export function getProvider(id) {
  if (!enabledProviders.includes(id)) {
    throw new AppError(403, 'AUTH_METHOD_DISABLED', `Metode login "${id}" tidak diaktifkan di server ini`);
  }
  return PROVIDERS[id];
}

// Algoritma dikunci, supaya token dengan header "alg" lain (mis. "none" atau
// RS256 yang memakai secret sebagai kunci publik) ditolak saat verifikasi.
const JWT_ALG = 'HS256';

export function issueToken({ userId, role, name, method }) {
  return jwt.sign({ sub: userId, role, name, idp: method }, config.JWT_SECRET, {
    algorithm: JWT_ALG,
    expiresIn: config.JWT_EXPIRES_IN,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, config.JWT_SECRET, { algorithms: [JWT_ALG] });
}
