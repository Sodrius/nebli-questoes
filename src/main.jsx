import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './estilo.css';
import { aplicarTema } from './componentes/BotaoTema.jsx';

aplicarTema();

createRoot(document.getElementById('raiz')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Abrir sem internet é o padrão: registra o cuidador de cache (public/sw.js)
// e, logo depois, guarda sozinho questões e figuras (src/nucleo/offline.js).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      const { guardarQuandoDer } = await import('./nucleo/offline.js');
      guardarQuandoDer();
    } catch { /* sem service worker: o site funciona igual, só precisa de internet */ }
  });
}
