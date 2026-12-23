import { useState } from 'react';
import { createPortal } from 'react-dom';
import { UploadCloud, Printer, Download, RefreshCw, ExternalLink } from 'lucide-react';
import Kartu, { JudulSeksi } from '../../ui/Kartu';
import Tombol from '../../ui/Tombol';
import { kelasTombol } from '../../ui/kelas';
import Banner from '../../ui/Banner';
import api from '../../../services/api';
import { formatDate, formatDateTime, formatWeight } from '../../../utils/format';
import { labelJenis } from '../../../utils/mesin';
import { isiLabel } from '../../../utils/labelKemasan';
import { unduhLabelPng } from '../../../services/labelPng';
import logo from '../../../assets/logo.png';

// Bagian halaman detail batch (L09) selain mutu dan aksi. Dipecah dari
// pages/pabrik/DetailBatch.jsx; panggilan API dan kondisinya tidak berubah.

const EVENT_LABEL = {
  created: 'Batch dibuat',
  queued: 'Masuk antrean',
  milling_started: 'Mulai digiling',
  milling_finish_requested: '"Giling Selesai" ditekan',
  iot_result: 'Hasil sensor diterima',
  quality_input: 'Parameter mutu diisi manual',
  graded: 'Kelas mutu ditentukan',
  milling_finished: 'Giling selesai',
  metadata_pinned: 'Metadata disimpan ke IPFS',
  hashed: 'Data di-hash',
  committed: 'Tercatat di blockchain',
  commit_failed: 'Pencatatan blockchain gagal',
  handoff: 'Serah terima ke distributor',
  rejected: 'Batch ditolak',
  cancelled: 'Batch dibatalkan',
  burned: 'Batch di-burn (dibatalkan permanen)',
};

function Info({ label, value, full }) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <dt className="text-xs text-jp-abu-teks">{label}</dt>
      <dd className="mt-0.5 break-words text-jp-tinta">{value || '-'}</dd>
    </div>
  );
}

export function BagianData({ batch }) {
  return (
    <Kartu as="section" aria-labelledby="judul-data">
      <JudulSeksi id="judul-data">Data batch</JudulSeksi>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3">
        <Info label="Jenis beras" value={labelJenis(batch)} />
        <Info label="Mesin" value={batch.machine?.label ?? '-'} />
        <Info label="Varietas" value={batch.riceVariety} />
        <Info label="Tanggal panen" value={formatDate(batch.harvestDate)} />
        <Info label="Petani" value={batch.farmer ? `${batch.farmer.farmerName ?? '(nama tersembunyi)'}` : '-'} />
        <Info label="Berat input" value={formatWeight(batch.weightKg)} />
        <Info label="Berat hasil IoT" value={formatWeight(batch.iotWeightKg)} />
        <Info label="Desa" value={batch.farmer?.villageName ?? '-'} />
        <Info label="Ukuran kemasan" value={batch.packageSizeKg ? `${batch.packageSizeKg} kg` : '-'} />
        <Info label="Jumlah kemasan" value={batch.unitCount ?? '-'} />
        {batch.millName && <Info label="Nama penggilingan" value={batch.millName} />}
        {batch.partnerBatchNo && <Info label="Nomor batch mitra" value={batch.partnerBatchNo} />}
        {batch.notes && <Info label="Catatan" value={batch.notes} full />}
      </dl>
    </Kartu>
  );
}

export function BagianFoto({ batchId, photos, actions, onUploaded }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files);
    e.target.value = null;
    if (files.length === 0) return;

    setError('');
    setUploading(true);
    const fd = new FormData();
    files.forEach((f) => fd.append('photos', f));
    try {
      await api.post(`/batches/${batchId}/photos`, fd);
      onUploaded();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
    }
  };

  if (photos.length === 0 && !actions.includes('uploadPhotos')) return null;

  return (
    <Kartu as="section" id="bagian-foto" aria-labelledby="judul-foto" className="scroll-mt-24">
      <JudulSeksi
        id="judul-foto"
        aksi={
          actions.includes('uploadPhotos') && (
            <label
              className={kelasTombol({
                varian: 'kedua',
                ukuran: 'kecil',
                className: `cursor-pointer ${uploading ? 'pointer-events-none opacity-60' : ''}`,
              })}
            >
              <UploadCloud aria-hidden="true" className="size-4" />
              {uploading ? 'Mengunggah...' : 'Tambah foto'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploading}
                onChange={handleFiles}
              />
            </label>
          )
        }
      >
        Foto kemasan
      </JudulSeksi>
      {error && (
        <Banner nada="galat" ringkas className="mb-3">
          {error}
        </Banner>
      )}
      {photos.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((p) => (
            <a key={p.cid} href={p.url} target="_blank" rel="noreferrer" className="block aspect-square overflow-hidden rounded-xl border border-jp-hijau-garis">
              <img src={p.url} alt="Foto kemasan" className="size-full object-cover transition-transform hover:scale-105" />
            </a>
          ))}
        </div>
      ) : (
        <p className="text-sm text-jp-abu-teks">Belum ada foto.</p>
      )}
    </Kartu>
  );
}

function shorten(hash) {
  if (!hash || hash.length < 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`;
}

export function BagianBlockchain({ batch, actions, onCommitted }) {
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState('');

  const lastCommitFailed = (batch.history ?? [])
    .filter((h) => h.eventType === 'commit_failed')
    .slice(-1)[0];

  const handleCommit = async () => {
    setError('');
    setCommitting(true);
    try {
      await api.post(`/batches/${batch.batchId}/commit`);
      onCommitted();
    } catch (err) {
      setError(err.friendlyMessage || 'Gagal mencatat ke blockchain.');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <Kartu as="section" id="bagian-blockchain" aria-labelledby="judul-blockchain" className="scroll-mt-24">
      <JudulSeksi id="judul-blockchain">Blockchain</JudulSeksi>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Info label="Jaringan" value={batch.chain?.network} />
        <div>
          <dt className="text-xs text-jp-abu-teks">Hash transaksi</dt>
          <dd className="mt-0.5 font-mono text-[13px] text-jp-ungu">{batch.chain?.txHash ? shorten(batch.chain.txHash) : '-'}</dd>
        </div>
      </dl>
      {batch.chain?.explorerUrl && (
        <a
          href={batch.chain.explorerUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-jp-hijau-tua underline underline-offset-4"
        >
          Lihat di explorer <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      )}

      {(batch.chain?.lastCommitError || lastCommitFailed) && (
        <Banner nada="galat" ringkas className="mt-3">
          Percobaan terakhir gagal: {batch.chain?.lastCommitError || lastCommitFailed?.payload?.message || 'Lihat riwayat.'}
        </Banner>
      )}

      {actions.includes('commit') && (
        <div className="mt-4">
          {error && (
            <Banner nada="galat" ringkas className="mb-2">
              {error}
            </Banner>
          )}
          <Tombol varian="aksen" ukuran="kecil" onClick={handleCommit} disabled={committing}>
            <RefreshCw aria-hidden="true" className={`size-4 ${committing ? 'animate-spin' : ''}`} />
            {committing ? 'Mencoba...' : 'Coba lagi pencatatan blockchain'}
          </Tombol>
        </div>
      )}
    </Kartu>
  );
}

// Label kemasan (D12): QR, varietas, jenis beras, berat per kemasan, tanggal
// panen, logo. Satu lembar A4 berisi 10 label sama (2 x 5, tiap label
// 90 x 50 mm) dengan garis potong putus-putus. Gambar QR memakai URL yang
// sama dengan pratinjau di layar, jadi sudah termuat saat dicetak. Isi label
// dari utils/labelKemasan.js, sama dengan unduhan PNG (services/labelPng.js).
const JUMLAH_LABEL = 10;

function LembarLabel({ batch }) {
  const isi = isiLabel(batch);
  return createPortal(
    <div aria-hidden="true" className="jp-lembar-label grid-cols-[90mm_90mm] gap-[4mm] font-body text-jp-tinta">
      {Array.from({ length: JUMLAH_LABEL }, (_, i) => (
        <div
          key={i}
          className="flex h-[50mm] w-[90mm] break-inside-avoid items-center gap-[3mm] border border-dashed border-jp-hijau-nonaktif p-[3mm]"
        >
          <img src={batch.qr.pngUrl} alt="" className="size-[38mm] shrink-0" />
          <div className="flex h-full min-w-0 flex-1 flex-col justify-between py-[1mm]">
            <div className="flex items-center gap-[1.5mm]">
              <img src={logo} alt="" className="size-[5mm]" />
              <span className="font-heading text-[9pt] font-bold text-jp-hijau-tua">JejakPangan</span>
            </div>
            <div>
              <p className="font-heading text-[14pt] font-bold leading-tight">{isi.varietas}</p>
              <p className="text-[8pt] text-jp-abu-teks">{isi.jenis}</p>
            </div>
            <dl className="text-[8pt] leading-snug">
              <div className="flex gap-[1.5mm]">
                <dt className="text-jp-abu-teks">Berat</dt>
                <dd className="font-semibold">{isi.berat}</dd>
              </div>
              <div className="flex gap-[1.5mm]">
                <dt className="text-jp-abu-teks">Panen</dt>
                <dd className="font-semibold">{isi.panen}</dd>
              </div>
            </dl>
            <p className="text-[6.5pt] leading-tight text-jp-abu-teks">{isi.catatan}</p>
          </div>
        </div>
      ))}
    </div>,
    document.body
  );
}

// Penanda di <html> hanya selama dialog cetak terbuka (index.css), supaya
// yang tercetak lembar label, bukan halaman detail.
function cetakLabel() {
  const html = document.documentElement;
  const selesai = () => {
    html.classList.remove('jp-cetak-label');
    window.removeEventListener('afterprint', selesai);
  };
  html.classList.add('jp-cetak-label');
  window.addEventListener('afterprint', selesai);
  window.print();
}

export function BagianQr({ batch }) {
  const [mengunduh, setMengunduh] = useState(false);
  const [galatUnduh, setGalatUnduh] = useState('');

  const unduh = async () => {
    setGalatUnduh('');
    setMengunduh(true);
    try {
      await unduhLabelPng(batch);
    } catch {
      setGalatUnduh('Label tidak bisa dibuat. Periksa koneksi lalu coba lagi.');
    } finally {
      setMengunduh(false);
    }
  };

  return (
    <Kartu as="section" id="bagian-qr" aria-labelledby="judul-qr" className="scroll-mt-24">
      <JudulSeksi id="judul-qr">QR & label</JudulSeksi>
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-2xl border border-jp-hijau-garis bg-jp-putih p-3">
          <img src={batch.qr.pngUrl} alt={`QR batch ID token #${batch.tokenId}`} className="size-44" />
        </div>
        <p className="text-center text-xs text-jp-abu-teks">
          ID token #{batch.tokenId}: nomor global di QR dan blockchain, berbeda dengan nomor batch Anda.
        </p>
        <div className="flex w-full flex-col gap-2 sm:flex-row lg:flex-col xl:flex-row">
          <Tombol onClick={unduh} disabled={mengunduh} varian="kedua" ukuran="kecil" className="flex-1">
            <Download aria-hidden="true" className="size-4" /> {mengunduh ? 'Menyiapkan...' : 'Unduh PNG'}
          </Tombol>
          <Tombol onClick={cetakLabel} ukuran="kecil" className="flex-1">
            <Printer aria-hidden="true" className="size-4" /> Cetak label
          </Tombol>
        </div>
        <p className="text-center text-xs text-jp-abu-teks">
          PNG berisi 1 label 9 x 5 cm (300 dpi). Cetak: 1 lembar A4 berisi {JUMLAH_LABEL} label.
        </p>
        {galatUnduh && (
          <p role="alert" className="text-center text-xs font-medium text-jp-merah-tanah">
            {galatUnduh}
          </p>
        )}
      </div>
      <LembarLabel batch={batch} />
    </Kartu>
  );
}

export function BagianRiwayat({ history }) {
  if (!history || history.length === 0) return null;
  const urut = [...history].reverse();
  return (
    <Kartu as="section" aria-labelledby="judul-riwayat">
      <JudulSeksi id="judul-riwayat">Riwayat</JudulSeksi>
      <ol className="relative flex flex-col gap-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-jp-hijau-garis">
        {urut.map((event, i) => {
          const gagal = ['commit_failed', 'rejected', 'cancelled', 'burned'].includes(event.eventType);
          return (
            <li key={`${event.eventType}-${event.createdAt}`} className="relative flex gap-3 pl-0">
              <span
                aria-hidden="true"
                className={`relative z-10 mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-jp-putih ${
                  gagal ? 'bg-jp-merah-tanah' : i === 0 ? 'bg-jp-amber' : 'bg-jp-hijau-tua'
                }`}
              />
              <div className="min-w-0">
                <p className={`text-sm font-medium ${gagal ? 'text-jp-merah-tanah' : 'text-jp-tinta'}`}>
                  {EVENT_LABEL[event.eventType] ?? event.eventType}
                </p>
                <p className="text-xs text-jp-abu-teks">
                  {formatDateTime(event.createdAt)}
                  {event.actorName ? ` · ${event.actorName}` : ''}
                </p>
                {event.explorerUrl && (
                  <a
                    href={event.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-medium text-jp-hijau-tua underline underline-offset-2"
                  >
                    Lihat transaksi
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Kartu>
  );
}
