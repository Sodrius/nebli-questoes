import Blocos from './Blocos.jsx';
import Voz from './Voz.jsx';
import { juntarFala } from '../nucleo/ditado.js';
import Alternativas from './Alternativas.jsx';
import Avaliar from './Avaliar.jsx';
import CorrecaoProva from './CorrecaoProva.jsx';
import { valorDaQuestao, numeroBR, nomeCurto } from '../dados.js';

// Uma questão de prova com resposta, correção na hora e nota. Quem usa guarda o `estado`.
export default function QuestaoProva({ q, estado = {}, muda, grifo, rotulo }) {
  const valor = valorDaQuestao(q);
  const texto = estado.texto || '';
  const objetiva = q.alternativas && q.certas?.length > 0;
  return (
    <div className="cartao questao-prova" id={'q-' + q.id}>
      <div className="linha espaco">
        <span className="rotulo">{rotulo || `Questão ${q.numero}`} · {nomeCurto(q.disciplina)}</span>
        {valor > 0 && <span className="discreto">vale {numeroBR(valor)}</span>}
      </div>
      {q.contexto.length > 0 && <Blocos className="caso-texto contexto" blocos={q.contexto} grifo={grifo} />}
      <Blocos className="pergunta" blocos={q.enunciado} grifo={grifo} />
      {q.alternativas
        ? <Alternativas q={q} estado={estado} muda={muda} grifo={grifo} />
        : (
          <>
            {!estado.aberta && <div style={{ marginTop: 12 }}><Voz aoTexto={(t) => muda((a) => ({ texto: juntarFala(a.texto, t) }))} /></div>}
            <textarea className="campo" style={{ marginTop: 8 }} placeholder="Escreva ou dite a resposta" value={texto} onChange={(ev) => muda({ texto: ev.target.value })} />
          </>
        )}
      <div className="linha" style={{ marginTop: 12, gap: 10 }}>
        {!estado.aberta
          ? <button className="bt cheio" disabled={objetiva && !estado.escolha} onClick={() => muda({ aberta: true })}>{q.alternativas ? 'Responder' : 'Corrigir agora'}</button>
          : <button className="bt fantasma p" onClick={() => muda({ aberta: false, marcas: null, ...(q.alternativas ? { escolha: null } : {}) })}>Responder de novo</button>}
      </div>
      {estado.aberta && <CorrecaoProva q={q} estado={estado} aoMarcar={(marcas) => muda({ marcas })} grifo={grifo} />}
      {estado.aberta && <Avaliar chave={'prova::' + q.id} />}
    </div>
  );
}
