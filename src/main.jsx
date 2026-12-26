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

// Deixa o site abrir sem internet (ver public/sw.js).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
