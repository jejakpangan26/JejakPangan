import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Env untuk test disetel di sini supaya test bisa jalan di mesin mana pun
    // dan di CI tanpa perlu file .env -- termasuk di laptop anggota tim yang
    // baru clone repo.
    env: {
      NODE_ENV: 'test',
      // Test integrasi (test/*.int.test.js) memakai database ini dan otomatis
      // dilewati kalau tidak bisa terhubung. Arahkan ke database lain dengan
      // TEST_DATABASE_URL -- datanya dibuat dan dihapus sendiri oleh test.
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/jejakpangan_test',
      JWT_SECRET: 'secret-khusus-test-minimal-32-karakter-ya',
      IOT_API_KEY: 'test-iot-key',
      // Default simulasi. Test integrasi bisa diarahkan ke node Hardhat lokal
      // dengan TEST_CHAIN_MODE=polygon + TEST_CHAIN_* (lihat Backend/README.md).
      CHAIN_MODE: process.env.TEST_CHAIN_MODE ?? 'simulated',
      CHAIN_ID: process.env.TEST_CHAIN_ID ?? '80002',
      CHAIN_RPC_URL: process.env.TEST_CHAIN_RPC_URL ?? '',
      CHAIN_CONTRACT_ADDRESS: process.env.TEST_CHAIN_CONTRACT_ADDRESS ?? '',
      CHAIN_RECORDER_PRIVATE_KEY: process.env.TEST_CHAIN_RECORDER_PRIVATE_KEY ?? '',
      CHAIN_EXPLORER_URL: process.env.TEST_CHAIN_EXPLORER_URL ?? 'https://amoy.polygonscan.com',
      AUTH_PROVIDERS: 'phone_pin,wallet',
      MQTT_URL: '',
      PINATA_JWT: '',
      PINATA_GATEWAY_KEY: '',
      REDIS_URL: '',
      WORKERS_ENABLED: 'false',
      MILL_DEVICE_ID: 'gateway-test',
      PUBLIC_VERIFY_BASE_URL: 'https://jejakpangan.id',
      // Test tidak boleh bergantung pada Nominatim di internet.
      GEOCODER_URL: '',
    },
    // Test integrasi berbagi satu database dan satu antrean giling -- tidak
    // boleh jalan paralel satu sama lain.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // `npm run test:coverage` (CI, untuk SonarQube). Jalur di lcov ditulis
    // relatif ke root repo (Backend/src/...), karena SonarScanner jalan dari root.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js', 'scripts/**/*.mjs'],
      reporter: [['lcov', { projectRoot: '..' }], 'text-summary'],
      reportsDirectory: 'coverage',
    },
  },
});
