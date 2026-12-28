import { useEffect, useMemo, useRef, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import Voz from '../componentes/Voz.jsx';
import { juntarFala } from '../nucleo/ditado.js';
import Grifavel, { CaixaGrifo, Marcado } from '../componentes/Grifavel.jsx';
import Priming from '../componentes/Priming.jsx';
import Explicacao from '../componentes/Explicacao.jsx';
import { Figura } from '../componentes/Blocos.jsx';
import Avaliar from '../componentes/Avaliar.jsx';
import { corNota, numeroBR, pontosDoItem, garantirRespostas } from '../dados.js';

export default function Sessao() {
  const { banco, prog, atualizar, sessao, setSessao, repo } = usar();
  const [pulouPriming, setPulouPriming] = useState({});
  const [casoAberto, setCasoAberto] = useState(false);
  const [temResposta, setTemResposta] = useState(true);
  useEffect(() => { garantirRespostas().then(() => setTemResposta(true)); }, []);
  // dica de uso só enquanto a pessoa ainda não corrigiu nada no site
  const primeiraVez = Object.keys(prog?.respostas || {}).every((k) => !prog.respostas[k]?.conferido);
  const [fase, setFase] = useState('itens');
  const [agora, setAgora] = useState(Date.now());
  const gravados = useRef({});

  const itens = useMemo(
    () => (sessao ? sessao.chaves.map((c) => banco.itens.find((i) => i.chave === c)).filter(Boolean) : []),
    [sessao, banco]
  );

  useEffect(() => { if (!sessao) ir('montar'); }, [sessao]);

  useEffect(() => {
    if (!sessao?.tempo) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [sessao?.tempo]);

  // Tempo de resposta: corre até corrigir e para com a aba escondida ou depois de 5 minutos sem mexer.
  const chaveAtual = sessao?.chaves[Math.min(sessao.atual, sessao.chaves.length - 1)];
  const conferida = Boolean(sessao?.respostas[chaveAtual]?.conferido);
  const relogio = useRef({ chave: null, s: 0 });
  const [, bater] = useState(0);
  if (relogio.current.chave !== chaveAtual) relogio.current = { chave: chaveAtual, s: sessao?.respostas[chaveAtual]?.segundos || 0 };
  useEffect(() => {
    if (!chaveAtual || conferida) return;
    let antes = Date.now(), mexeu = Date.now();
    const sinal = () => { mexeu = Date.now(); };
    const eventos = ['keydown', 'pointerdown', 'pointermove', 'scroll', 'input'];
    eventos.forEach((e) => window.addEventListener(e, sinal, { passive: true, capture: true }));
    const guardar = () => {
      const { chave, s } = relogio.current;
      if (chave === chaveAtual) setSessao((x) => (x && !x.encerrado && !x.respostas[chave]?.conferido ? { ...x, respostas: { ...x.respostas, [chave]: { ...x.respostas[chave], segundos: Math.round(s) } } } : x));
    };
    const t = setInterval(() => {
      const agora = Date.now(), passou = (agora - antes) / 1000;
      antes = agora;
      if (document.visibilityState !== 'visible' || agora - mexeu > 300000 || passou > 5) return;
      relogio.current.s += passou;
      bater((n) => n + 1);
    }, 1000);
    window.addEventListener('pagehide', guardar);
    return () => {
      clearInterval(t);
      window.removeEventListener('pagehide', guardar);
      eventos.forEach((e) => window.removeEventListener(e, sinal, { capture: true }));
      guardar();
    };
  }, [chaveAtual, conferida, setSessao]);

  if (!sessao || !itens.length) return null;

  const idx = Math.min(sessao.atual, itens.length - 1);
  const item = itens[idx];
  const r = sessao.respostas[item.chave] || { texto: '', marcas: null, conferido: false, segundos: 0, marcado: !!prog.itens[item.chave]?.marcado };
  const caso = item.questao;
  const aula = caso.aula;
  const registro = prog.itens[item.chave];
  const chaveCaso = `${aula.chave}::${caso.id}`;

  function atualizarResposta(parcial) {
    setSessao({ ...sessao, respostas: { ...sessao.respostas, [item.chave]: { ...(sessao.respostas[item.chave] || {}), ...parcial } } });
  }

  const nota = (marcas) => P.notaDoItem(item, marcas);
  const tempoAgora = () => (r.conferido ? r.segundos || 0 : Math.max(1, Math.round(relogio.current.s)));

  function conferir() {
    atualizarResposta({ conferido: true, marcas: r.marcas || {}, segundos: tempoAgora() });
  }

  function marcarPeca(i, valor) {
    atualizarResposta({ marcas: { ...(r.marcas || {}), [i]: valor } });
  }

  function marcarTodas(valor) {
    atualizarResposta({ conferido: true, segundos: tempoAgora(), marcas: Object.fromEntries(item.pecas.map((_, i) => [i, valor])) });
  }

  function gravarItem(it, resp) {
    if (!resp?.conferido || !resp.marcas) return;
    // não gravar duas vezes a mesma tentativa (ao navegar e de novo ao encerrar)
    const assinatura = JSON.stringify([resp.marcas, resp.texto || '']);
    if (gravados.current[it.chave] === assinatura) return;
    gravados.current[it.chave] = assinatura;
    const n = P.notaDoItem(it, resp.marcas);
    atualizar((p) => P.registrarItem(p, it, {
      nota: n, marcas: resp.marcas, segundos: resp.segundos, marcado: resp.marcado,
      resposta: resp.texto, modo: sessao.corrigindo ? 'prova' : sessao.modo,
    }));
    if (repo?.tipo === 'remoto') {
      repo.registrarEventos([{
        tipo: 'item', referencia: it.chave, nota: n, segundos: resp.segundos || 0,
        dados: { aula: it.questao.aula.chave, caso: it.questao.id, letra: it.letra },
      }]).catch(() => {});
    }
  }

  function salvarEIr(destino) {
    gravarItem(item, r);
    setSessao({ ...sessao, atual: destino, respostas: { ...sessao.respostas, [item.chave]: { ...r, segundos: tempoAgora() } } });
  }

  function corrigirTudo() {
    const respostas = { ...sessao.respostas, [item.chave]: { ...r, segundos: tempoAgora() } };
    itens.forEach((it) => {
      const resp = respostas[it.chave] || {};
      respostas[it.chave] = {
        ...resp,
        conferido: true,
        marcas: resp.marcas || Object.fromEntries(it.pecas.map((_, i) => [i, 0])),
      };
    });
    setSessao({ ...sessao, modo: 'tutor', corrigindo: true, atual: 0, respostas });
    window.scrollTo(0, 0);
  }

  function terminar() {
    itens.forEach((it) => gravarItem(it, sessao.respostas[it.chave]));
    const bonus = [...new Set(itens.map((i) => i.questao))].flatMap((q) => q.bonus);
    if (bonus.length && fase === 'itens') { setFase('bonus'); return; }
    fechar();
  }

  function fechar() {
    const notas = itens.map((it) => {
      const resp = sessao.respostas[it.chave];
      return resp?.conferido && resp.marcas ? P.notaDoItem(it, resp.marcas) : null;
    }).filter((n) => n != null);
    const media = notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length) : 0;
    const segundos = Math.round((Date.now() - sessao.inicio) / 1000);
    atualizar((p) => P.registrarBloco(p, { data: P.hoje(), descricao: sessao.descricao, itens: itens.length, nota: media, segundos }));
    if (repo?.tipo === 'remoto') {
      repo.registrarEventos([{ tipo: 'bloco', referencia: sessao.descricao, nota: media, segundos, dados: { itens: itens.length } }]).catch(() => {});
    }
    setSessao({ ...sessao, encerrado: true, segundos, media });
    ir('relatorio');
  }

  useEffect(() => {
    function f(e) {
      if (fase !== 'itens') return;
      const digitando = ['TEXTAREA', 'INPUT'].includes(document.activeElement?.tagName);
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (r.conferido) { if (idx < itens.length - 1) salvarEIr(idx + 1); } else conferir();
        return;
      }
      if (digitando) return;
      if (e.key === 'ArrowRight' && idx < itens.length - 1) salvarEIr(idx + 1);
      if (e.key === 'ArrowLeft' && idx > 0) salvarEIr(idx - 1);
      if (e.key.toLowerCase() === 'f') atualizarResposta({ marcado: !r.marcado });
      if (e.key.toLowerCase() === 'd' && r.conferido) marcarTodas(1);
      if (e.key.toLowerCase() === 'n' && r.conferido) marcarTodas(0);
    }
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  if (fase === 'bonus') {
    const bonus = [...new Set(itens.map((i) => i.questao))].flatMap((q) => q.bonus);
    return <Bonus lista={bonus} aoFim={fechar} />;
  }

  const decorrido = sessao.tempo ? Math.round((agora - sessao.inicio) / 1000) : null;
  const casos = [...new Set(itens.map((i) => i.questao))];
  const nCaso = casos.indexOf(caso) + 1;

  const grifo = (chave) => ({
    grifos: prog.grifos?.[chave] || [],
    aoGrifar: (tr) => atualizar((p) => P.grifar(p, chave, tr)),
    aoApagar: (tr) => atualizar((p) => P.desgrifar(p, chave, tr)),
  });
  const ultimo = idx === itens.length - 1;

  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        <strong className="abas-titulo">{aula.titulo}</strong>
        <span className="discreto">aula {aula.n} · questão {caso.numero || nCaso}</span>
        <div className="abas-fim">
          {decorrido != null && <span className="discreto">{Math.floor(decorrido / 60)}:{String(decorrido % 60).padStart(2, '0')}</span>}
          <button className="bt p" onClick={() => atualizarResposta({ marcado: !r.marcado })}>{r.marcado ? '★ Marcada' : '☆ Marcar'}</button>
          <button className="bt p" onClick={() => { if (confirm('Encerrar agora? O que você já corrigiu fica salvo.')) terminar(); }}>Encerrar</button>
        </div>
      </div></nav>

      <section className="faixa"><div className="dentro"><div className="sessao tres">
        <section className={'cartao painel-caso' + (casoAberto ? ' aberto' : '')}>
          <span className="rotulo">Caso clínico</span>
          {caso.caso_fonte?.url && (
            <p className="fonte-caso" title={caso.caso_fonte.titulo}>
              <span className="pilula-caso">caso real adaptado</span>
              <a href={caso.caso_fonte.url} target="_blank" rel="noreferrer">{revista(caso.caso_fonte.titulo)}</a>
            </p>
          )}
          <Grifavel className="caso-texto" texto={caso.caso} {...grifo(chaveCaso)} />
          {caso.exames?.length > 0 && (
            <CaixaGrifo className="exames" aoGrifar={grifo(chaveCaso).aoGrifar}>
              {caso.exames.map((bloco) => (
                <div key={bloco.titulo} className="exame-bloco">
                  <h4>{bloco.titulo}</h4>
                  {bloco.linhas.map((l) => {
                    // achado descritivo longo não cabe em coluna: a linha vira bloco
                    const longa = String(l[1]).length > 30 || String(l[2]).length > 30;
                    const g = grifo(chaveCaso);
                    const M = (t) => <Marcado texto={String(t)} grifos={g.grifos} aoApagar={g.aoApagar} />;
                    return (
                      <div key={l[0]} className={'exame-linha' + (l[3] === 'alterado' ? ' fora' : '') + (longa ? ' longa' : '')}>
                        <span className="exame-nome">{M(l[0])}</span>
                        <span className="exame-valor">{M(l[1])}</span>
                        <span className="exame-ref">{M(l[2])}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </CaixaGrifo>
          )}
          {caso.figuras?.map((f) => <Figura key={f.f} arquivo={f.f} legenda={f.legenda} fonte={f.fonte} pasta={f.pasta} comLegenda />)}
          <button className="caso-abrir" onClick={() => setCasoAberto((v) => !v)}>
            {casoAberto ? 'Recolher o caso' : 'Ver o caso inteiro'}
          </button>
        </section>

        <section className="coluna" style={{ gap: 14 }}>
          <div className="cartao">
            <span className="rotulo">Questão {caso.numero || nCaso}{item.letra || ''}</span>
            {item.priming?.length > 0 && !r.conferido && !pulouPriming[item.chave] ? (
              <Priming itens={item.priming} aoFechar={() => setPulouPriming((p) => ({ ...p, [item.chave]: true }))} />
            ) : null}
            <Grifavel key={item.chave} className="pergunta" texto={item.pergunta} {...grifo(item.chave)} />
            {item.figuras?.map((f) => <Figura key={f.f} arquivo={f.f} legenda={f.legenda} fonte={f.fonte} pasta={f.pasta} />)}
            <div style={{ marginTop: 14 }}>
              <Voz aoTexto={(trecho) => atualizarResposta({ texto: juntarFala(r.texto, trecho) })} />
            </div>
            <textarea className="campo" style={{ marginTop: 8 }} placeholder="Escreva ou dite a resposta"
              value={r.texto || ''} onChange={(e) => atualizarResposta({ texto: e.target.value })} />
            <div className="linha espaco quebra" style={{ marginTop: 12, gap: 10 }}>
              <button className="bt fantasma" disabled={idx === 0} onClick={() => salvarEIr(idx - 1)}>Anterior</button>
              {!r.conferido && sessao.modo === 'tutor'
                ? <button className="bt cheio" onClick={conferir} title="⌘ Enter">Corrigir</button>
                : !ultimo
                  ? <button className="bt cheio" onClick={() => salvarEIr(idx + 1)}>Próxima</button>
                  : <button className="bt cheio" onClick={sessao.modo === 'prova' ? corrigirTudo : terminar}>{sessao.modo === 'prova' ? 'Corrigir tudo' : 'Terminar'}</button>}
            </div>
          </div>

          {r.conferido && (
            <>
              <div className="cartao surge">
                {item.modelo && <><span className="rotulo">Resposta modelo</span><div className="resposta-modelo"><Explicacao texto={item.modelo} grifo={grifo(item.chave + '::modelo')} /></div></>}
                <span className="rotulo">{item.modelo ? 'Explicação' : 'Resposta comentada'}</span>
                <Explicacao texto={item.comentario} pecas={item.pecas} grifo={grifo(item.chave + '::comentario')} />
                {item.figurasResposta?.map((f) => <Figura key={f.f} arquivo={f.f} alt={f.legenda} fonte={f.fonte} pasta={f.pasta} />)}
                <Avaliar chave={item.chave} />
              </div>
              <div className="cartao surge">
                <div className="linha espaco quebra" style={{ gap: 10, marginBottom: 4 }}>
                  <span className="rotulo">Critérios de correção</span>
                  <span className={'nota ' + corNota(nota(r.marcas))}>{numeroBR(pontosDoItem(item, r.marcas))} de {item.valor.toFixed(1).replace('.', ',')}</span>
                </div>
                {item.pecas.map((p, i) => {
                  const m = r.marcas?.[i] ?? null;   // começa sem marca: a pessoa decide cada critério
                  return (
                    <div key={i} className="criterio-linha">
                      <div className="crescer">
                        <span>{p.cheio}</span>
                        {aula.padrao >= 2 && p.meio && <small>Metade: {p.meio}</small>}
                      </div>
                      <span className="crit-valor">{numeroBR(p.valor)}</span>
                      <div className="peca-bts" role="group" aria-label="Quanto você ganhou neste critério">
                        <button className={m === 1 ? 'on-verde' : ''} onClick={() => marcarPeca(i, 1)}>Sim</button>
                        {(p.meio || !(aula.padrao >= 2)) && <button className={m === 0.5 ? 'on-ambar' : ''} onClick={() => marcarPeca(i, 0.5)}>Metade</button>}
                        <button className={m === 0 ? 'on-vermelho' : ''} onClick={() => marcarPeca(i, 0)}>Não</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <aside className="lado">
          <div>
            <span className="rotulo">Questões</span>
            {casos.map((c) => (
              <div key={c.id} className="trilha">
                <span className="trilha-n">{c.numero}</span>
                {c.itens.filter((it) => itens.includes(it)).map((it) => {
                  const resp = sessao.respostas[it.chave];
                  const cls = [it === item && 'atual', resp?.conferido && corNota(P.notaDoItem(it, resp.marcas)), resp?.marcado && 'marcado'].filter(Boolean).join(' ');
                  return <button key={it.chave} className={cls} title={it.pergunta} onClick={() => salvarEIr(itens.indexOf(it))}>{it.letra || '·'}</button>;
                })}
              </div>
            ))}
          </div>
          <Placar itens={itens} aula={aula} tempo={tempoAgora()} corrida={r.conferido} />
          <div>
            <span className="rotulo">Minha anotação</span>
            <textarea key={item.chave} className="campo" style={{ minHeight: 90, marginTop: 8, fontSize: 14 }}
              defaultValue={prog.anotacoes?.[item.chave] || ''} onBlur={(e) => atualizar((p) => P.anotar(p, item.chave, e.target.value))} />
          </div>
          {registro?.vezes > 0 && <div><span className="rotulo">Última vez</span><p style={{ margin: '6px 0 0' }}>{registro.ultimaNota}% em {registro.ultimaEm?.split('-').reverse().join('/')}</p></div>}
          {item.provas?.length > 0 && (
            <div className="ligacoes"><span className="rotulo">Agrega neste assunto</span>
              {item.provas.map((q) => <a key={q.id} href={`#/prova?q=${q.id}`}>{q.texto}<small>{q.prova} de {q.ano}, questão {q.numero}</small></a>)}
            </div>
          )}
        </aside>
      </div></div></section>
    </>
  );
}

// Da citação inteira sobra o que identifica a fonte numa linha: revista e ano.
function revista(titulo = '') {
  const m = titulo.match(/\.\s*([A-Za-zÀ-ÿ&'’\s]+)\.?\s*(\d{4})[;:]/);
  if (m) return `${m[1].trim()}, ${m[2]}`;
  const ano = titulo.match(/(19|20)\d{2}/);
  return ano ? `relato publicado, ${ano[0]}` : 'ver o relato original';
}

// Nota e tempo ao lado da questão. Junta o que já está salvo com o que acabou de ser corrigido nesta sessão.
function Placar({ itens, aula, tempo, corrida }) {
  // O relógio corre sempre; o número fica tampado até alguém pedir para ver.
  const [verTempo, setVerTempo] = useState(false);
  const { banco, prog, sessao } = usar();
  const vivo = { itens: { ...prog.itens } };
  itens.forEach((it) => {
    const x = sessao.respostas[it.chave];
    if (!x?.conferido || !x.marcas) return;
    vivo.itens[it.chave] = { ultimaNota: P.notaDoItem(it, x.marcas), tentativas: [{ segundos: x.segundos || 0 }] };
  });
  const daAula = P.medir(vivo, aula.questoes.flatMap((q) => q.itens));
  const geral = P.medir(vivo, banco.itens);
  const Nota = ({ v }) => (v == null ? <b>—</b> : <b className={'nota ' + corNota(v)}>{v}%</b>);
  return (
    <div>
      <span className="rotulo">Meu desempenho</span>
      <dl className="placar">
        <div><dt>Nota nesta aula<small>{daAula.feitas} de {daAula.total} respondidas</small></dt><dd><Nota v={daAula.nota} /></dd></div>
        <div><dt>Nota geral<small>{geral.feitas} {geral.feitas === 1 ? 'respondida' : 'respondidas'}</small></dt><dd><Nota v={geral.nota} /></dd></div>
        <div><dt>{corrida ? 'Tempo desta resposta' : 'Tempo nesta pergunta'}</dt>
          <dd>
            <button className={'tempo-tampado' + (verTempo ? ' aberto' : '')} onClick={() => setVerTempo((v) => !v)}
              title={verTempo ? 'Esconder o tempo' : 'Mostrar o tempo (ele continua contando)'}>
              <b>{verTempo ? `${Math.floor(tempo / 60)}:${String(tempo % 60).padStart(2, '0')}` : '• •'}</b>
            </button>
          </dd>
        </div>
        <div><dt>Tempo médio por pergunta</dt><dd><b>{P.duracao(geral.tempo)}</b></dd></div>
      </dl>
    </div>
  );
}

function Bonus({ lista, aoFim }) {
  const { atualizar, repo } = usar();
  const [i, setI] = useState(0);
  const [virada, setVirada] = useState(false);
  const b = lista[i];

  useEffect(() => {
    function f(e) { if (e.key === ' ') { e.preventDefault(); setVirada(true); } }
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  function responder(acertou) {
    atualizar((p) => P.registrarBonus(p, b, acertou));
    if (repo?.tipo === 'remoto') {
      repo.registrarEventos([{ tipo: 'bonus', referencia: b.chave, nota: acertou ? 100 : 0, dados: { tema: b.tema } }]).catch(() => {});
    }
    if (i + 1 < lista.length) { setI(i + 1); setVirada(false); }
    else aoFim();
  }

  if (!b) { aoFim(); return null; }

  return (
    <section className="faixa"><div className="dentro"><div className="coluna" style={{ gap: 18, maxWidth: 720, margin: '0 auto', width: '100%' }}>
      <div className="linha espaco">
        <div>
          <span className="rotulo">Relâmpago</span>
          <h2 style={{ marginTop: 4 }}>Bônus do bloco</h2>
        </div>
        <span className="pilula azul">{i + 1} de {lista.length}</span>
      </div>
      <div className="barra"><span style={{ width: `${(i / lista.length) * 100}%` }} /></div>

      <div className="bonus-carta surge" key={b.chave}>
        <span className="rotulo">{b.questao.aula.uc} · {b.questao.aula.titulo}</span>
        <div className="convite">{b.convite}</div>
        {virada && <div className="resposta surge">{b.cheio}</div>}
      </div>

      {!virada ? (
        <button className="bt cheio g" onClick={() => setVirada(true)}>Mostrar a resposta</button>
      ) : (
        <div className="linha" style={{ gap: 10 }}>
          <button className="bt crescer" onClick={() => responder(false)} style={{ borderColor: 'var(--vermelho)', color: 'var(--vermelho)' }}>Errei</button>
          <button className="bt verde crescer" onClick={() => responder(true)}>Acertei</button>
        </div>
      )}
      <button className="bt fantasma" onClick={aoFim}>Pular os bônus e ver o relatório</button>
    </div></div></section>
  );
}
