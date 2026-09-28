import hardhatToolboxMochaEthersPlugin from '@nomicfoundation/hardhat-toolbox-mocha-ethers';
import { configVariable, defineConfig } from 'hardhat/config';

export default defineConfig({
  plugins: [hardhatToolboxMochaEthersPlugin],
  solidity: {
    // Dikunci ke cancun: default solc 0.8.34 adalah osaka, dan opcode Osaka
    // belum tentu tersedia di Polygon PoS. Cancun sudah didukung sejak hardfork
    // Napoli (2024).
    profiles: {
      default: {
        version: '0.8.34',
        settings: { evmVersion: 'cancun' },
      },
      production: {
        version: '0.8.34',
        settings: {
          evmVersion: 'cancun',
          optimizer: { enabled: true, runs: 200 },
        },
      },
    },
  },
  networks: {
    // Polygon Amoy (chainId 80002). Mumbai yang masih disebut PRD v1.2 sudah
    // dimatikan Polygon sejak April 2024.
    //
    // Nilai diambil lewat configVariable: isi dengan
    //   npx hardhat keystore set AMOY_RPC_URL
    //   npx hardhat keystore set AMOY_PRIVATE_KEY
    // atau env var dengan nama yang sama. Jangan pernah ditulis di file ini.
    amoy: {
      type: 'http',
      chainType: 'l1',
      chainId: 80002,
      url: configVariable('AMOY_RPC_URL'),
      accounts: [configVariable('AMOY_PRIVATE_KEY')],
    },
    polygon: {
      type: 'http',
      chainType: 'l1',
      chainId: 137,
      url: configVariable('POLYGON_RPC_URL'),
      accounts: [configVariable('POLYGON_PRIVATE_KEY')],
    },
  },
});
