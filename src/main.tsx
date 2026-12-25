import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';

// Setelah versi baru tayang, tab lama meminta potongan halaman yang sudah tidak ada. Memuat ulang mengambil versi baru.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('chesscraft.reload'));
  // Kalau baru saja dimuat ulang dan masih gagal, penyebabnya lain, misalnya jaringan.
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem('chesscraft.reload', String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
