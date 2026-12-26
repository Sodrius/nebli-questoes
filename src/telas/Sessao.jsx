import { useEffect, useMemo, useRef, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import Voz from '../componentes/Voz.jsx';
import { juntarFala } from '../nucleo/ditado.js';
import Grifavel from '../componentes/Grifavel.jsx';
import Explicacao from '../componentes/Explicacao.jsx';
import { Figura } from '../componentes/Blocos.jsx';
import { corNota } from '../dados.js';

export default function Sessao() {
  const { banco, prog, atualizar, sessao, setSessao, repo } = usar();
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

  // marca quanto tempo você ficou em cada item
  useEffect(() => {
    if (!sessao) return;
    const entrou = Date.now();
    const chave = sessao.chaves[Math.min(sessao.atual, sessao.chaves.length - 1)];
    return () => {
      const gasto = Math.round((Date.now() - entrou) / 1000);
      setSessao((s) => {
        if (!s) return s;
        const r = s.respostas[chave] || {};
        return { ...s, respostas: { ...s.respostas, [chave]: { ...r, segundos: (r.segundos || 0) + gasto } } };
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao?.atual]);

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

  function conferir() {
    const marcas = r.marcas || Object.fromEntries(item.pecas.map((_, i) => [i, 0]));
    atualizarResposta({ conferido: true, marcas });
  }

  function marcarPeca(i, valor) {
    atualizarResposta({ marcas: { ...(r.marcas || {}), [i]: valor } });
  }

  function marcarTodas(valor) {
    atualizarResposta({ conferido: true, marcas: Object.fromEntries(item.pecas.map((_, i) => [i, valor])) });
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
    setSessao({ ...sessao, atual: destino, respostas: { ...sessao.respostas, [item.chave]: r } });
  }

  function corrigirTudo() {
    const respostas = { ...sessao.respostas };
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
        <section className="cartao painel-caso">
          <span className="rotulo">Caso clínico</span>
          <Grifavel className="caso-texto" texto={caso.caso} {...grifo(chaveCaso)} />
          {caso.figuras?.map((f) => <Figura key={f.f} arquivo={f.f} legenda={f.legenda} fonte={f.fonte} pasta={f.pasta} />)}
        </section>

        <section className="coluna" style={{ gap: 14 }}>
          <div className="cartao">
            <span className="rotulo">Questão {caso.numero || nCaso}{item.letra || ''}</span>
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
                {item.modelo && <><span className="rotulo">Resposta modelo</span><div className="resposta-modelo"><Explicacao texto={item.modelo} /></div></>}
                <span className="rotulo">{item.modelo ? 'Explicação' : 'Resposta comentada'}</span>
                <Explicacao texto={item.comentario} pecas={item.pecas} />
                {item.figurasResposta?.map((f) => <Figura key={f.f} arquivo={f.f} legenda={f.legenda} fonte={f.fonte} pasta={f.pasta} />)}
              </div>
              <div className="cartao surge">
                <div className="linha espaco quebra" style={{ gap: 10, marginBottom: 4 }}>
                  <span className="rotulo">Critérios de correção</span>
                  <span className={'nota ' + corNota(nota(r.marcas))}>{nota(r.marcas)}%</span>
                </div>
                {item.pecas.map((p, i) => {
                  const m = r.marcas?.[i] ?? 0;
                  return (
                    <div key={i} className="criterio-linha">
                      <div className="crescer">
                        <span>{p.cheio}</span>
                        {aula.padrao >= 2 && p.meio && <small>Metade: {p.meio}</small>}
                      </div>
                      <span className="crit-valor">{(p.pontos / item.total).toFixed(2).replace(/0$/, '').replace('.', ',')}</span>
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
          <div>
            <span className="rotulo">Minha anotação</span>
            <textarea key={item.chave} className="campo" style={{ minHeight: 90, marginTop: 8, fontSize: 14 }}
              defaultValue={prog.anotacoes?.[item.chave] || ''} onBlur={(e) => atualizar((p) => P.anotar(p, item.chave, e.target.value))} />
          </div>
          {registro?.vezes > 0 && <div><span className="rotulo">Última vez</span><p style={{ margin: '6px 0 0' }}>{registro.ultimaNota}% em {registro.ultimaEm?.split('-').reverse().join('/')}</p></div>}
          {r.conferido && item.provas?.length > 0 && (
            <div className="ligacoes"><span className="rotulo">Assunto parecido em prova</span>
              {item.provas.map((q) => <a key={q.id} href={`#/prova?q=${q.id}`}>{q.texto}<small>{q.prova} de {q.ano}, questão {q.numero}</small></a>)}
            </div>
          )}
          {aula.artigos?.[0] && <div className="ligacoes"><span className="rotulo">Leitura sugerida</span><a href={aula.artigos[0].url} target="_blank" rel="noreferrer">{aula.artigos[0].titulo}</a></div>}
        </aside>
      </div></div></section>
    </>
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
