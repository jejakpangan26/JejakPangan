# Backend — JejakPangan

Folder ini belum diisi. Begitu berisi `package.json`, folder ini otomatis ikut
ter-install saat `npm install` dijalankan di root (npm workspaces) — tidak perlu
mengubah konfigurasi apa pun.

## Cara memulai (Node.js)

Dijalankan dari **root** repo, bukan dari dalam folder ini:

```bash
npm init -y --workspace Backend
npm install express --workspace Backend
```

Lalu tambahkan script `dev` di `Backend/package.json`, misalnya:

```json
"scripts": { "dev": "node --watch src/index.js" }
```

Setelah itu `npm run dev` di root akan menyalakan Frontend dan Backend sekaligus.

## Catatan stack

Rencana: Node.js untuk API, ingestion data sensor, dan integrasi blockchain.
Transformasi data berat sebaiknya didorong ke database (SQL di TimescaleDB)
daripada diproses di memori Node.
