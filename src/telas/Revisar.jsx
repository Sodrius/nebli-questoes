import { useEffect, useMemo, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import { sessaoDeItens, rotuloItem, MATERIAS, nomeCurto, corNota } from '../dados.js';
import CartaoProva from '../componentes/CartaoProva.jsx';

export default function Revisar() {
  const { banco, prog, provas, pedirProvas, setSessao } = usar();
  const [faixa, setFaixa] = useState('agenda');
  const [materia, setMateria] = useState(null);
  const [quantidade, setQuantidade] = useState(12);
  const [n, setN] = useState(2);
  const [unidade, setUnidade] = useState(30);
  const livre = faixa === 'livre';
  // "De tanto tempo para cá": tudo o que foi respondido nesse período, até 6 anos.
  const limite = Math.min(6 * 365, Math.max(1, Number(n) || 1) * unidade);
  useEffect(() => { if (!provas) pedirProvas().catch(() => {}); }, [provas, pedirProvas]);

  const base = useMemo(() => banco.itens.filter((i) => !materia || i.questao.aula.disciplina === materia), [banco, materia]);
  const contagens = useMemo(() => P.contarFaixas(prog, base), [prog, base]);
  const fila = useMemo(() => P.ordemDeRevisao(prog, livre ? base.filter((i) => P.desde(prog.itens[i.chave], limite)) : P.itensDaFaixa(prog, base, faixa)), [prog, base, faixa, livre, limite]);
  const deProva = useMemo(
    () => (provas ? (livre ? provas.filter((q) => P.desde(prog.provas?.[q.id], limite)) : P.provasDaFaixa(prog, provas, faixa)).filter((q) => !materia || q.disciplina === materia) : []),
    [provas, prog, faixa, materia, livre, limite]);

  function comecar() {
    setSessao(sessaoDeItens(fila.slice(0, quantidade), { descricao: 'Revisão' }));
    ir('sessao');
  }

  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        {P.FAIXAS.map((f) => (
          <button key={f.id} className={faixa === f.id ? 'ativa' : ''} onClick={() => setFaixa(f.id)}>
            {f.nome}{contagens[f.id] > 0 && <span className="conta">{contagens[f.id]}</span>}
          </button>
        ))}
        <button className={livre ? 'ativa' : ''} onClick={() => { setFaixa('livre'); setQuantidade(9999); }}>Escolher período</button>
      </div></nav>
      <section className="faixa"><div className="dentro estreito">
        {livre && (
          <div className="periodo">
            <span>Tudo o que respondi de</span>
            <input className="campo" type="number" min="1" max={Math.floor(2190 / unidade)} value={n} onChange={(e) => setN(e.target.value)} aria-label="Quantidade" />
            <select className="campo" value={unidade} onChange={(e) => setUnidade(Number(e.target.value))} aria-label="Unidade de tempo">
              <option value={1}>dias</option><option value={7}>semanas</option><option value={30}>meses</option><option value={365}>anos</option>
            </select>
            <span>para cá</span>
          </div>
        )}
        <div className="escolhas">
          <button className={'escolha p ' + (!materia ? 'ativa' : '')} onClick={() => setMateria(null)}>Todas</button>
          {MATERIAS.map((d) => <button key={d} className={'escolha p ' + (materia === d ? 'ativa' : '')} onClick={() => setMateria(d)}>{nomeCurto(d)}</button>)}
        </div>

        {fila.length === 0 && deProva.length === 0 && <div className="vazio">Nada para rever aqui.</div>}

        {fila.length > 0 && (
          <>
            <div className="linha espaco quebra" style={{ margin: '26px 0 14px', gap: 14 }}>
              <div className="linha" style={{ gap: 8 }}>
                {[6, 12, 20, 40, 9999].map((q) => <button key={q} className={'escolha p ' + (quantidade === q ? 'ativa' : '')} onClick={() => setQuantidade(q)}>{q === 9999 ? 'Todos' : q}</button>)}
                <span style={{ color: 'var(--tinta-3)', fontSize: 13.5 }}>itens</span>
              </div>
              <button className="bt cheio" onClick={comecar}>Revisar agora</button>
            </div>
            {fila.slice(0, quantidade).map((i) => (
              <div key={i.chave} className="linha-fila">
                <span className="crescer">
                  <span style={{ color: 'var(--tinta)' }}>{i.pergunta}</span>
                  <span style={{ display: 'block', color: 'var(--tinta-3)', fontSize: 13 }}>{rotuloItem(i)} · {i.questao.aula.titulo}</span>
                </span>
                <span className={'nota ' + corNota(prog.itens[i.chave].ultimaNota)}>{prog.itens[i.chave].ultimaNota}%</span>
              </div>
            ))}
          </>
        )}
        {deProva.length > 0 && (
          <>
            <h2 style={{ margin: '40px 0 16px' }}>De provas</h2>
            <div className="coluna">{(livre ? deProva : deProva.slice(0, 20)).map((q) => <CartaoProva key={q.id} q={q} />)}</div>
          </>
        )}
      </div></section>
    </>
  );
}
