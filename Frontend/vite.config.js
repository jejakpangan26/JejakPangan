import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    port: 5173,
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