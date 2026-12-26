import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import { corNota } from '../dados.js';

export default function Relatorio() {
  const { banco, sessao, setSessao } = usar();
  const itens = sessao ? sessao.chaves.map((c) => banco.itens.find((i) => i.chave === c)).filter(Boolean) : [];
  if (!itens.length) return <div className="vazio">Nenhum bloco recente. <a className="link" href="#/montar">Praticar</a></div>;
  const linhas = itens.map((it) => ({ it, r: sessao.respostas[it.chave] || {} })).filter((l) => l.r.conferido);
  const sair = (para) => { setSessao(null); ir(para); };
  return (
    <section className="faixa"><div className="dentro estreito">
      <span className="rotulo">{sessao.descricao}</span>
      <h1 style={{ margin: '8px 0 20px' }}>{sessao.media || 0}%</h1>
      <div className="linha" style={{ marginBottom: 34 }}>
        <button className="bt cheio" onClick={() => sair('montar')}>Continuar praticando</button>
        <button className="bt" onClick={() => sair('progresso')}>Ver meu progresso</button>
      </div>
      {linhas.map(({ it, r }) => {
        const nota = P.notaDoItem(it, r.marcas);
        const faltou = it.pecas.filter((_, i) => (r.marcas?.[i] ?? 0) < 1);
        return (
          <div key={it.chave} className="linha-fila" style={{ alignItems: 'flex-start' }}>
            <span className="crescer">
              <span style={{ color: 'var(--tinta)' }}>{it.pergunta}</span>
              {faltou.length > 0 && <ul className="faltou">{faltou.map((p, i) => <li key={i}>{p.cheio}</li>)}</ul>}
            </span>
            <span className={'nota ' + corNota(nota)}>{nota}%</span>
          </div>
        );
      })}
    </div></section>
  );
}
