// Ditulis ulang untuk status v1.2 (kontrak-api.md bagian 3, `routes/batches.js:55`,
// `services/batches.js:11-19`). 7 status: draft, queued, milling, iot_complete,
// on_chain_minted, distributed, rejected -- bukan status lama (pending, hashed,
// on_chain, in_transit, delivered) yang dipakai `utils/batchStatus.js` sebelumnya.
//
// Label persis sama dengan `LABEL_STATUS` di backend, supaya FE tidak perlu
// menerka -- meski `statusLabel` biasanya sudah dikirim langsung oleh backend
// per objek batch (R2 di user-flow.md), STATUS_LABEL di sini dipakai sebagai
// cadangan atau untuk tempat yang belum sempat memanggil API.
export const STATUS_LABEL = {
  draft: 'Draf (data sebelum PRD v1.2)',
  queued: 'Menunggu antrean giling',
  milling: 'Sedang digiling',
  iot_complete: 'Selesai diuji, menunggu pencatatan blockchain',
  on_chain_minted: 'Tercatat di blockchain',
  distributed: 'Diterima distributor',
  rejected: 'Ditolak',
  // Batch yang dibatalkan setelah tercatat on-chain (mis. batch uji gladi).
  // Disembunyikan dari daftar biasa; admin melihatnya lewat filter ini.
  burned: 'Di-burn (dibatalkan permanen)',
};

export function getStatusLabel(status) {
  return STATUS_LABEL[status] ?? status;
}

// Saringan status di atas daftar batch (admin dan pabrik). Label pendek supaya
// muat sebaris; label lengkapnya tetap tampil di status tiap batch.
export const SARING_STATUS = [
  { value: '', label: 'Semua' },
  { value: 'queued', label: 'Antre' },
  { value: 'milling', label: 'Digiling' },
  { value: 'iot_complete', label: 'Menunggu dicatat' },
  { value: 'on_chain_minted', label: 'Tercatat' },
  { value: 'distributed', label: 'Di distributor' },
  { value: 'rejected', label: 'Ditolak' },
  { value: 'burned', label: 'Di-burn' },
  { value: 'draft', label: 'Draf' },
  { value: 'uji', label: 'Batch uji' },
];

// Parameter GET /batches untuk satu tab saringan. Tab status hanya berisi batch
// biasa supaya jumlahnya sama dengan Ringkasan; batch uji punya tab sendiri dan
// tetap ikut di "Semua".
export function paramSaring(nilai) {
  if (!nilai) return {};
  if (nilai === 'uji') return { isTest: true };
  return { status: nilai, isTest: false };
}

// Nada TandaStatus per status batch; kelompoknya sama dengan getStatusStyle.
const NADA_STATUS = {
  queued: 'proses',
  milling: 'proses',
  iot_complete: 'proses',
  on_chain_minted: 'hijau',
  distributed: 'hijau',
  rejected: 'merah',
  burned: 'merah',
};

export function nadaStatus(status) {
  return NADA_STATUS[status] ?? 'abu';
}

// Kelompok warna pill status, persis user-flow.md R13 ("Warna pill status
// batch, per kelompok"). Bentuk kembalian {bg,text,border,dot} dipakai
// StatusPill (components/pabrik/StatusPill.jsx, Chat 4).
export function getStatusStyle(status) {
  switch (status) {
    // Berproses: queued, milling, iot_complete
    case 'queued':
    case 'milling':
    case 'iot_complete':
      return {
        bg: 'bg-jp-amber-muda',
        text: 'text-jp-hijau-tua',
        border: 'border-jp-hijau-garis',
        dot: 'bg-jp-hijau-tua',
      };

    // Selesai: on_chain_minted, distributed
    case 'on_chain_minted':
    case 'distributed':
      return {
        bg: 'bg-jp-hijau-tua',
        text: 'text-jp-krem',
        border: 'border-jp-hijau-tua',
        dot: 'bg-jp-krem',
      };

    // Gagal: rejected (semua sumber -- quality, distributor, cancelled), dan
    // burned (dibatalkan permanen setelah tercatat on-chain)
    case 'rejected':
    case 'burned':
      return {
        bg: 'bg-jp-merah-tanah',
        text: 'text-jp-krem',
        border: 'border-jp-merah-tanah',
        dot: 'bg-jp-krem',
      };

    // Arsip: draft (data sebelum PRD v1.2, baca saja)
    case 'draft':
      return {
        bg: 'bg-jp-hijau-muda',
        text: 'text-jp-hijau-sekunder',
        border: 'border-jp-hijau-garis',
        dot: 'bg-jp-hijau-sekunder',
      };

    // Status tak dikenal -- seharusnya tidak terjadi kalau backend konsisten
    // dengan enum kontrak-api.md bagian 3. Dipakai juga untuk status lama
    // (pending/hashed/on_chain/in_transit/delivered) dari layar pra-v1.2.
    default:
      return {
        bg: 'bg-jp-hijau-muda',
        text: 'text-jp-hijau-sekunder',
        border: 'border-jp-hijau-garis',
        dot: 'bg-jp-hijau-sekunder',
      };
  }
}
