import { useEffect, useState } from 'react';
import api from './api';

// Mode blockchain dan lingkungan Backend dari GET /health:
//   mode: 'simulated' | 'polygon' | null (belum diketahui atau gagal)
//   env:  'development' | 'test' | 'production' | null
// Diambil sekali per pemuatan halaman lalu disimpan, karena keduanya hanya
// berubah bila Backend dijalankan ulang.
const KOSONG = { mode: null, env: null };
let simpanan = null;
let janji = null;

function ambilInfo() {
  if (simpanan !== null) return Promise.resolve(simpanan);
  if (!janji) {
    janji = api
      .get('/health')
      .then((res) => {
        const data = res.data?.data ?? {};
        simpanan = { mode: data.chainMode ?? null, env: data.env ?? null };
        return simpanan;
      })
      .catch(() => {
        janji = null;
        return KOSONG;
      });
  }
  return janji;
}

export function useInfoChain() {
  const [info, setInfo] = useState(simpanan ?? KOSONG);
  useEffect(() => {
    let aktif = true;
    ambilInfo().then((i) => {
      if (aktif) setInfo(i);
    });
    return () => {
      aktif = false;
    };
  }, []);
  return info;
}

export function useModeChain() {
  return useInfoChain().mode;
}

// Label "Simulasi" di header hanya untuk uji (Backend bukan production).
// Di hosting production yang sengaja memakai mode simulasi untuk demo,
// label tidak tampil supaya layar tetap bersih.
export function tampilkanLabelSimulasi({ mode, env }) {
  return mode === 'simulated' && env !== null && env !== 'production';
}

// Penanda simulasi per batch hanya perlu tampil bila berbeda dari mode
// aktif: batch lama yang tersimpan sebagai simulasi saat Backend sudah
// memakai Polygon. Saat mode aktif 'simulated', semua batch simulasi, jadi
// tidak perlu ditandai satu per satu. Bila mode belum diketahui, penanda
// tetap tampil (aman).
export function perluPenandaSimulasi(batch, mode) {
  return Boolean(batch?.chain?.simulated) && mode !== 'simulated';
}
