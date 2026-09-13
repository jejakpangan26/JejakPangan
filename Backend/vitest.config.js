import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Env untuk test disetel di sini supaya test bisa jalan di mesin mana pun
    // dan di CI tanpa perlu file .env -- termasuk di laptop anggota tim yang
    // baru clone repo.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/jejakpangan_test',
      JWT_SECRET: 'secret-khusus-test-minimal-32-karakter-ya',
      IOT_API_KEY: 'test-iot-key',
      CHAIN_MODE: 'simulated',
      AUTH_PROVIDER: 'phone_pin',
    },
  },
});
