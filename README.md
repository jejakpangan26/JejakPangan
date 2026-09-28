# JejakPangan

Monorepo berisi tiga bagian yang tetap terpisah, tapi dikelola dari satu tempat:

```
JejakPangan/
├── Frontend/      React + Vite + Tailwind
├── Backend/       API, ingestion data, integrasi blockchain
├── Blockchain/    Smart contract ERC-1155 JejakPanganBatch (Hardhat 3)
├── scripts/       Helper untuk menjalankan workspace
└── package.json   Root workspace — satu pintu untuk semuanya
```

## Setup (untuk QA / anggota baru)

Butuh **Node.js 20.19+** dan **npm 10+**. Cek dengan `node -v` dan `npm -v`.

```bash
git clone <url-repo>
cd JejakPangan
npm install
```

**Cukup itu.** Satu `npm install` di root memasang dependensi Frontend, Backend,
dan Blockchain sekaligus — tidak perlu masuk ke tiap folder satu per satu.

## Menjalankan

Semua perintah dijalankan dari **root**:

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menyalakan semua service sekaligus (Frontend + Backend) |
| `npm run dev:fe` | Frontend saja |
| `npm run dev:be` | Backend saja |
| `npm run build` | Build semua workspace yang punya script `build` |
| `npm run lint` | Lint semua workspace yang punya script `lint` |
| `npm run test` | Test semua workspace yang punya script `test` |
| `npm run clean` | Hapus semua `node_modules` dan hasil build |

Workspace yang belum dibuat akan dilewati secara otomatis, bukan menggagalkan
perintah. Jadi `npm run dev` tetap jalan meski Backend dan Blockchain masih kosong.

## Menambah dependency

Dijalankan dari root, arahkan ke workspace tujuan dengan `--workspace`:

```bash
npm install axios --workspace Frontend
npm install express --workspace Backend
npm install -D vitest --workspace Backend
```

Untuk tool yang dipakai seluruh repo (prettier, husky, dsb.):

```bash
npm install -D prettier -w
```

## Aturan penting

- **Jangan jalankan `npm install` di dalam `Frontend/`, `Backend/`, atau
  `Blockchain/`.** Itu membuat `node_modules` dan `package-lock.json` terpisah
  yang menyimpang dari lockfile root. Selalu dari root dengan `--workspace`.
- **Hanya ada satu `package-lock.json`**, yaitu di root. File itu harus di-commit
  supaya versi dependensi QA persis sama dengan versi tim.
- **File `.env` tidak di-commit.** Setiap workspace yang butuh env sebaiknya
  menyertakan `.env.example` — file itu dikecualikan dari `.gitignore`.
