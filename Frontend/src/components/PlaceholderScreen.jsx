// Dipakai layar yang route-nya sudah didaftarkan (Chat 3) tapi isinya belum
// dikerjakan (Chat 4/5). Bukan tampilan asli -- lihat user-flow.md bagian 5
// untuk spek masing-masing layar.
export default function PlaceholderScreen({ screenId, title, chat }) {
  return (
    <div className="min-h-screen bg-jp-krem flex items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <p className="text-xs font-bold tracking-widest uppercase text-jp-hijau-sekunder mb-2">
          {screenId}
        </p>
        <h1 className="font-['Stack_Sans_Headline'] font-bold text-xl text-jp-hijau-tua mb-2">
          {title}
        </h1>
        <p className="text-jp-hijau-sekunder text-sm">
          Belum dikerjakan. Spek layar ini ada di{' '}
          <code className="text-jp-hijau-tua">docs/fe/user-flow.md</code> bagian 5,
          dikerjakan {chat}.
        </p>
      </div>
    </div>
  );
}
