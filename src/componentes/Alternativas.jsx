// Questão de marcar: clicar na letra escolhe, clicar no texto risca.
const LETRAS = 'abcdefgh';

export default function Alternativas({ q, estado, muda }) {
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
            <button className="alt-texto" disabled={aberta} title={aberta ? undefined : 'Clique para riscar'} onClick={() => riscar(l)}>{texto}</button>
          </div>
        );
      })}
      {!aberta && <p className="discreto">Clique na letra para escolher e no texto para riscar.</p>}
      {aberta && q.certaNossa && <p className="discreto">O PDF não marca a certa. Esta resposta é nossa, conferida com o caso e com provas parecidas.</p>}
      {aberta && q.certas?.length > 1 && <p className="discreto">O professor aceitou {q.certas.map((x) => x.toUpperCase()).join(' e ')}.</p>}
    </div>
  );
}
