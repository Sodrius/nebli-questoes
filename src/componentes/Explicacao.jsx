import { CaixaGrifo, Marcado, semAsteriscos } from './Grifavel.jsx';

// Texto comentado. O que vale ponto aparece em negrito dentro da prosa.
// Nas aulas revisadas o autor marca com **…**; nas antigas, procuramos o trecho do critério.
// Com `grifo`, o aluno também pode grifar a explicação, como faz no caso e na pergunta.
export default function Explicacao({ texto, pecas = [], grifo }) {
  if (!texto) return null;
  const marcado = texto.includes('**');
  const alvos = marcado ? [] : termosDosCriterios(pecas, texto);
  const grifos = grifo?.grifos || [];

  const paragrafo = (par) => {
    const { texto: puro, negritos } = marcado ? semAsteriscos(par) : { texto: par, negritos: faixasDosAlvos(par, alvos) };
    return <Marcado texto={puro} negritos={negritos} grifos={grifos} aoApagar={grifo?.aoApagar} />;
  };

  const corpo = texto.split(/\n{2,}/).map((par, i) => (/^- /.test(par)
    ? <ul key={i}>{par.split(/\n?^- /m).filter(Boolean).map((l, j) => <li key={j}>{paragrafo(l)}</li>)}</ul>
    : <p key={i}>{paragrafo(par)}</p>));

  if (!grifo) return <div className="comentario">{corpo}</div>;
  return <CaixaGrifo className="comentario" aoGrifar={grifo.aoGrifar}>{corpo}</CaixaGrifo>;
}

const FUNCIONAIS = new Set(['e', 'ou', 'de', 'da', 'do', 'das', 'dos', 'a', 'o', 'as', 'os', 'em', 'no', 'na',
  'nos', 'nas', 'um', 'uma', 'para', 'por', 'com', 'que', 'se', 'ao', 'aos', 'sem', 'sobre', 'entre', 'como']);

// O maior trecho de cada critério que aparece igual na explicação.
function termosDosCriterios(pecas, texto) {
  const baixo = texto.toLowerCase();
  const achados = [];
  pecas.forEach((p) => {
    const palavras = (p.cheio || '').replace(/[().,;:]/g, ' ').split(/\s+/).filter(Boolean);
    let melhor = null;
    for (let tam = Math.min(8, palavras.length); tam >= 3 && !melhor; tam--) {
      for (let i = 0; i + tam <= palavras.length; i++) {
        const f = palavras.slice(i, i + tam);
        if (FUNCIONAIS.has(f[0].toLowerCase()) || FUNCIONAIS.has(f[tam - 1].toLowerCase())) continue;
        const trecho = f.join(' ');
        if (trecho.length >= 14 && baixo.includes(trecho.toLowerCase())) { melhor = trecho; break; }
      }
    }
    if (melhor) achados.push(melhor);
  });
  return achados;
}

function faixasDosAlvos(par, alvos) {
  const baixo = par.toLowerCase();
  return alvos.map((a) => [baixo.indexOf(a.toLowerCase()), a.length]).filter(([i]) => i >= 0)
    .map(([i, n]) => [i, i + n]).sort((a, b) => a[0] - b[0]);
}
