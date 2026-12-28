import { useRef } from 'react';

// Texto que você pode grifar com o mouse, como num caderno.
// Os grifos ficam guardados no seu progresso e voltam quando a questão volta.
//
// CaixaGrifo cuida da seleção e do botão "grifar"; Marcado pinta um pedaço de texto,
// combinando o grifo do aluno com o negrito que o autor deixou na resposta comentada.

export function CaixaGrifo({ aoGrifar, className, style, children, minimo = 3 }) {
  const caixa = useRef(null);

  // Passar marcando o texto já grifa. Para tirar, dois toques no grifo.
  function aoSoltar() {
    const sel = window.getSelection();
    const trecho = sel?.toString().trim();
    if (!trecho || trecho.length < minimo || !caixa.current?.contains(sel.anchorNode)) return;
    aoGrifar(trecho);
    sel.removeAllRanges();
  }

  return (
    <div ref={caixa} className={className} style={{ ...style, position: 'relative' }}
      onMouseUp={aoSoltar} onTouchEnd={() => setTimeout(aoSoltar, 0)}>
      {children}
    </div>
  );
}

// Um pedaço de texto com grifos (e, se vierem, faixas de negrito já calculadas).
export function Marcado({ texto, grifos = [], negritos = [], aoApagar }) {
  return fatiar(texto, faixas(texto, grifos), negritos).map((p, i) => {
    const conteudo = p.negrito ? <b className="criterio">{p.texto}</b> : p.texto;
    return p.grifado
      ? <mark key={i} className="grifo" title="dois toques tiram o grifo" onDoubleClick={() => aoApagar?.(p.texto)}>{conteudo}</mark>
      : <span key={i}>{conteudo}</span>;
  });
}

export default function Grifavel({ texto, grifos = [], aoGrifar, aoApagar, className, style }) {
  return (
    <CaixaGrifo aoGrifar={aoGrifar} className={className} style={style}>
      <Marcado texto={texto} grifos={grifos} aoApagar={aoApagar} />
    </CaixaGrifo>
  );
}

// Onde cada trecho grifado aparece no texto. Não depende de posição salva:
// o que vale é o trecho em si, então ele continua grifado mesmo se o texto for remontado.
export function faixas(texto, grifos) {
  const marcas = [];
  grifos.forEach((g) => {
    const alvo = typeof g === 'string' ? g : g?.texto;
    if (!alvo) return;
    let de = 0;
    while (de < texto.length) {
      const i = texto.indexOf(alvo, de);
      if (i < 0) break;
      marcas.push([i, i + alvo.length]);
      de = i + alvo.length;
    }
  });
  return unir(marcas);
}

function unir(marcas) {
  if (!marcas.length) return [];
  marcas.sort((a, b) => a[0] - b[0]);
  const juntas = [marcas[0].slice()];
  for (const [a, b] of marcas.slice(1)) {
    const ultima = juntas[juntas.length - 1];
    if (a <= ultima[1]) ultima[1] = Math.max(ultima[1], b);
    else juntas.push([a, b]);
  }
  return juntas;
}

// Corta o texto nos limites dos dois conjuntos de faixas, para que grifo e negrito
// possam se sobrepor sem um apagar o outro.
export function fatiar(texto, grifadas, negritadas) {
  const cortes = new Set([0, texto.length]);
  [...grifadas, ...negritadas].forEach(([a, b]) => { cortes.add(a); cortes.add(b); });
  const pontos = [...cortes].filter((x) => x >= 0 && x <= texto.length).sort((a, b) => a - b);
  const dentro = (lista, a, b) => lista.some(([x, y]) => a >= x && b <= y);
  const saida = [];
  for (let i = 0; i < pontos.length - 1; i++) {
    const [a, b] = [pontos[i], pontos[i + 1]];
    if (a === b) continue;
    saida.push({ texto: texto.slice(a, b), grifado: dentro(grifadas, a, b), negrito: dentro(negritadas, a, b) });
  }
  return saida.length ? saida : [{ texto, grifado: false, negrito: false }];
}

// Tira os ** do texto do autor e devolve o texto puro com as faixas que estavam em negrito.
export function semAsteriscos(par) {
  let fora = '';
  const negritos = [];
  par.split('**').forEach((t, i) => {
    if (i % 2) negritos.push([fora.length, fora.length + t.length]);
    fora += t;
  });
  return { texto: fora, negritos };
}
