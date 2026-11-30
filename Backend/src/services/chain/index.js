import { config } from '../../config.js';
import * as simulated from './simulated.js';
import * as polygon from './polygon.js';

// Satu-satunya tempat yang tahu kita sedang pakai blockchain sungguhan atau
// simulasi. Service dan route tidak pernah tahu bedanya.
//
// Interface yang dipenuhi kedua adapter:
//   recordBatch({ batchUuid, tokenId, unitCount, dataHash, ipfsCid, onSent })
//   verifyBatch(tokenId)
//   recordHandoff({ batchUuid, tokenId, to, amount, condition, reportHash })
//   burnBatch({ batchUuid, tokenId, amount, onSent })
//   getTxStatus(txHash), explorerTxUrl(txHash), explorerTokenUrl(tokenId), describe()
const ADAPTERS = { simulated, polygon };

export const chain = ADAPTERS[config.CHAIN_MODE];

if (!chain) {
  throw new Error(`CHAIN_MODE '${config.CHAIN_MODE}' tidak dikenal. Pilihan: ${Object.keys(ADAPTERS).join(', ')}`);
}

export { custodyAddress } from './custody.js';
