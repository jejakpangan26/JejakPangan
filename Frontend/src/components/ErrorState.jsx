// Komponen bersama untuk L17 ("galat jaringan umum"): dipakai layar yang
// memanggil API dan gagal, supaya pesannya dan tombol muat ulang konsisten
// di semua layar (R6, R5). Belum dipakai di layar mana pun sesi ini --
// disiapkan untuk Chat 4/5/6 saat menyambungkan data sungguhan.
export default function ErrorState({
  message = 'Tidak bisa memuat data. Periksa koneksi lalu coba lagi.',
  onRetry,
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-6 text-center rounded-xl border border-jp-hijau-garis bg-jp-krem">
      <p className="text-jp-hijau-tua">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-5 rounded-lg bg-jp-amber text-jp-hijau-tua font-medium hover:opacity-90 active:scale-[0.98] transition-all"
        >
          Muat ulang
        </button>
      )}
    </div>
  );
}
