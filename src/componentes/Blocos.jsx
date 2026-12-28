import { useEffect, useState } from 'react';
import Grifavel from './Grifavel.jsx';

const BASE = import.meta.env.BASE_URL;

// Figura que abre em tela cheia: em imagem de exame, o detalhe é a questão.
export function Figura({ arquivo, legenda, alt, fonte, pasta = 'provas-img-v2', comLegenda = false }) {
  const [grande, setGrande] = useState(false);
  useEffect(() => {
    if (!grande) return;
    const f = (e) => { if (e.key === 'Escape') setGrande(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [grande]);
  const src = `${BASE}${pasta}/${arquivo}`;
  return (
    <figure className="figura-prova">
      <button className="figura-bt" onClick={() => setGrande(true)} aria-label="Ampliar a figura">
        <img src={src} alt={legenda || alt || 'Figura da questão'} loading="lazy" />
      </button>

      {comLegenda && legenda && (
        <figcaption>{legenda}{fonte ? <span className="figura-fonte">{fonte}</span> : null}</figcaption>
      )}

      {grande && (
        <div className="cortina figura-grande" onClick={() => setGrande(false)}>
          <img src={src} alt={legenda || 'Figura ampliada'} />
        </div>
      )}
    </figure>
  );
}

// Desenha o que veio da prova: parágrafo, tabela ou figura, na ordem original.
// Com `grifo`, os parágrafos podem ser grifados.
export default function Blocos({ blocos = [], grifo, className }) {
  return (
    <div className={'blocos ' + (className || '')}>
      {blocos.map((b, i) => {
        if (b.t === 'img') return <Figura key={i} arquivo={b.f} />;
        if (b.t === 'tab') {
          return (
            <div key={i} className="tabela-caixa">
              <table className="tabela-prova"><tbody>
                {b.l.map((l, k) => <tr key={k}>{l.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
              </tbody></table>
            </div>
          );
        }
        return grifo
          ? <Grifavel key={i} className="par" texto={b.x} {...grifo} />
          : <div key={i} className="par">{b.x}</div>;
      })}
    </div>
  );
}
