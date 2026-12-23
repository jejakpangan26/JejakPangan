import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import PeringatanSesi from './components/PeringatanSesi.jsx'

// Setelah deploy baru, file chunk lama (nama ber-hash) sudah tidak ada di
// server. Tab yang masih terbuka dimuat ulang sekali untuk mengambil versi
// terbaru, bukan menampilkan galat. Penanda di sessionStorage mencegah loop
// bila memuat ulang pun gagal.
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (sessionStorage.getItem('jp-muat-ulang') === '1') return;
    sessionStorage.setItem('jp-muat-ulang', '1');
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});
window.addEventListener('load', () => {
  setTimeout(() => {
    try {
      sessionStorage.removeItem('jp-muat-ulang');
    } catch {
      // abaikan
    }
  }, 10_000);
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
      {/* Peringatan sebelum sesi 1 jam habis, untuk semua peran (D9). */}
      <PeringatanSesi />
    </BrowserRouter>
  </StrictMode>,
)
