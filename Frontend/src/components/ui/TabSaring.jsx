// Saringan satu pilihan di atas daftar, bergaris bawah seperti tab. Bisa
// digeser mendatar di HP. pilihan: [{ value, label, jumlah? }].
export default function TabSaring({ label, pilihan, nilai, onPilih }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-4 flex gap-x-4 overflow-x-auto border-b border-jp-hijau-garis px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      {pilihan.map((p) => {
        const aktif = p.value === nilai;
        return (
          <button
            key={p.value || 'semua'}
            type="button"
            aria-pressed={aktif}
            onClick={() => onPilih(p.value)}
            className={`min-h-[44px] shrink-0 whitespace-nowrap border-b-2 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-jp-amber ${
              aktif ? 'border-jp-hijau-tua font-bold text-jp-hijau-tua' : 'border-transparent text-jp-abu-teks hover:text-jp-hijau-tua'
            }`}
          >
            {p.label}
            {p.jumlah != null && <span className="ml-1.5 font-normal tabular-nums text-jp-abu-teks">{p.jumlah}</span>}
          </button>
        );
      })}
    </div>
  );
}
