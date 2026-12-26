import { useRef, useState } from 'react';

// Texto que você pode grifar com o mouse, como num caderno.
// Os grifos ficam guardados no seu progresso e voltam quando a questão volta.
export default function Grifavel({ texto, grifos = [], aoGrifar, aoApagar, className, style }) {
  const [botao, setBotao] = useState(null);
  const caixa = useRef(null);

  function aoSoltar(e) {
    const sel = window.getSelection();
    const trecho = sel?.toString().trim();
    if (!trecho || trecho.length < 3 || !caixa.current?.contains(sel.anchorNode)) {
      setBotao(null);
      return;
    }
    const r = caixa.current.getBoundingClientRect();
    setBotao({ trecho, x: e.clientX - r.left, y: e.clientY - r.top });
  }

  function confirmar() {
    aoGrifar(botao.trecho);
    window.getSelection()?.removeAllRanges();
    setBotao(null);
  }

  return (
    <div
      ref={caixa}
      className={className}
      style={{ ...style, position: 'relative' }}
      onMouseUp={aoSoltar}
      onMouseDown={() => setBotao(null)}
    >
      {partir(texto, grifos).map((p, i) =>
        p.grifado ? (
          <mark key={i} className="grifo" title="clique para tirar o grifo" onClick={() => aoApagar(p.texto)}>
            {p.texto}
          </mark>
        ) : (
          <span key={i}>{p.texto}</span>
        )
      )}
      {botao && (
        <button className="bt-grifo" style={{ left: botao.x, top: botao.y }} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onMouseUp={(e) => e.stopPropagation()} onClick={confirmar}>
          grifar
        </button>
      )}
    </div>
  );
}

// Quebra o texto nos trechos grifados, sem depender de posição salva:
// o que vale é o trecho em si, então ele continua grifado mesmo se o texto for remontado.
function partir(texto, grifos) {
  if (!grifos.length) return [{ texto, grifado: false }];
  const marcas = [];
  grifos.forEach((g) => {
    let de = 0;
    while (de < texto.length) {
      const i = texto.indexOf(g, de);
      if (i < 0) break;
      marcas.push([i, i + g.length]);
      de = i + g.length;
    }
  });
  if (!marcas.length) return [{ texto, grifado: false }];
  marcas.sort((a, b) => a[0] - b[0]);
  const juntas = [marcas[0]];
  for (const [a, b] of marcas.slice(1)) {
    const ultima = juntas[juntas.length - 1];
    if (a <= ultima[1]) ultima[1] = Math.max(ultima[1], b);
    else juntas.push([a, b]);
  }
  const saida = [];
  let pos = 0;
  for (const [a, b] of juntas) {
    if (a > pos) saida.push({ texto: texto.slice(pos, a), grifado: false });
    saida.push({ texto: texto.slice(a, b), grifado: true });
    pos = b;
  }
  if (pos < texto.length) saida.push({ texto: texto.slice(pos), grifado: false });
  return saida;
}
