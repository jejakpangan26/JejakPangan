# Blockchain — JejakPangan

Smart contract **`JejakPanganBatch`** (ERC-1155, OpenZeppelin v5) untuk Polygon
PoS, dikelola dengan Hardhat 3. Satu token per batch beras: `tokenId` = nomor
batch yang tercetak di QR, `amount` = jumlah kemasan dalam batch (PRD v1.2 §5.2).

```
contracts/JejakPanganBatch.sol        contract
test/JejakPanganBatch.test.js         15 test (mocha + ethers)
ignition/modules/JejakPanganBatch.js  modul deploy
ignition/parameters/amoy.example.json parameter admin/minter untuk Amoy
```

## Perintah

Dari root repo:

```bash
npm run build --workspace Blockchain   # compile (solc 0.8.34, EVM cancun)
npm test --workspace Blockchain        # jalankan test
```

## Apa yang berbeda dari kode di PRD v1.2, dan kenapa

Kode contract di PRD v1.2 tidak bisa dipakai apa adanya. Versi dengan perubahan
di bawah **sudah di-deploy ke Amoy (testnet)** pada 28 September 2026. Tetap
perlu ditinjau Hans sebelum mainnet; kalau ada yang diubah, cukup deploy ulang
ke alamat baru.

| # | Di PRD v1.2 | Di sini | Alasan |
|---|---|---|---|
| 1 | `addHandoff` didefinisikan dua kali | satu `addHandoff` | Dua fungsi dengan parameter sama gagal compile |
| 2 | `import .../security/ReentrancyGuard.sol` | `.../utils/ReentrancyGuard.sol` | Dipindah di OpenZeppelin v5; path lama tidak ada |
| 3 | hanya `confirmReceipt` (dipanggil distributor) | + `recordReceipt(batchId, holder, condition, reportHash)` ber-`MINTER_ROLE` | `confirmReceipt` mensyaratkan `msg.sender` memegang token: distributor harus punya wallet dan POL untuk gas. F-06 justru membuat distributor login lewat akun biasa dan backend yang memanggil contract. `confirmReceipt` tetap ada untuk distributor yang punya wallet |
| 4 | penolakan distributor (F-10) tidak punya fungsi | `recordReceipt(..., Defect, ...)` | Penolakan = serah terima dengan kondisi Defect + hash laporan |
| 5 | `constructor(address admin)` memberi admin + minter ke satu alamat | `constructor(address admin, address minter)` | Kunci minter ada di server (hot wallet). Kalau bocor, pemegangnya tidak boleh bisa memberi role ke alamat lain. Sebaiknya `admin` = multi-sig (Safe) |
| 6 | `require(..., "pesan")` | custom error (`BatchAlreadyMinted`, ...) | Gas lebih murah; backend menerjemahkannya ke pesan yang jelas |
| 7 | validasi hanya `unitCount > 0` | + tolak `dataHash` nol dan `ipfsCID` kosong | Batch tanpa hash/CID tidak bisa diverifikasi, tapi tetap mengunci `tokenId` selamanya |
| 8 | Polygon Mumbai | Polygon Amoy (chainId 80002) | Mumbai dimatikan April 2024 |
| 9 | EVM default | `evmVersion: cancun` | Default solc 0.8.34 adalah Osaka; opcode-nya belum tentu ada di Polygon PoS |

### Distributor tanpa wallet

`addHandoff` tetap memindahkan token. Kalau distributor tidak mendaftarkan
wallet, backend mengirim token ke **alamat kustodi** yang diturunkan dari ID
akunnya (`keccak256("jejakpangan:custody:<userId>")`, 20 byte terakhir).
Alamat itu tidak punya private key, jadi token berhenti di sana. Itu memang
cukup untuk pilot: distributor adalah titik akhir rantai yang dicatat (PRD
§1.4), dan PolygonScan tetap menunjukkan batch ada "di tangan" distributor mana.

### Burn batch uji tanpa fungsi burn

Contract ini tidak punya fungsi burn, dan catatan `mintBatch` memang tidak
bisa dihapus. Backend mem-burn batch uji dengan `safeTransferFrom` ERC-1155
biasa: wallet recorder (pemegang token sebelum serah terima) mengirim seluruh
unitnya ke `0x000000000000000000000000000000000000dEaD`. Alamat nol tidak
bisa dipakai karena OpenZeppelin menolaknya (`ERC1155InvalidReceiver`). Token
yang sudah diserahkan ke distributor tidak bisa di-burn dengan cara ini
(`ERC1155InsufficientBalance`). Ketiga perilaku ini diuji di
`test/JejakPanganBatch.test.js`. Frontend juga membaca `balanceOf(0x...dEaD,
tokenId)` untuk tombol "Periksa sendiri".

Kalau contract di-deploy ulang, perbarui juga `CONTRACT_RESMI` di
`Frontend/src/utils/verifikasiMandiri.js`. Browser memakai alamat itu, bukan
alamat yang dikirim server.

## Deploy ke Amoy

### Yang sedang aktif

| | |
|---|---|
| Contract | [`0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75`](https://amoy.polygonscan.com/address/0x310730054CD85bF31A9D37bE226Bd9BD23Cd4E75) |
| Tx deploy | [`0x78e56711…70e7`](https://amoy.polygonscan.com/tx/0x78e5671127f5a254e4d9e8cbb6dfb7a266ba0d6855a5ab63850a5bd9a99970e7), blok 48771160, 28 Sep 2026 |
| Admin (`DEFAULT_ADMIN_ROLE`) | `0x1363DAb7a3C12D40b43f6d58A60fda12dEf9C543` |
| Minter (`MINTER_ROLE`, juga deployer) | `0x866dC6D8e3120A108Ccc3a4f6ce8C5c2183Ade63` |
| Build | profil `production` (optimizer 200 runs), solc 0.8.34, cancun |
| Batch uji pertama | #53: mint, serah terima, dan konfirmasi terima tercatat; hash cocok dengan halaman verifikasi |

Biaya terukur di 30–32 gwei: deploy ≈0,064 POL, satu batch lengkap (mint +
serah terima + konfirmasi) ≈0,015 POL. Fee deploy dikunci di
`hardhat.config.js` (`ignition.maxFeePerGas`), karena saran fee RPC bisa di
atas 50 gwei dan jatah faucet hanya 0,1 POL per hari.

### Langkah deploy ulang

1. Siapkan dua alamat: **admin** (sebaiknya Safe multi-sig) dan **minter**
   (wallet operasional backend). Isi saldo POL minter dari
   [faucet Amoy](https://faucet.polygon.technology/).
2. Simpan RPC dan kunci deployer di keystore Hardhat, bukan di file:
   ```bash
   cd Blockchain
   npx hardhat keystore set AMOY_RPC_URL
   npx hardhat keystore set AMOY_PRIVATE_KEY
   ```
3. Salin `ignition/parameters/amoy.example.json` menjadi `amoy.json`, isi alamat
   admin dan minter, lalu:
   ```bash
   npm run deploy:amoy --workspace Blockchain
   ```
4. **Commit** folder `ignition/deployments/chain-80002/` yang terbentuk. Itu
   catatan alamat dan ABI yang benar-benar di-deploy.
5. Isi `Backend/.env`:
   ```
   CHAIN_MODE=polygon
   CHAIN_ID=80002
   CHAIN_RPC_URL=<RPC Amoy>
   CHAIN_CONTRACT_ADDRESS=<alamat hasil deploy>
   CHAIN_RECORDER_PRIVATE_KEY=<kunci wallet minter>
   ```

## Mencoba backend terhadap chain lokal

```bash
npx hardhat node                                          # terminal 1
npx hardhat ignition deploy ignition/modules/JejakPanganBatch.js --network localhost
```

Lalu jalankan test integrasi Backend dengan `TEST_CHAIN_MODE=polygon`, lihat
`Backend/README.md`. Seluruh alur (mint, serah terima, penolakan) sudah
diverifikasi dengan cara ini terhadap node Hardhat lokal.
