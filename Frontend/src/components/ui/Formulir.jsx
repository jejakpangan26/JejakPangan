import { ChevronDown } from 'lucide-react';
import Kartu from './Kartu';

// Potongan formulir layar internal: bagian berjudul, isian berlabel, bagian
// terlipat untuk isian opsional, dan bilah simpan yang menempel di bawah.

export function BagianForm({ judul, keterangan, nomor, children, className = '' }) {
  return (
    <Kartu as="fieldset" className={`min-w-0 ${className}`}>
      <legend className="sr-only">{judul}</legend>
      <div aria-hidden="true" className="mb-5 flex items-start gap-3">
        {nomor && (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-jp-hijau-tua font-heading text-sm font-bold text-jp-krem">
            {nomor}
          </span>
        )}
        <div className="min-w-0">
          <p className="font-heading text-base font-bold leading-7 text-jp-tinta">{judul}</p>
          {keterangan && <p className="text-sm text-jp-abu-teks">{keterangan}</p>}
        </div>
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </Kartu>
  );
}

// `id` dipakai label (htmlFor) dan pesan galat (`${id}-galat`); pasangkan
// dengan atributIsian(id, galat) di elemen isiannya.
export function Isian({ id, label, galat, wajib, opsional, petunjuk, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-galat={galat ? 'ya' : undefined}>
      <label htmlFor={id} className="text-sm font-medium text-jp-tinta">
        {label}
        {wajib && (
          <span aria-hidden="true" className="ml-0.5 text-jp-merah-tanah">
            *
          </span>
        )}
        {opsional && <span className="ml-1.5 font-normal text-jp-abu-teks">(opsional)</span>}
      </label>
      {children}
      {petunjuk && !galat && <p className="text-xs text-jp-abu-teks">{petunjuk}</p>}
      {galat && (
        <p id={`${id}-galat`} className="text-xs font-medium text-jp-merah-tanah">
          {galat}
        </p>
      )}
    </div>
  );
}

// Bagian terlipat untuk isian opsional. Dikendalikan dari luar supaya bisa
// dibuka otomatis bila ada galat di dalamnya.
export function Lipatan({ id, judul, ringkasan, terbuka, onUbah, children }) {
  return (
    <Kartu padding="p-0" className="overflow-hidden">
      <button
        type="button"
        aria-expanded={terbuka}
        aria-controls={id}
        onClick={() => onUbah(!terbuka)}
        className="flex min-h-[64px] w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-jp-krem focus-visible:bg-jp-krem focus-visible:outline-none"
      >
        <span className="min-w-0">
          <span className="block font-heading text-base font-bold text-jp-tinta">{judul}</span>
          {ringkasan && <span className="block text-sm text-jp-abu-teks">{ringkasan}</span>}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-5 shrink-0 text-jp-hijau-sekunder transition-transform ${terbuka ? 'rotate-180' : ''}`}
        />
      </button>
      <div id={id} hidden={!terbuka} className="flex flex-col gap-5 border-t border-jp-hijau-garis/70 px-5 pt-5 pb-5">
        {children}
      </div>
    </Kartu>
  );
}

// Bilah tombol simpan. Di HP menempel di atas menu bawah, di desktop di
// dasar layar, selama formulir masih terlihat.
export function BilahSimpan({ children, keterangan }) {
  return (
    <div className="sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 md:bottom-4">
      <div className="flex flex-col gap-2 rounded-2xl border border-jp-hijau-garis/70 bg-jp-putih/95 p-3 shadow-jp-angkat backdrop-blur-md sm:flex-row sm:items-center sm:justify-between sm:p-4">
        {keterangan && <p className="px-1 text-xs text-jp-abu-teks sm:text-sm">{keterangan}</p>}
        <div className="flex flex-col gap-2 sm:ml-auto sm:flex-row">{children}</div>
      </div>
    </div>
  );
}
