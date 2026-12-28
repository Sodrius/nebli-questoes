import { useEffect, useMemo, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import { sessaoDeItens, rotuloCaso, MATERIAS, nomeCurto, nomeProva, corNota, somarProva, simples } from '../dados.js';

// Matéria em cima, aulas à esquerda, questões da aula à direita.
export default function Praticar() {
  const { banco, prog, rota, setSessao, provas, pedirProvas } = usar();
  const [todas, setTodas] = useState(false);
  useEffect(() => { if (!provas) pedirProvas().catch(() => {}); }, [provas, pedirProvas]);
  const daRota = banco.aulas.find((a) => a.chave === rota.params.get('aula'));
  const guardada = banco.aulas.find((a) => a.chave === lembrar());
  const [materia, setMateria] = useState((daRota || guardada)?.disciplina || MATERIAS[0]);
  const [chave, setChave] = useState((daRota || guardada)?.chave || null);
  const [busca, setBusca] = useState('');

  // atalho direto para um caso: #/montar?caso=<aula>::<id>
  const pedido = rota.params.get('caso');
  useEffect(() => {
    if (!pedido) return;
    const [chaveAula, idCaso] = pedido.split('::');
    const a = banco.aulas.find((x) => x.chave === chaveAula);
    const q = a?.questoes.find((x) => x.id === idCaso);
    if (q) fazer(q.itens, rotuloCaso(a, q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  const t = simples(busca.trim());
  const aulas = useMemo(() => banco.aulas
    .filter((a) => (t
      ? simples(`${a.n} ${a.titulo} ${a.questoes.map((q) => q.caso + ' ' + q.itens.map((i) => i.pergunta).join(' ')).join(' ')}`).includes(t)
      : a.disciplina === materia))
    .sort((x, y) => x.n - y.n), [banco, materia, t]);
  const aula = aulas.find((a) => a.chave === chave) || aulas[0];
  const deProva = useMemo(() => (provas || []).filter((q) => q.aula === aula?.chave), [provas, aula]);
  const notaProva = somarProva(deProva, (q) => prog.provas?.[q.id]?.ultimaNota ?? null);
  const m = aula && medir(prog, aula.questoes.flatMap((q) => q.itens));

  function fazer(itens, descricao) {
    if (!itens.length) return;
    setSessao(sessaoDeItens(itens, { descricao }));
    ir('sessao');
  }
  function escolher(a) {
    setChave(a.chave);
    setTodas(false);
    try { localStorage.setItem('nebli-aula', a.chave); } catch { /* sem espaço: só não lembra */ }
  }

  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        {MATERIAS.map((d) => (
          <button key={d} className={!t && d === materia ? 'ativa' : ''} onClick={() => { setMateria(d); setBusca(''); setChave(null); }}>{nomeCurto(d)}</button>
        ))}
        <div className="abas-fim">
          <input className="campo p" style={{ width: 210 }} placeholder="Buscar assunto" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
      </div></nav>

      <section className="faixa"><div className="dentro">
        {!aula ? <div className="vazio">Nenhuma aula com “{busca}”.</div> : (
          <div className="praticar">
            <div className="lista-aulas">
              {aulas.map((a) => {
                const x = medir(prog, a.questoes.flatMap((q) => q.itens));
                return (
                  <button key={a.chave} className={'aula-linha' + (a === aula ? ' ativa' : '')} onClick={() => escolher(a)}>
                    <span className="aula-n">{a.n < 999 ? String(a.n).padStart(2, '0') : ''}</span>
                    <span className="crescer">{a.titulo}</span>
                    {x.media != null && <span className={'nota ' + corNota(x.media)}>{x.media}%</span>}
                  </button>
                );
              })}
            </div>

            <div className="aula-painel" key={aula.chave}>
              <div className="linha espaco quebra" style={{ gap: 14, marginBottom: 20 }}>
                <h1>{aula.titulo}</h1>
              </div>
              {aula.artigos?.[0] && (
                <a className="leitura-topo" href={aula.artigos[0].url} target="_blank" rel="noreferrer">
                  <span className="rotulo">Leia antes</span>
                  <strong>{aula.artigos[0].titulo}</strong>
                  {aula.artigos[0].foco && <small>{aula.artigos[0].foco}</small>}
                </a>
              )}
              {aula.questoes.length > 0 && (
                <div className="secao-cab">
                  <h2>Casos da aula</h2>
                  <button className="bt cheio p" onClick={() => fazer(aula.questoes.flatMap((q) => q.itens), `Aula ${aula.n} · ${aula.titulo}`)}>Fazer os {aula.questoes.length} casos</button></div>
              )}
              {aula.questoes.map((q, k) => {
                const x = medir(prog, q.itens);
                return (
                  <button key={q.id} className="questao-carta" onClick={() => fazer(q.itens, rotuloCaso(aula, q))}>
                    <span className="linha espaco">
                      <strong>Caso {q.numero || k + 1}</strong>
                      {x.media != null && <span className={'nota ' + corNota(x.media)}>{x.media}%</span>}
                    </span>
                    <span className="questao-trecho">{q.caso.replace(/\s+/g, ' ')}</span>
                    {q.condicao && <span className="selo-real">{q.condicao}</span>}
                  </button>
                );
              })}
              <div className="linha quebra" style={{ gap: 10, marginTop: 18 }}>
                {m.vencidos.length > 0 && <button className="bt p" onClick={() => fazer(m.vencidos, `Revisão · aula ${aula.n}`)}>Rever o que venceu</button>}
                {m.fracos.length > 0 && <button className="bt p" onClick={() => fazer(m.fracos, `Abaixo de 70% · aula ${aula.n}`)}>Refazer o que ficou abaixo de 70%</button>}
              </div>
              {deProva.length > 0 && (
                <>
                  <div className="secao-cab"><h2>Questões de provas antigas</h2>
                    <span className="linha">
                      {notaProva.media != null && <span className={'nota ' + corNota(notaProva.media)}>{notaProva.media}%</span>}
                      <a className="bt cheio p" href={`#/prova?aula=${aula.chave}`}>Fazer as {deProva.length}</a>
                    </span></div>
                  {(todas ? deProva : deProva.slice(0, 5)).map((q) => {
                    const n = prog.provas?.[q.id]?.ultimaNota;
                    return (
                      <a key={q.id} className="questao-carta de-prova" href={`#/prova?q=${q.id}`}>
                        <span className="linha espaco">
                          <strong>{nomeProva(q.ano, q.prova)}</strong>
                          <span className="linha">{q.alternativas && <span className="pilula azul">objetiva</span>}{n != null && <span className={'nota ' + corNota(n)}>{n}%</span>}</span>
                        </span>
                        <span className="questao-trecho">{q.enunciadoTexto.replace(/\s+/g, ' ')}</span>
                      </a>
                    );
                  })}
                  {deProva.length > 5 && <button className="link" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `Mostrar as ${deProva.length}`}</button>}
                </>
              )}
            </div>
          </div>
        )}
      </div></section>
    </>
  );
}

function lembrar() { try { return localStorage.getItem('nebli-aula'); } catch { return null; } }

function medir(prog, itens) {
  const notas = itens.map((i) => prog.itens[i.chave]?.ultimaNota).filter((n) => n != null);
  return {
    media: notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length) : null,
    fracos: itens.filter((i) => prog.itens[i.chave]?.ultimaNota < 70),
    vencidos: itens.filter((i) => P.venceuHoje(prog.itens[i.chave])),
  };
}
