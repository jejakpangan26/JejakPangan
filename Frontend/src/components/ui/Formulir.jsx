import { ChevronDown } from 'lucide-react';
import Seksi from './Seksi';

// Potongan formulir layar internal: bagian berjudul, isian berlabel, bagian
// terlipat untuk isian opsional, dan bilah simpan yang menempel di bawah.

export function BagianForm({ judul, keterangan, nomor, children, className = '' }) {
  return (
    <Seksi as="fieldset" className={className}>
      <legend className="sr-only">{judul}</legend>
      <div aria-hidden="true" className="mb-4">
        <p className="font-heading text-lg font-bold text-jp-tinta">
          {nomor && `${nomor}. `}
          {judul}
        </p>
        {keterangan && <p className="mt-0.5 text-sm text-jp-abu-teks">{keterangan}</p>}
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </Seksi>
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
    <Seksi as="div" className="pt-0!">
      <button
        type="button"
        aria-expanded={terbuka}
        aria-controls={id}
        onClick={() => onUbah(!terbuka)}
        className="flex min-h-[64px] w-full items-center justify-between gap-3 py-3 text-left focus-visible:outline-2 focus-visible:outline-jp-amber"
      >
        <span className="min-w-0">
          <span className="block font-heading text-lg font-bold text-jp-tinta">{judul}</span>
          {ringkasan && <span className="block text-sm text-jp-abu-teks">{ringkasan}</span>}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-5 shrink-0 text-jp-hijau-sekunder transition-transform ${terbuka ? 'rotate-180' : ''}`}
        />
      </button>
      <div id={id} hidden={!terbuka} className="flex flex-col gap-5 pb-2 pt-2">
        {children}
      </div>
    </Seksi>
  );
}

// Bilah tombol simpan. Di HP menempel di atas menu bawah, di desktop di
// dasar layar, selama formulir masih terlihat.
export function BilahSimpan({ children, keterangan }) {
  return (
    <div className="sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 md:bottom-0">
      <div className="flex flex-col gap-2 border-t border-jp-hijau-tua bg-jp-krem py-3 sm:flex-row sm:items-center sm:justify-between">
        {keterangan && <p className="px-1 text-xs text-jp-abu-teks sm:text-sm">{keterangan}</p>}
        <div className="flex flex-col gap-2 sm:ml-auto sm:flex-row">{children}</div>
      </div>
    </div>
  );
}
