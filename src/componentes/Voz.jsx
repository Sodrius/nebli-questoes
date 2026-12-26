import { useEffect, useRef, useState } from 'react';

// Ditado: o que você fala entra no campo de resposta.
// Usa o reconhecimento de fala do próprio navegador (Chrome, Edge e Safari recente).
const Reconhecimento = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition)
  : null;

export const vozDisponivel = Boolean(Reconhecimento);

export default function Voz({ aoTexto, titulo = 'Ditar a resposta' }) {
  const [ligado, setLigado] = useState(false);
  const [parcial, setParcial] = useState('');
  const [erro, setErro] = useState('');
  const refRec = useRef(null);
  const refTexto = useRef(aoTexto);
  refTexto.current = aoTexto;

  useEffect(() => () => { try { refRec.current?.stop(); } catch { /* já parado */ } }, []);

  if (!Reconhecimento) return null;

  function alternar() {
    if (ligado) {
      try { refRec.current?.stop(); } catch { /* já parado */ }
      setLigado(false);
      return;
    }
    const r = new Reconhecimento();
    r.lang = 'pt-BR';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (ev) => {
      let fechado = '';
      let aberto = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) fechado += t;
        else aberto += t;
      }
      setParcial(aberto);
      if (fechado) {
        refTexto.current(fechado.trim());
        setParcial('');
      }
    };
    r.onerror = (ev) => {
      setErro(ev.error === 'not-allowed'
        ? 'O navegador não deixou usar o microfone. Libere nas permissões do site.'
        : 'O ditado parou: ' + ev.error);
      setLigado(false);
    };
    r.onend = () => { setLigado(false); setParcial(''); };
    refRec.current = r;
    setErro('');
    try { r.start(); setLigado(true); } catch { setErro('Não consegui abrir o microfone.'); }
  }

  return (
    <span className="voz">
      <button type="button" className={'bt p ' + (ligado ? 'gravando' : 'fantasma')} onClick={alternar} title={titulo}>
        {ligado ? <><span className="ponto-voz" /> Ouvindo… toque para parar</> : 'Ditar'}
      </button>
      {parcial && <span className="voz-parcial">{parcial}</span>}
      {erro && <span className="voz-erro">{erro}</span>}
    </span>
  );
}
