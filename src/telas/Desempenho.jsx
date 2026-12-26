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
      <h2 style={{ marginBottom: 18 }}>Por matéria</h2>
      <PorMateria banco={banco} prog={prog} provas={provas} />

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
        <p style={{ margin: '8px 0 14px' }}>Leva para o ChatGPT, o Claude ou outra tudo o que o site sabe do seu estudo, com o pedido pronto. Ela devolve os conceitos para revisar, os cards do Anki para tirar da suspensão e o que ler.</p>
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
