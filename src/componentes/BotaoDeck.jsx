import { useEffect, useState } from 'react';

// Baixa o deck NEBLI da UC03. O endereço fica em public/deck.json; vazio = botão escondido.
export default function BotaoDeck({ className = 'bt' }) {
  const [deck, setDeck] = useState(null);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}deck.json`).then((r) => r.json()).then(setDeck).catch(() => {});
  }, []);
  if (!deck?.url) return null;
  return <a className={className} href={deck.url} target="_blank" rel="noreferrer" title={`${deck.tamanho} · atualizado em ${deck.data}`}>Baixar o deck do Anki</a>;
}
