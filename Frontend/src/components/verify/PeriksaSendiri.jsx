import { useState } from 'react';
import { AlertTriangle, CheckCircle2, MinusCircle, ShieldCheck, XCircle } from 'lucide-react';
import { periksaMandiri } from '../../services/periksaMandiri';
import { CHAIN_ID_JARINGAN, CONTRACT_RESMI, EXPLORER } from '../../utils/verifikasiMandiri';

// "Periksa sendiri" di halaman verifikasi (L03). Badge di atas halaman adalah
// putusan server JejakPangan. Panel ini memeriksa ulang di browser konsumen:
// catatan contract dibaca lewat RPC publik, metadata IPFS dicocokkan CID-nya,
// lalu hash dihitung ulang (services/periksaMandiri.js).

const IKON = { ok: CheckCircle2, gagal: XCircle, peringatan: AlertTriangle, lewati: MinusCircle };
const WARNA = {
  ok: 'text-jp-hijau-tua',
  gagal: 'text-jp-merah-tanah',
  peringatan: 'text-jp-amber-teks',
  lewati: 'text-jp-hijau-sekunder',
};

const KESIMPULAN = {
  cocok: {
    teks: 'Cocok. Data di halaman ini sama dengan yang terkunci di blockchain dan IPFS.',
    kelas: 'bg-jp-hijau-tua text-jp-krem',
  },
  dibatalkan: {
    teks: 'Terbukti di blockchain: batch ini sudah di-burn dan tidak berlaku.',
    kelas: 'bg-jp-merah-tanah text-jp-krem',
  },
  tidak_cocok: {
    teks: 'TIDAK COCOK. Jangan jadikan data di halaman ini sebagai jaminan.',
    kelas: 'bg-jp-merah-tanah text-jp-krem',
  },
  gagal: {
    teks: 'Pemeriksaan belum selesai karena jaringan bermasalah. Coba lagi sebentar.',
    kelas: 'bg-jp-amber-muda text-jp-hijau-tua',
  },
  tidak_didukung: {
    teks: 'Batch ini tidak dicatat di jaringan publik, jadi tidak bisa diperiksa dari browser.',
    kelas: 'bg-jp-amber-muda text-jp-hijau-tua',
  },
};

const NAMA_JARINGAN = { amoy: 'Polygon Amoy', polygon: 'Polygon' };

export default function PeriksaSendiri({ verify }) {
  const [status, setStatus] = useState('siap'); // siap | memeriksa | selesai
  const [hasil, setHasil] = useState(null);

  const jaringan = verify.blockchain?.network;
  const chainId = CHAIN_ID_JARINGAN[jaringan];
  const contract = CONTRACT_RESMI[chainId];
  const explorer = EXPLORER[chainId];

  const jalankan = async () => {
    setStatus('memeriksa');
    try {
      setHasil(await periksaMandiri(verify));
    } catch (err) {
      setHasil({ kesimpulan: 'gagal', langkah: [{ id: 'galat', judul: 'Pemeriksaan', status: 'gagal', detail: err.message }] });
    } finally {
      setStatus('selesai');
    }
  };

  const ringkas = hasil ? KESIMPULAN[hasil.kesimpulan] ?? KESIMPULAN.gagal : null;

  return (
    <div className="rounded-xl border border-jp-hijau-garis bg-jp-krem p-4">
      <h2 className="text-sm font-bold text-jp-hijau-sekunder uppercase tracking-wide mb-2">Periksa sendiri</h2>
      <p className="text-sm text-jp-hijau-tua">
        Tidak perlu percaya pada server kami. Browser Anda membaca catatan batch ini langsung dari blockchain{' '}
        {NAMA_JARINGAN[jaringan] ?? jaringan}, mengambil metadata IPFS-nya, lalu menghitung ulang sidik digitalnya (SHA-256).
      </p>

      <button
        type="button"
        onClick={jalankan}
        disabled={status === 'memeriksa'}
        className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-jp-hijau-tua px-4 text-sm font-bold text-jp-krem hover:opacity-90 disabled:opacity-70"
      >
        {status === 'memeriksa' ? (
          <span className="size-4 animate-spin rounded-full border-2 border-jp-krem border-t-transparent" aria-hidden="true" />
        ) : (
          <ShieldCheck aria-hidden="true" className="size-4" />
        )}
        {status === 'memeriksa' ? 'Memeriksa...' : status === 'selesai' ? 'Periksa ulang' : 'Periksa sekarang'}
      </button>

      <div aria-live="polite">
        {ringkas && status !== 'memeriksa' && (
          <div className="mt-4 flex flex-col gap-3">
            <p className={`rounded-lg p-3 text-sm font-medium ${ringkas.kelas}`}>{ringkas.teks}</p>
            <ol className="flex flex-col gap-3">
              {hasil.langkah.map((l) => {
                const Ikon = IKON[l.status] ?? MinusCircle;
                const beda = (l.banding ?? []).filter((b) => !b.cocok);
                return (
                  <li key={l.id} className="flex gap-2.5">
                    <Ikon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${WARNA[l.status] ?? ''}`} />
                    <div className="min-w-0 text-sm">
                      <p className="font-medium text-jp-hijau-tua">{l.judul}</p>
                      <p className="text-jp-hijau-sekunder break-words">{l.detail}</p>
                      {beda.length > 0 && (
                        <ul className="mt-1 text-xs text-jp-merah-tanah">
                          {beda.map((b) => (
                            <li key={b.label}>
                              {b.label}: tampil {b.tampil}, tercatat {b.terkunci}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {explorer && contract && (
        <p className="mt-4 text-xs leading-relaxed text-jp-hijau-sekunder">
          Ingin mengecek tanpa situs ini? Buka{' '}
          <a href={`${explorer}/address/${contract}#readContract`} target="_blank" rel="noreferrer" className="text-jp-hijau-tua underline">
            contract di PolygonScan
          </a>{' '}
          (fungsi verifyBatch, nomor {verify.batchId})
          {hasil?.ipfsCid && (
            <>
              {' '}
              dan{' '}
              <a href={`https://dweb.link/ipfs/${hasil.ipfsCid}`} target="_blank" rel="noreferrer" className="text-jp-hijau-tua underline">
                metadata di gateway IPFS publik
              </a>
            </>
          )}
          .
        </p>
      )}
    </div>
  );
}
