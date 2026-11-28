import { defineConfig } from 'cypress';

// Test end-to-end terhadap aplikasi utuh: Backend menyajikan build Frontend
// (FRONTEND_DIST), sama seperti di hosting. Cara menjalankan: e2e/README.md.
//
// Akun login berasal dari Backend/db/seed.mjs dan HANYA boleh ada di database
// CI atau database lokal yang di-seed, tidak pernah di production.
export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:5000',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    // Ukuran layar laptop: dashboard admin dipakai di desktop.
    viewportWidth: 1280,
    viewportHeight: 800,
    video: false,
    screenshotOnRunFailure: true,
    defaultCommandTimeout: 10_000,
    retries: { runMode: 1, openMode: 0 },
  },
  env: {
    ADMIN_PHONE: '081234567004',
    ADMIN_PIN: '123456',
  },
});
