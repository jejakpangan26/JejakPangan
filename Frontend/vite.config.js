import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  // JejakPangan selalu di 5177; 5173 dipakai proyek lain (XenoWallet) di
  // laptop yang sama. strictPort: gagal dengan jelas, bukan pindah port diam-diam
  // (origin harus cocok dengan CORS_ORIGINS dan SIWE_* di Backend/.env).
  server: {
    port: 5177,
    strictPort: true,
  },
  // `npm run test:coverage` (CI, untuk SonarQube). Jalur di lcov ditulis
  // relatif ke root repo (Frontend/src/...), karena SonarScanner jalan dari root.
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/main.jsx'],
      reporter: [['lcov', { projectRoot: '..' }], 'text-summary'],
      reportsDirectory: 'coverage',
    },
  },
})