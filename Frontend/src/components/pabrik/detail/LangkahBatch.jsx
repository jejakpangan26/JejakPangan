import { Check, X } from 'lucide-react';
import { hitungLangkah, langkahUntuk } from '../../../utils/detailBatch';

// Garis waktu perjalanan batch di halaman detail. Tahap dihitung di
// utils/detailBatch.js.
export default function LangkahBatch({ batch }) {
  const { selesaiSampai, sedang, gagal } = hitungLangkah(batch);
  const daftar = langkahUntuk(batch);
  const labelGagal = batch.status === 'burned' ? 'Di-burn' : 'Ditolak';

  return (
    <ol aria-label="Tahap batch" className="flex items-start">
      {daftar.map((langkah, i) => {
        const selesai = i <= selesaiSampai;
        const berjalan = i === sedang;
        const ditolak = i === gagal;
        const keadaan = ditolak ? 'ditolak' : selesai ? 'selesai' : berjalan ? 'sedang berjalan' : 'belum';

        let bulatan = 'border-2 border-jp-hijau-garis bg-jp-putih text-jp-abu-teks';
        if (selesai) bulatan = 'bg-jp-hijau-tua text-jp-krem';
        if (berjalan) bulatan = 'border-2 border-jp-amber bg-jp-amber-muda text-jp-hijau-tua';
        if (ditolak) bulatan = 'bg-jp-merah-tanah text-jp-krem';

        return (
          <li key={langkah.label} className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            {i < daftar.length - 1 && (
              <span
                aria-hidden="true"
                className={`absolute left-1/2 top-[13px] h-0.5 w-full ${i < selesaiSampai ? 'bg-jp-hijau-tua' : 'bg-jp-hijau-garis'}`}
              />
            )}
            <span className={`relative z-10 flex size-7 items-center justify-center rounded-full text-xs font-bold ${bulatan}`}>
              {selesai && <Check aria-hidden="true" className="size-4" strokeWidth={3} />}
              {ditolak && <X aria-hidden="true" className="size-4" strokeWidth={3} />}
              {!selesai && !ditolak && (
                berjalan ? (
                  <span className="size-2 animate-pulse rounded-full bg-jp-amber motion-reduce:animate-none" />
                ) : (
                  <span>{i + 1}</span>
                )
              )}
            </span>
            <span
              className={`mt-2 px-0.5 text-[11px] leading-tight sm:text-xs ${
                ditolak
                  ? 'font-semibold text-jp-merah-tanah'
                  : berjalan || selesai
                    ? 'font-medium text-jp-tinta'
                    : 'text-jp-abu-teks'
              }`}
            >
              {ditolak ? labelGagal : langkah.label}
              <span className="sr-only">: {keadaan}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
