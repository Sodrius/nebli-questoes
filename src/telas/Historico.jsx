import { useMemo, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import { rotuloItem, corNota } from '../dados.js';
import Explicacao from '../componentes/Explicacao.jsx';

const dia = (iso) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : '');

export default function Historico({ aba }) {
  const { banco, prog, atualizar } = usar();
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState(null);
  const t = busca.trim().toLowerCase();
  const casa = (i) => !t || (i.pergunta + ' ' + i.questao.aula.titulo).toLowerCase().includes(t);

  const lista = useMemo(() => banco.itens
    .filter((i) => (aba === 'itens' ? prog.itens[i.chave]?.tentativas?.length : prog.anotacoes?.[i.chave]) && casa(i))
    .sort((a, b) => (prog.itens[b.chave]?.ultimaEm || '').localeCompare(prog.itens[a.chave]?.ultimaEm || '')),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [banco, prog, aba, t]);

  return (
    <section className="faixa"><div className="dentro estreito">
      <input className="campo" style={{ marginBottom: 18 }} placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {lista.length === 0 && <div className="vazio">{aba === 'itens' ? 'Nada respondido ainda.' : 'Nenhuma anotação ainda.'}</div>}
      {lista.map((i) => {
        const r = prog.itens[i.chave];
        const abre = aberto === i.chave;
        return (
          <div key={i.chave} className="linha-fila coluna" style={{ alignItems: 'stretch' }}>
            <button className="destrava linha espaco" style={{ gap: 16 }} onClick={() => setAberto(abre ? null : i.chave)}>
              <span className="crescer">
                <span style={{ color: 'var(--tinta)' }}>{i.pergunta}</span>
                <span style={{ display: 'block', color: 'var(--tinta-3)', fontSize: 13 }}>{rotuloItem(i)} · {i.questao.aula.titulo}{r?.ultimaEm && ` · ${dia(r.ultimaEm)}`}</span>
                {aba === 'anotacoes' && <span style={{ display: 'block', marginTop: 6 }}>{prog.anotacoes[i.chave]}</span>}
              </span>
              {r?.ultimaNota != null && <span className={'nota ' + corNota(r.ultimaNota)}>{r.ultimaNota}%</span>}
            </button>
            {abre && (
              <div className="surge dobra">
                {r && <><span className="rotulo">O que você escreveu</span><p style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{r.resposta || 'Em branco.'}</p></>}
                {r?.tentativas?.length > 1 && <p className="discreto">{r.tentativas.map((x, k) => `${k + 1}ª em ${dia(x.data)}: ${x.nota}%`).join('   ·   ')}{' '}(nas estatísticas conta a primeira)</p>}
                <span className="rotulo">Resposta comentada</span>
                <Explicacao texto={i.comentario} pecas={i.pecas} />
                <div className="linha quebra" style={{ gap: 10, marginTop: 12 }}>
                  <button className="bt p" onClick={() => ir(`montar?caso=${i.questao.aula.chave}::${i.questao.id}`)}>Refazer</button>
                  {r?.tentativas?.length > 0 && (
                    <button className="bt fantasma p" title="Volta a contar como não respondida"
                      onClick={() => { if (confirm('Marcar como não respondida? As suas respostas e notas desta pergunta são apagadas.')) atualizar((p) => P.esquecer(p, i.chave, 'itens')); }}>
                      Marcar como não respondida
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div></section>
  );
}
