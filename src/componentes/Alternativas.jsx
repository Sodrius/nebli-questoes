import Grifavel from './Grifavel.jsx';

// Questão de marcar: a letra escolhe, o risco à direita descarta, e o texto pode ser grifado.
const LETRAS = 'abcdefgh';

export default function Alternativas({ q, estado, muda, grifo }) {
  const riscos = estado.riscos || [];
  const aberta = estado.aberta;
  const riscar = (l) => muda({ riscos: riscos.includes(l) ? riscos.filter((x) => x !== l) : [...riscos, l], ...(estado.escolha === l ? { escolha: null } : {}) });
  return (
    <div className="alternativas">
      {q.alternativas.map((texto, i) => {
        const l = LETRAS[i];
        const certa = aberta && q.certas?.includes(l);
        const errada = aberta && estado.escolha === l && !certa;
        const cls = ['alternativa', estado.escolha === l && 'escolhida', riscos.includes(l) && 'riscada', certa && 'certa', errada && 'errada'].filter(Boolean).join(' ');
        return (
          <div key={l} className={cls}>
            <button className="alt-letra" disabled={aberta} aria-label={`Escolher a alternativa ${l}`} aria-pressed={estado.escolha === l}
              onClick={() => muda({ escolha: l, riscos: riscos.filter((x) => x !== l) })}>{l.toUpperCase()}</button>
            {grifo
              ? <Grifavel className="alt-texto" texto={texto} {...grifo} />
              : <span className="alt-texto">{texto}</span>}
            {!aberta && (
              <button className="alt-risco" aria-label={`${riscos.includes(l) ? 'Desfazer o risco da' : 'Riscar a'} alternativa ${l}`}
                aria-pressed={riscos.includes(l)} title="Riscar" onClick={() => riscar(l)}>⤫</button>
            )}
          </div>
        );
      })}
      {!aberta && <p className="discreto">Clique na letra para escolher, no ⤫ para riscar e selecione o texto para grifar.</p>}
      {aberta && q.certaNossa && <p className="discreto">O PDF não marca a certa. Esta resposta é nossa, conferida com o caso e com provas parecidas.</p>}
      {aberta && q.certas?.length > 1 && <p className="discreto">O professor aceitou {q.certas.map((x) => x.toUpperCase()).join(' e ')}.</p>}
    </div>
  );
}
