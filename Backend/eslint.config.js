import js from '@eslint/js';
import globals from 'globals';

// ESLint Backend (Node, ESM). Dijalankan CI lewat `npm run lint` di root.
export default [
  { ignores: ['node_modules/**', 'coverage/**', 'db/backup/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      // Parameter yang sengaja tidak dipakai ditandai awalan _ (mis. `_req`).
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
    },
  },
];
