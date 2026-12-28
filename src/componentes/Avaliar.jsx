import { useEffect, useState } from 'react';
import { usar } from '../App.jsx';
import * as P from '../nucleo/progresso.js';

// Avaliação da questão pelo aluno: até 5 estrelas e um comentário livre.
// Fica no canto inferior direito da questão. Com conta, vai também para o servidor,
// de modo que dá para melhorar as questões ano a ano com o que a turma achou.
export default function Avaliar({ chave, titulo = 'Avaliar esta questão', compacto = false }) {
  const { prog, atualizar, repo } = usar();
  const a = prog.avaliacoes?.[chave] || {};
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState(a.comentario || '');
  const [passou, setPassou] = useState(0);

  useEffect(() => { setTexto(prog.avaliacoes?.[chave]?.comentario || ''); setAberto(false); }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps

  function mandar(parcial) {
    atualizar((p) => P.avaliar(p, chave, parcial));
    const cheio = { estrelas: a.estrelas, comentario: a.comentario, ...parcial };
    repo?.avaliarQuestao?.(chave, cheio).catch(() => {});
  }

  return (
    <div className={'avaliar' + (compacto ? ' compacto' : '')}>
      <div className="av-linha">
        <span className="av-titulo">{titulo}</span>
        <div className="estrelas" role="group" aria-label="Nota desta questão, de 1 a 5 estrelas" onMouseLeave={() => setPassou(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`} aria-pressed={a.estrelas === n}
              className={(passou || a.estrelas || 0) >= n ? 'cheia' : ''}
              onMouseEnter={() => setPassou(n)}
              onClick={() => mandar({ estrelas: a.estrelas === n ? 0 : n })}>★</button>
          ))}
        </div>
        <button className="link av-mais" onClick={() => setAberto(!aberto)}>
          {aberto ? 'fechar' : a.comentario ? 'ver o meu comentário' : 'comentar'}
        </button>
      </div>
      {aberto && (
        <div className="av-caixa">
          <textarea className="campo" style={{ minHeight: 70 }} value={texto} onChange={(e) => setTexto(e.target.value)}
            placeholder="O que melhoraria nesta questão? Enunciado confuso, critério injusto, figura que não ajuda…" />
          <div className="linha" style={{ marginTop: 8, gap: 10 }}>
            <button className="bt cheio p" onClick={() => { mandar({ comentario: texto }); setAberto(false); }}>Guardar</button>
            <span className="discreto">Quem escreve as questões vê o comentário sem o seu nome.</span>
          </div>
        </div>
      )}
      {!aberto && a.comentario && <p className="discreto av-eco">“{a.comentario}”</p>}
    </div>
  );
}
