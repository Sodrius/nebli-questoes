import Blocos from './Blocos.jsx';
import Explicacao from './Explicacao.jsx';
import { corNota, notaDaQuestao, numeroBR, valorDaQuestao } from '../dados.js';

// O que aparece depois de responder: gabarito, explicação e os critérios do professor, já valendo nota.
export default function CorrecaoProva({ q, estado, aoMarcar }) {
  const c = q.correcao;
  const marcas = estado.marcas || {};
  const objetiva = q.alternativas && q.certas?.length > 0;
  const nota = notaDaQuestao(q, estado);
  const valor = valorDaQuestao(q);
  return (
    <div className="surge dobra">
      {q.gabarito.length > 0 && <><span className="rotulo">{objetiva ? 'Comentário do professor' : 'Gabarito do professor'}</span><Blocos className="comentario" blocos={q.gabarito} /></>}
      {!q.gabarito.length && !q.explicacao && (
        <p className="discreto">{objetiva ? 'O professor não deixou comentário nesta questão.' : 'O gabarito divulgado não traz a resposta desta questão.'}</p>
      )}
      {q.explicacao && <div style={{ marginTop: 18 }}><span className="rotulo">Explicação</span><Explicacao texto={q.explicacao} /></div>}

      {!objetiva && (
        <div className="correcao">
          <div className="linha espaco quebra" style={{ gap: 10 }}>
            <span className="rotulo">{c.tipo === 'geral' ? 'Quanto do gabarito você escreveu?' : c.tipo === 'faixa' ? 'Em que nível a sua resposta fica?' : 'O que a sua resposta tem?'}</span>
            {nota != null && <span className={'nota ' + corNota(nota)}>{valor ? `${numeroBR((nota / 100) * valor)} de ${numeroBR(valor)}` : `${Math.round(nota)}%`}</span>}
          </div>

          {c.tipo === 'faixa' && c.linhas.map((l, i) => (
            <button key={i} className={'nivel' + (marcas.faixa === i ? ' ativo' : '')} aria-pressed={marcas.faixa === i} onClick={() => aoMarcar({ faixa: i })}>
              <b>{numeroBR(l.v)}</b><span>{l.x}</span>
            </button>
          ))}

          {c.tipo === 'soma' && c.linhas.map((l, i) => (
            <div key={i} className="criterio-linha">
              <span className="crescer">{l.x}</span>
              <span className="crit-valor">{numeroBR(l.v)}</span>
              <div className="peca-bts" role="group" aria-label="Quanto você ganhou neste critério">
                {[[1, 'Sim', 'on-verde'], [0.5, 'Metade', 'on-ambar'], [0, 'Não', 'on-vermelho']].map(([v, nome, cor]) => (
                  <button key={v} className={marcas[i] === v ? cor : ''} onClick={() => aoMarcar({ ...marcas, [i]: v })}>{nome}</button>
                ))}
              </div>
            </div>
          ))}

          {c.tipo === 'geral' && (
            <div className="linha quebra" style={{ gap: 8, marginTop: 12 }}>
              {[[0, 'Nada', 'perigo'], [50, 'Metade', 'aviso'], [100, 'Tudo', 'verde']].map(([n, nome, cor]) => (
                <button key={n} className={`bt p ${cor}${marcas.geral === n ? '-cheio' : '-linha'}`} onClick={() => aoMarcar({ geral: n })}>{nome}</button>
              ))}
            </div>
          )}

          {c.obs.length > 0 && (
            <details className="criterios-oficiais" open={c.tipo === 'geral'}>
              <summary>{c.tipo === 'geral' ? 'Critérios do professor' : 'Observações do professor'}</summary>
              {c.obs.map((x, i) => <div key={i} className="crit-obs">{x}</div>)}
            </details>
          )}
        </div>
      )}

      {q.relacionados?.length > 0 && (
        <div className="ligacoes">
          <span className="rotulo">Praticar este assunto</span>
          {q.relacionados.slice(0, 2).map((rl) => (
            <a key={rl.chave} href={`#/montar?caso=${rl.aula}::${rl.caso}`}>{rl.pergunta}<small>{rl.rotulo.replace('UC03 · ', '')}</small></a>
          ))}
        </div>
      )}
    </div>
  );
}
