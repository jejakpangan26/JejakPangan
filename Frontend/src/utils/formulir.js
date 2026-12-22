// Bantuan formulir layar internal (dipakai components/ui/Formulir.jsx dan
// formulir Admin Pabrik).

// Atribut isian yang terhubung ke label dan pesan galatnya.
export function atributIsian(id, galat) {
  return {
    id,
    'aria-invalid': galat ? true : undefined,
    'aria-describedby': galat ? `${id}-galat` : undefined,
  };
}

// Gulir ke isian bergalat pertama di dalam `wadah`, lalu fokuskan.
// Ditunggu dua frame supaya pesan galat (dan bagian yang baru dibuka) sudah
// tergambar. Isian ditandai lewat data-galat="ya" oleh komponen Isian.
export function fokusGalatPertama(wadah) {
  if (!wadah) return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const isian = wadah.querySelector('[data-galat="ya"]');
      if (!isian) return;
      const kurangiGerak = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      isian.scrollIntoView({ behavior: kurangiGerak ? 'auto' : 'smooth', block: 'center' });
      const target = isian.querySelector('input, select, textarea, button');
      target?.focus({ preventScroll: true });
    })
  );
}

// Berapa isian opsional yang sudah diisi, untuk ringkasan bagian terlipat.
export function hitungTerisi(nilai) {
  return nilai.filter((v) => (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim() !== '')).length;
}
