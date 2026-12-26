import { useEffect, useMemo, useState } from 'react';
import { usar } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import Blocos from '../componentes/Blocos.jsx';
import QuestaoProva from '../componentes/QuestaoProva.jsx';
import { agrupar, corNota, nomeCurto, nomeProva, notaDaQuestao, numeroBR, ordemMateria, somarProva } from '../dados.js';

// Três entradas, a mesma tela: a prova inteira (?id=2025-P3), as questões de prova
// de uma aula (?aula=uc03-rd02) ou uma questão só (?q=2025-P3-1.1).
export default function Prova() {
  const { rota, banco } = usar();
  const [aula, q, id] = ['aula', 'q', 'id'].map((k) => rota.params.get(k));
  if (aula) {
    const a = banco.aulas.find((x) => x.chave === aula);
    return <Fazer key={aula} guardaId={'aula-' + aula} nome={a?.titulo || 'Aula'} serve={(x) => x.aula === aula} mistura voltar={`#/montar?aula=${aula}`} />;
  }
  if (q) return <Fazer key={q} guardaId={'q-' + q} nome="Questão de prova" serve={(x) => x.id === q} mistura voltar="#/provas" />;
  const [ano, prova] = (id || '-').split('-');
  return <Fazer key={id} guardaId={id} nome={nomeProva(ano, prova || '')} serve={(x) => `${x.ano}-${x.prova}` === id} voltar="#/provas" />;
}

function abrir(guarda) {
  const novo = { fase: 'fazendo', idx: 0, q: {}, segundos: 0, vez: Date.now() };
  try {
    const g = JSON.parse(localStorage.getItem(guarda) || '{}');
    // rascunho do formato antigo: só as respostas escritas interessam
    if (g.respostas) return { ...novo, segundos: g.segundos || 0, q: Object.fromEntries(Object.entries(g.respostas).map(([k, texto]) => [k, { texto }])) };
    return { ...novo, ...g };
  } catch { return novo; }
}

function Fazer({ guardaId, nome, serve, mistura, voltar }) {
  const { provas, casosProva, pedirProvas, prog, atualizar, usuario, repo } = usar();
  const guarda = `nebli-prova::${usuario.id}::${guardaId}`;
  const [e, setE] = useState(() => abrir(guarda));
  const muda = (parcial) => setE((a) => ({ ...a, ...(typeof parcial === 'function' ? parcial(a) : parcial) }));

  useEffect(() => { if (!provas) pedirProvas().catch(() => {}); }, [provas, pedirProvas]);
  useEffect(() => { try { localStorage.setItem(guarda, JSON.stringify(e)); } catch { /* cheio */ } }, [e, guarda]);
  useEffect(() => {
    if (e.fase !== 'fazendo') return;
    const t = setInterval(() => muda((a) => ({ segundos: a.segundos + 10 })), 10000);
    return () => clearInterval(t);
  }, [e.fase]);
  useEffect(() => { window.scrollTo(0, 0); }, [e.idx, e.fase]);

  const questoes = useMemo(() => (provas || []).filter(serve), [provas, guardaId]); // eslint-disable-line react-hooks/exhaustive-deps
  const casos = useMemo(() => [...agrupar(questoes, (q) => q.caso)].map(([id, lista]) => ({ id, blocos: casosProva?.[id]?.blocos || [], questoes: lista })), [questoes, casosProva]);

  if (!provas) return <div className="carregando"><div className="girando" /></div>;
  if (!casos.length) return <div className="vazio">Não achei essas questões. <a className="link" href="#/provas">Ver as provas</a></div>;

  const idx = Math.min(e.idx, casos.length - 1);
  const caso = casos[idx];
  const notaDe = (q) => notaDaQuestao(q, e.q[q.id]);
  const feitas = questoes.filter((q) => notaDe(q) != null).length;

  function mudaQuestao(q, parcial) {
    // o ditado por voz manda função: usa sempre o texto mais recente
    if (typeof parcial === 'function') { muda((a) => ({ q: { ...a.q, [q.id]: { ...a.q[q.id], ...parcial(a.q[q.id] || {}) } } })); return; }
    const novo = { ...e.q[q.id], ...parcial };
    muda((a) => ({ q: { ...a.q, [q.id]: novo } }));
    const nota = notaDaQuestao(q, novo);
    if (nota != null && ('marcas' in parcial || 'aberta' in parcial)) {
      atualizar((p) => P.registrarProva(p, q, { nota, resposta: novo.texto || novo.escolha || '', marcas: novo.marcas, vez: e.vez }));
      if (repo?.tipo === 'remoto') repo.registrarEventos([{ tipo: 'prova', referencia: q.id, nota, segundos: 0, dados: { aula: q.aula } }]).catch(() => {});
    }
  }

  function terminar() {
    const falta = questoes.length - feitas;
    if (falta && !confirm(`${falta} ${falta === 1 ? 'questão ainda não tem' : 'questões ainda não têm'} nota e ${falta === 1 ? 'conta' : 'contam'} como zero. Ver o resultado assim mesmo?`)) return;
    const s = somarProva(questoes, notaDe);
    if (feitas && e.fase === 'fazendo') atualizar((p) => P.registrarBloco(p, { data: P.hoje(), descricao: nome, itens: feitas, nota: s.media, segundos: e.segundos }));
    muda({ fase: 'fim' });
  }

  if (e.fase === 'fim') {
    return <Resultado nome={nome} casos={casos} questoes={questoes} notaDe={notaDe} segundos={e.segundos} voltar={voltar} mistura={mistura}
      aoVer={(k) => muda({ fase: 'vendo', idx: k })} aoRefazer={() => setE({ fase: 'fazendo', idx: 0, q: {}, segundos: 0, vez: Date.now() })} />;
  }

  const grifo = (chave) => ({
    grifos: prog.grifos?.[chave] || [],
    aoGrifar: (t) => atualizar((p) => P.grifar(p, chave, t)),
    aoApagar: (t) => atualizar((p) => P.desgrifar(p, chave, t)),
  });
  const deOnde = (c) => nomeProva(c.questoes[0].ano, c.questoes[0].prova);
  const temCaso = caso.blocos.length > 0;

  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        <strong className="abas-titulo">{nome}</strong>
        {casos.length > 1 && casos.map((c, i) => {
          const s = somarProva(c.questoes, notaDe);
          return <button key={c.id} className={(i === idx ? 'ativa' : '') + (s.feitas === c.questoes.length ? ' pronta' : '')} onClick={() => muda({ idx: i })}>{mistura ? `${c.questoes[0].prova} ${c.questoes[0].ano}` : `Caso ${i + 1}`}</button>;
        })}
        <div className="abas-fim">
          <span className="discreto">{feitas} de {questoes.length} corrigidas · {Math.floor(e.segundos / 60)} min</span>
          <button className="bt cheio p" onClick={terminar}>Ver resultado</button>
        </div>
      </div></nav>
      <section className="faixa"><div className="dentro"><div className={'sessao' + (temCaso ? '' : ' so-questoes')}>
        {temCaso && (
          <section className="cartao painel-caso">
            <span className="rotulo">{mistura ? deOnde(caso) : `Caso ${idx + 1}`}</span>
            <Blocos className="caso-texto" blocos={caso.blocos} grifo={grifo(caso.id)} />
          </section>
        )}
        <section className="coluna" style={{ gap: 14 }}>
          {caso.questoes.map((q) => (
            <QuestaoProva key={q.id} q={q} estado={e.q[q.id]} muda={(p) => mudaQuestao(q, p)} grifo={grifo(q.id)}
              rotulo={mistura ? `${nomeProva(q.ano, q.prova)}, questão ${q.numero}` : undefined} />
          ))}
          <div className="linha espaco">
            <button className="bt fantasma" disabled={idx === 0} onClick={() => muda({ idx: idx - 1 })}>Anterior</button>
            {idx < casos.length - 1
              ? <button className="bt cheio" onClick={() => muda({ idx: idx + 1 })}>{mistura ? 'Próxima' : 'Próximo caso'}</button>
              : <button className="bt cheio" onClick={terminar}>Ver resultado</button>}
          </div>
        </section>
      </div></div></section>
    </>
  );
}

function Resultado({ nome, casos, questoes, notaDe, segundos, voltar, mistura, aoVer, aoRefazer }) {
  const s = somarProva(questoes, (q) => notaDe(q) ?? 0);
  const feitas = questoes.filter((q) => notaDe(q) != null).length;
  const materias = [...agrupar(questoes, (q) => q.disciplina)].sort((a, b) => ordemMateria(a[0]) - ordemMateria(b[0]));
  return (
    <section className="faixa"><div className="dentro estreito">
      <span className="rotulo">{nome}</span>
      <div className="media-geral" style={{ marginTop: 8 }}>
        <span className="n">{numeroBR((s.ganho / s.total) * 10)}</span>
        <span>de 10{s.comValor && !mistura && ` · ${numeroBR(s.ganho)} de ${numeroBR(s.total)} pontos da prova`}<br />
          <span className="discreto">{feitas} de {questoes.length} questões corrigidas em {Math.round(segundos / 60)} min</span></span>
      </div>
      <h2 style={{ margin: '10px 0 18px' }}>Por matéria</h2>
      <div className="materias">
        {materias.map(([m, lista]) => {
          const x = somarProva(lista, (q) => notaDe(q) ?? 0);
          return (
            <div key={m} className="materia-linha">
              <span className="materia-nome">{nomeCurto(m)}</span>
              <span className="barra"><span className={corNota(x.media)} style={{ width: `${x.media}%` }} /></span>
              <span className="materia-nota">{x.media}%</span>
            </div>
          );
        })}
      </div>
      <h2 style={{ margin: '38px 0 10px' }}>Questão a questão</h2>
      {casos.map((c, k) => c.questoes.map((q) => {
        const n = notaDe(q);
        return (
          <button key={q.id} className="destrava linha-fila" style={{ width: '100%' }} onClick={() => aoVer(k)}>
            <span className="crescer"><b style={{ color: 'var(--tinta)' }}>{q.numero}</b> {q.enunciadoTexto.slice(0, 130)}</span>
            {n == null ? <span className="discreto">sem nota</span> : <span className={'nota ' + corNota(n)}>{Math.round(n)}%</span>}
          </button>
        );
      }))}
      <div className="linha quebra" style={{ marginTop: 26 }}>
        <a className="bt cheio" href={voltar}>Voltar às questões</a>
        <a className="bt" href="#/progresso">Ver meu progresso</a>
        <button className="bt fantasma" onClick={() => { if (confirm('Começar de novo? As notas que você já tirou continuam no progresso.')) aoRefazer(); }}>Fazer de novo</button>
      </div>
    </div></section>
  );
}
