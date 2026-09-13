import { config } from '../../config.js';
import * as simulated from './simulated.js';
import * as polygon from './polygon.js';

// Satu-satunya tempat yang tahu kita sedang pakai blockchain sungguhan atau
// simulasi. Controller dan route tidak pernah tahu bedanya.
const ADAPTERS = { simulated, polygon };

export const chain = ADAPTERS[config.CHAIN_MODE];

if (!chain) {
  throw new Error(`CHAIN_MODE '${config.CHAIN_MODE}' tidak dikenal. Pilihan: ${Object.keys(ADAPTERS).join(', ')}`);
}
