import { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import KepalaHalaman from '../../components/ui/KepalaHalaman';
import KotakCari from '../../components/ui/KotakCari';
import NavigasiHalaman from '../../components/ui/NavigasiHalaman';
import { Pemuat, Kosong, Galat } from '../../components/ui/Keadaan';
import { TABEL } from '../../components/ui/kelas';
import { formatDateTime } from '../../utils/format';

// Petani -- `/admin/petani`. Admin JejakPangan melihat data petani dari semua
// Admin Pabrik beserta operator yang mendatanya (keputusan Hans, 22 Desember
// 2026). Hanya baca: data petani dibuat dan diubah Admin Pabrik tanpa perlu
// persetujuan admin.
export default function PetaniAdmin() {
  const [cari, setCari] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState(null);
  const [meta, setMeta] = useState(null);
  const [galat, setGalat] = useState(null);
  const [memuat, setMemuat] = useState(true);

  const muat = useCallback(() => {
    setMemuat(true);
    setGalat(null);
    api
      .get('/farmers', { params: { page, limit: 20, includeInactive: 'true', q: cari.trim() || undefined } })
      .then((r) => {
        setItems(r.data?.data?.items ?? []);
        setMeta(r.data?.data?.meta ?? null);
      })
      .catch((err) => setGalat(err.friendlyMessage || 'Gagal memuat data petani.'))
      .finally(() => setMemuat(false));
  }, [page, cari]);

  useEffect(() => {
    const t = setTimeout(muat, cari ? 350 : 0);
    return () => clearTimeout(t);
  }, [muat, cari]);

  return (
    <>
      <KepalaHalaman judul="Petani" subjudul="Didata oleh Admin Pabrik. Di sini hanya bisa dibaca." />

      <div className="flex flex-col gap-4">
        <KotakCari
          label="Cari petani"
          value={cari}
          onChange={(e) => {
            setCari(e.target.value);
            setPage(1);
          }}
          placeholder="Cari nama petani, ID petani, atau desa"
        />

        {memuat && !items && <Pemuat teks="Memuat data petani..." />}
        {!memuat && galat && <Galat pesan={galat} onUlang={muat} />}

        {!galat && items && items.length === 0 && !memuat && (
          <Kosong judul={cari ? `Tidak ada petani yang cocok dengan "${cari}".` : 'Belum ada petani yang didata.'}>
            {cari ? 'Periksa ejaan, atau cari dengan ID petani.' : 'Petani muncul di sini setelah Admin Pabrik mendatanya.'}
          </Kosong>
        )}

        {!galat && items && items.length > 0 && (
          <div className={`transition-opacity ${memuat ? 'opacity-60' : ''}`}>
            <ul className="divide-y divide-jp-hijau-garis border-b border-t border-jp-hijau-garis border-t-jp-hijau-tua md:hidden">
              {items.map((f) => (
                <li key={f.farmerId} className="py-3 text-sm text-jp-abu-teks">
                  <Nama petani={f} />
                  <p className="mt-1">{[f.villageName, f.contact].filter(Boolean).join(', ') || 'Letak sawah belum diisi'}</p>
                  <p>
                    Didata {pendata(f)}, {formatDateTime(f.createdAt)}
                  </p>
                </li>
              ))}
            </ul>

            <table className={`hidden md:table ${TABEL.tabel}`}>
              <thead>
                <tr>
                  <th className={TABEL.judul}>Petani</th>
                  <th className={TABEL.judul}>Desa</th>
                  <th className={TABEL.judul}>Kontak</th>
                  <th className={TABEL.judul}>Didata oleh</th>
                  <th className={TABEL.judul}>Tanggal didata</th>
                </tr>
              </thead>
              <tbody>
                {items.map((f) => (
                  <tr key={f.farmerId} className={TABEL.baris}>
                    <td className={TABEL.sel}>
                      <Nama petani={f} />
                    </td>
                    <td className={TABEL.sel}>{f.villageName || <span className="text-jp-abu-teks">Belum diisi</span>}</td>
                    <td className={`${TABEL.sel} tabular-nums`}>{f.contact || '-'}</td>
                    <td className={TABEL.sel}>{pendata(f)}</td>
                    <td className={`${TABEL.sel} whitespace-nowrap tabular-nums`}>{formatDateTime(f.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!galat && <NavigasiHalaman meta={meta} onPindah={setPage} />}
      </div>
    </>
  );
}

function pendata(f) {
  const nama = f.recordedBy?.name ?? 'akun yang sudah dihapus';
  return f.recordedBy?.millName ? `${nama} (${f.recordedBy.millName})` : nama;
}

// Nama, ID, dan catatan yang perlu diperhatikan (nonaktif, belum setuju).
function Nama({ petani: f }) {
  return (
    <>
      <span className={`font-bold ${f.isActive ? 'text-jp-tinta' : 'text-jp-abu-teks'}`}>{f.farmerName}</span>
      <span className="block text-xs text-jp-abu-teks">{f.farmerId}</span>
      {!f.isActive && <span className="block text-xs font-medium text-jp-merah-tanah">Nonaktif</span>}
      {!f.consentRecorded && <span className="block text-xs font-medium text-jp-amber-teks">Belum setuju namanya ditampilkan</span>}
    </>
  );
}
