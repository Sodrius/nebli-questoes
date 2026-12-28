import { useEffect, useMemo, useState } from 'react';
import { usar } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import { arquivoIA } from '../nucleo/arquivoIA.js';
import { agrupar, corNota, MATERIAS, nomeCurto, nomeProva, numeroBR, somarProva } from '../dados.js';
import PorMateria from '../componentes/PorMateria.jsx';
import BotaoDeck from '../componentes/BotaoDeck.jsx';

export default function Desempenho() {
  const { banco, prog, provas, pedirProvas } = usar();
  const [materia, setMateria] = useState('');
  const [pedido, setPedido] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { if (!provas) pedirProvas().catch(() => {}); }, [provas, pedirProvas]);
  const st = P.estatisticas(prog, banco);
  const notaDe = (q) => prog.provas?.[q.id]?.ultimaNota ?? null;
  const feitas = useMemo(() => [...agrupar(provas || [], (q) => `${q.ano}-${q.prova}`)]
    .map(([id, lista]) => ({ id, lista, s: somarProva(lista, notaDe) })).filter((x) => x.s.feitas > 0),
  [provas, prog]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!st.feitos && !st.provasFeitas) return <div className="vazio">Responda a primeira questão para ver a sua média por matéria. <a className="link" href="#/montar">Praticar</a></div>;

  const montar = () => arquivoIA(banco, provas, prog, { materia, pedido });
  async function copiar() {
    try { await navigator.clipboard.writeText(montar()); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { baixar(); }
  }
  function baixar() {
    const u = URL.createObjectURL(new Blob([montar()], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = u; a.download = `nebli-para-minha-ia-${P.hoje()}.md`; a.click();
    URL.revokeObjectURL(u);
  }

  return (
    <section className="faixa"><div className="dentro estreito">
      <Numeros banco={banco} prog={prog} />
      <h2 style={{ marginBottom: 18 }}>Por matéria</h2>
      <PorMateria banco={banco} prog={prog} provas={provas} />

      <PorAula banco={banco} prog={prog} />

      {feitas.length > 0 && (
        <>
          <h2 style={{ margin: '42px 0 14px' }}>Quanto eu tiraria em cada prova</h2>
          {feitas.map(({ id, lista, s }) => (
            <a key={id} className="linha-fila" href={`#/prova?id=${id}`}>
              <span className="crescer"><b style={{ color: 'var(--tinta)' }}>{nomeProva(...id.split('-'))}</b>
                <span className="discreto" style={{ display: 'block' }}>{s.feitas === lista.length ? 'prova completa' : `${s.feitas} de ${lista.length} questões, nota só do que já fez`}</span></span>
              <span className={'nota ' + corNota(s.media)}>{numeroBR(s.media / 10)}</span>
            </a>
          ))}
        </>
      )}

      <div className="cartao destaque" style={{ marginTop: 42 }}>
        <h3>Estudar com a minha IA</h3>
        <p style={{ margin: '8px 0 14px' }}>Leva para o ChatGPT, o Claude ou outra tudo o que o site sabe do seu estudo, com o pedido pronto.</p>
        <div className="escolhas" style={{ marginBottom: 12 }}>
          {['', ...MATERIAS].map((m) => <button key={m} className={'escolha p' + (materia === m ? ' ativa' : '')} aria-pressed={materia === m} onClick={() => setMateria(m)}>{m ? nomeCurto(m) : 'Tudo'}</button>)}
        </div>
        <textarea className="campo" style={{ minHeight: 70 }} value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder="Quer pedir algo a mais? Ex.: a prova é em 12 dias e tenho 1 hora por dia" />
        <div className="linha quebra" style={{ marginTop: 12 }}>
          <button className="bt cheio" onClick={baixar} disabled={!provas}>Baixar o arquivo</button>
          <button className="bt" onClick={copiar} disabled={!provas}>{copiado ? 'Copiado' : 'Copiar o texto'}</button>
          <BotaoDeck />
        </div>
      </div>
    </div></section>
  );
}

function Numeros({ banco, prog }) {
  const g = P.medir(prog, banco.itens);
  const semana = P.medir(prog, banco.itens, 7);
  if (!g.feitas) return null;
  const cartoes = [
    ['Nota geral', `${g.nota}%`, 'pela última resposta de cada pergunta'],
    ['Últimos 7 dias', semana.nota == null ? '—' : `${semana.nota}%`, semana.feitas ? `${semana.feitas} ${semana.feitas === 1 ? 'pergunta' : 'perguntas'}` : 'nada respondido'],
    ['Tempo por pergunta', P.duracao(g.tempo), g.tempo == null ? 'aparece a partir da próxima resposta' : 'em média, até corrigir'],
    ['Respondidas', String(g.feitas), `de ${g.total}`],
  ];
  return (
    <div style={{ marginBottom: 42 }}>
      <div className="numeros">
        {cartoes.map(([nome, valor, nota]) => <div key={nome} className="cartao"><span className="rotulo">{nome}</span><strong>{valor}</strong><small>{nota}</small></div>)}
      </div>
      {g.refeitas > 0 && <p className="discreto" style={{ margin: '14px 0 0' }}>Nas {g.refeitas} que você refez, a nota foi de {g.antes}% na primeira vez para {g.depois}% na última.</p>}
    </div>
  );
}

function PorAula({ banco, prog }) {
  const linhas = banco.aulas.map((a) => ({ a, m: P.medir(prog, a.questoes.flatMap((q) => q.itens)) }))
    .filter((x) => x.m.feitas).sort((x, y) => x.m.nota - y.m.nota);
  if (!linhas.length) return null;
  return (
    <>
      <h2 style={{ margin: '42px 0 14px' }}>Por aula</h2>
      <div className="tabela-caixa"><table className="tabela">
        <thead><tr><th>Aula</th><th>Nota</th><th>Tempo</th><th>Feitas</th></tr></thead>
        <tbody>{linhas.map(({ a, m }) => (
          <tr key={a.chave}><td style={{ color: 'var(--tinta)' }}>{a.titulo}</td><td><span className={'nota ' + corNota(m.nota)}>{m.nota}%</span></td>
            <td>{P.duracao(m.tempo)}</td><td>{m.feitas} de {m.total}</td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}
