import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, Check } from 'lucide-react';
import api from '../../services/api';

// Pemilih petani terdaftar dipakai L08 (Daftar batch baru). Batch harus
// dibuat dari `farmerId` terdaftar, bukan isian nama bebas (user-flow.md
// bagian 3.1.D dan R di bagian 4).
// Pesan galat ditampilkan oleh pembungkus (Isian di BatchBaru.jsx); di sini
// hanya garis tepi merah, supaya pesan tidak muncul dua kali.
export default function FarmerPicker({ id, value, onSelect, error, returnTo }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);
  const cariRef = useRef(null);

  // Kotak cari muncul karena pengguna membuka pemilih, jadi fokus langsung
  // dipindah ke sana (pengganti prop autoFocus).
  useEffect(() => {
    if (open) cariRef.current?.focus();
  }, [open]);

  useEffect(() => {
    function onClickOutside(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    // setLoading(true) dipanggil di dalam callback setTimeout (bukan
    // langsung di badan effect) supaya tidak melanggar
    // react-hooks/set-state-in-effect.
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .get('/farmers', { params: { q: q || undefined, limit: 20 } })
        .then((response) => {
          setResults(response.data?.data?.items ?? []);
        })
        .catch(() => setResults([]))
        .finally(() => setLoading(false));
    }, q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [q, open]);

  return (
    <div className="relative" ref={boxRef}>
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={error ? true : undefined}
        aria-describedby={error && id ? `${id}-galat` : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`w-full min-h-[44px] px-3 rounded-md border text-left flex items-center justify-between gap-2 bg-jp-putih transition-colors ${
          error
            ? 'border-jp-merah-tanah'
            : 'border-jp-hijau-garis focus:border-jp-amber'
        }`}
      >
        {value ? (
          <span className="text-jp-hijau-tua truncate">
            {value.farmerName}{' '}
            <span className="text-jp-hijau-sekunder text-xs">({value.farmerId})</span>
          </span>
        ) : (
          <span className="text-jp-hijau-sekunder">Pilih petani terdaftar</span>
        )}
        <Search className="w-4 h-4 text-jp-hijau-sekunder shrink-0" />
      </button>

      {open && (
        <div className="absolute z-20 mt-1 w-full bg-jp-putih border border-jp-hijau-garis rounded-md shadow-jp-angkat overflow-hidden">
          <div className="p-2 border-b border-jp-hijau-garis">
            <input
              ref={cariRef}
              type="text"
              aria-label="Cari nama atau ID petani"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama atau ID petani"
              className="w-full min-h-[40px] px-3 rounded-md border border-jp-hijau-garis bg-jp-putih text-jp-tinta text-sm focus:outline-none focus:border-jp-amber"
            />
          </div>
          <div className="max-h-56 overflow-y-auto">
            {loading && (
              <p className="px-4 py-3 text-sm text-jp-hijau-sekunder">Mencari...</p>
            )}
            {!loading && results.length === 0 && (
              <p className="px-4 py-3 text-sm text-jp-hijau-sekunder">
                Tidak ada petani yang cocok.
              </p>
            )}
            {!loading &&
              results.map((farmer) => (
                <button
                  key={farmer.farmerId}
                  type="button"
                  onClick={() => {
                    onSelect(farmer);
                    setOpen(false);
                  }}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-jp-hijau-muda transition-colors"
                >
                  <span className="min-w-0">
                    <span className="block text-sm text-jp-hijau-tua truncate">
                      {farmer.farmerName}
                    </span>
                    <span className="block text-xs text-jp-hijau-sekunder">
                      {farmer.farmerId}
                      {farmer.villageName ? ` · ${farmer.villageName}` : ''}
                    </span>
                  </span>
                  {value?.farmerId === farmer.farmerId && (
                    <Check className="w-4 h-4 text-jp-hijau-tua shrink-0" />
                  )}
                </button>
              ))}
          </div>
          <Link
            to="/pabrik/petani/baru"
            state={{ returnTo }}
            className="flex items-center gap-1.5 px-4 py-3 border-t border-jp-hijau-garis text-sm font-medium text-jp-hijau-tua hover:bg-jp-hijau-muda transition-colors"
          >
            <Plus className="w-4 h-4" /> Daftarkan petani baru
          </Link>
        </div>
      )}
    </div>
  );
}
