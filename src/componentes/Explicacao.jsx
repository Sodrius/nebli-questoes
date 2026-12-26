// Texto comentado. O que vale ponto aparece em negrito dentro da prosa.
// Nas aulas revisadas o autor marca com **…**; nas antigas, procuramos o trecho do critério.
export default function Explicacao({ texto, pecas = [] }) {
  if (!texto) return null;
  const marcado = texto.includes('**');
  const alvos = marcado ? [] : termosDosCriterios(pecas, texto);
  return (
    <div className="comentario">
      {texto.split(/\n{2,}/).map((par, i) => (/^- /.test(par)
        ? <ul key={i}>{par.split(/\n?^- /m).filter(Boolean).map((l, j) => <li key={j}>{marcado ? negritos(l) : destacar(l, alvos)}</li>)}</ul>
        : <p key={i}>{marcado ? negritos(par) : destacar(par, alvos)}</p>))}
    </div>
  );
}

function negritos(par) {
  return par.split('**').map((t, i) => (i % 2 ? <b key={i} className="criterio">{t}</b> : t));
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

function destacar(par, alvos) {
  const baixo = par.toLowerCase();
  const faixas = alvos.map((a) => [baixo.indexOf(a.toLowerCase()), a.length]).filter(([i]) => i >= 0)
    .map(([i, n]) => [i, i + n]).sort((a, b) => a[0] - b[0]);
  const saida = [];
  let pos = 0;
  faixas.forEach(([a, b], k) => {
    if (a < pos) return;
    saida.push(par.slice(pos, a), <b key={k} className="criterio">{par.slice(a, b)}</b>);
    pos = b;
  });
  saida.push(par.slice(pos));
  return saida;
}
