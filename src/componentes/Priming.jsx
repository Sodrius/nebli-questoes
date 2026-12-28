import { useState } from 'react';

// Duas objetivas curtas antes da discursiva. Responder (ou errar) antes de estudar melhora o que fica depois:
// é o efeito de pré-teste. Quem não quiser, pula.
const ARTIGO = 'https://link.springer.com/article/10.1007/s10648-023-09814-5';

export default function Priming({ itens, aoFechar }) {
  const [n, setN] = useState(0);
  const [escolha, setEscolha] = useState(null);
  const [porque, setPorque] = useState(false);
  const q = itens[n];
  if (!q) return null;

  function responder(i) {
    if (escolha != null) return;
    setEscolha(i);
  }
  function adiante() {
    setEscolha(null);
    if (n + 1 < itens.length) setN(n + 1); else aoFechar();
  }

  return (
    <div className="cartao priming">
      <div className="linha espaco">
        <span className="rotulo">Antes de escrever · {n + 1} de {itens.length}</span>
        <button className="link" onClick={aoFechar}>Pular</button>
      </div>
      <p className="priming-pergunta">{q.pergunta}</p>
      <div className="priming-alts">
        {q.alternativas.map((alt, i) => {
          const certa = i === q.certa;
          const classe = escolha == null ? '' : certa ? ' certa' : i === escolha ? ' errada' : ' apagada';
          return (
            <button key={i} className={'priming-alt' + classe} onClick={() => responder(i)}>
              <span className="priming-letra">{'abcde'[i]}</span>{alt}
            </button>
          );
        })}
      </div>
      {escolha != null && (
        <>
          <p className="priming-porque">{q.porque}</p>
          <button className="bt cheio p" onClick={adiante}>{n + 1 < itens.length ? 'Próxima' : 'Ir para o caso'}</button>
        </>
      )}
      <p className="priming-nota">
        <button className="link" onClick={() => setPorque(!porque)}>Por que antes?</button>
        {porque && <span> Errar antes de ler faz a leitura render mais: é o efeito de pré-teste.{' '}
          <a href={ARTIGO} target="_blank" rel="noreferrer">a pesquisa</a></span>}
      </p>
    </div>
  );
}
