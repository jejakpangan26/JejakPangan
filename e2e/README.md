# Test end-to-end (Cypress)

Menguji aplikasi utuh di browser: Backend menyajikan build Frontend, sama seperti
di hosting. Di CI dijalankan job **E2E (Cypress)** (`.github/workflows/cicd.yml`)
terhadap database Postgres yang dibuat dan dibuang di setiap run.

Folder ini **sengaja di luar npm workspaces**. Binary Cypress berukuran ratusan
MB; kalau ikut workspace, binary itu ikut terpasang saat build di hosting.

## Menjalankan di laptop

Butuh database **lokal** yang sudah di-migrate dan di-seed. Jangan pakai
database production: spec `admin.cy.js` login dengan akun seed (PIN `123456`).

```bash
# 1. Build Frontend dengan API relatif (satu origin dengan Backend)
VITE_API_URL=/api/v1 npm run build --workspace Frontend

# 2. Jalankan Backend yang menyajikan Frontend
FRONTEND_DIST=Frontend/dist PORT=5000 node Backend/src/index.js

# 3. Di terminal lain
cd e2e
npm install
npm test            # headless
npm run open        # mode interaktif
```

PowerShell (Windows):

```powershell
$env:VITE_API_URL = '/api/v1'; npm run build --workspace Frontend
$env:FRONTEND_DIST = 'Frontend/dist'; $env:PORT = '5000'; node Backend/src/index.js
```

Hanya halaman publik (aman untuk database mana pun, tidak mengubah data):

```bash
npx cypress run --spec cypress/e2e/publik.cy.js
```

### Jebakan di Windows

- **Git Bash mengubah `/api/v1` menjadi `C:/Program Files/Git/api/v1`** saat
  diteruskan ke program Windows, termasuk lewat variabel env. Akibatnya
  halaman menampilkan "Tidak bisa terhubung ke server". Pakai PowerShell, atau
  awali perintah build dengan `MSYS_NO_PATHCONV=1`.
- **`Cypress.exe: bad option: --smoke-test`** berarti variabel
  `ELECTRON_RUN_AS_NODE=1` aktif (diwarisi dari proses berbasis Electron seperti
  VS Code). Jalankan dari terminal biasa, atau hapus variabel itu
  (`env -u ELECTRON_RUN_AS_NODE npx cypress run` di Git Bash).

## Spec

| Spec | Isi |
| --- | --- |
| `publik.cy.js` | health API, landing, halaman verifikasi untuk QR tidak terdaftar, dua cara masuk |
| `admin.cy.js` | PIN salah ditolak; login Admin Sistem lalu membuka Monitoring Alat IoT |
