import { useState } from 'react';
import { usar } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import { corNota, notaDaQuestao, nomeProva } from '../dados.js';
import Blocos from './Blocos.jsx';
import QuestaoProva from './QuestaoProva.jsx';

// Uma questão de prova sozinha, com o caso a que ela pertence.
export default function CartaoProva({ q }) {
  const { prog, atualizar, casosProva } = usar();
  const r = prog.provas?.[q.id];
  const [aberta, setAberta] = useState(false);
  const [e, setE] = useState({ vez: Date.now() });
  function muda(parcial) {
    if (typeof parcial === 'function') { setE((a) => ({ ...a, ...parcial(a) })); return; }
    const novo = { ...e, ...parcial };
    setE(novo);
    const nota = notaDaQuestao(q, novo);
    if (nota != null) atualizar((p) => P.registrarProva(p, q, { nota, resposta: novo.texto || novo.escolha || '', marcas: novo.marcas, vez: e.vez }));
  }
  return (
    <div className="cartao">
      <button className="destrava linha espaco" style={{ width: '100%', gap: 14 }} onClick={() => setAberta(!aberta)}>
        <span className="crescer">
          <span className="rotulo">{nomeProva(q.ano, q.prova)} · {q.numero} · {q.disciplina}</span>
          {!aberta && <span className="enunciado" style={{ display: 'block', marginTop: 4 }}>{q.enunciadoTexto.slice(0, 180)}</span>}
        </span>
        {r?.ultimaNota != null && <span className={'nota ' + corNota(r.ultimaNota)}>{r.ultimaNota}%</span>}
      </button>
      {aberta && (
        <div className="surge dobra">
          {casosProva?.[q.caso]?.blocos?.length > 0 && <details><summary>Ver o caso clínico</summary><Blocos className="caso-texto" blocos={casosProva[q.caso].blocos} /></details>}
          <QuestaoProva q={q} estado={e} muda={muda} />
        </div>
      )}
    </div>
  );
}
