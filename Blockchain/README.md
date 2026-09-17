# Blockchain — JejakPangan

Folder ini di-setup oleh tim blockchain.

- **Kalau tooling-nya berbasis Node** (Hardhat, Truffle, Foundry + skrip JS):
  cukup ada `package.json` di folder ini, dan dependensinya otomatis ikut
  ter-install saat `npm install` di root. Tidak ada konfigurasi tambahan.
- **Kalau tooling-nya di luar npm** (Foundry murni, dsb.): folder ini akan
  diabaikan oleh npm tanpa menimbulkan error, dan langkah instalasinya
  ditulis di file ini.

Artefak build (`artifacts/`, `cache/`, `out/`, `broadcast/`, `typechain-types/`)
sudah masuk `.gitignore` root.
