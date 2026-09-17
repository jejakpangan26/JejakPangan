import { config } from '../../config.js';
import * as pinata from './pinata.js';
import * as simulated from './simulated.js';

// Pinata dipakai begitu PINATA_JWT diisi; sebelum itu jatuh ke simulasi.
// Tidak ada sakelar terpisah yang harus diingat -- mengisi kredensial sudah
// cukup menjadi sinyal bahwa kita siap memakai IPFS sungguhan.
export const ipfs = config.PINATA_JWT ? pinata : simulated;

export const ipfsMode = ipfs.mode;
