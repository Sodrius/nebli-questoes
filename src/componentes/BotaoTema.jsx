import { useState } from 'react';

const CHAVE = 'nebli-tema';

function lerTema() {
  try { const t = localStorage.getItem(CHAVE); if (t) return t; } catch { /* sem armazenamento */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

export function aplicarTema(tema = lerTema()) {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'escuro' ? '#0b1526' : '#183563');
  return tema;
}

export default function BotaoTema() {
  const [tema, setTema] = useState(lerTema);
  const outro = tema === 'escuro' ? 'claro' : 'escuro';
  return (
    <button className="bt-tema" aria-label={`Usar o modo ${outro}`} title={`Modo ${outro}`}
      onClick={() => { try { localStorage.setItem(CHAVE, outro); } catch { /* só não lembra */ } setTema(aplicarTema(outro)); }}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {tema === 'escuro'
          ? <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></>
          : <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2Z" />}
      </svg>
    </button>
  );
}
