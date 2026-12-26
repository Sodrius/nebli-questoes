import { useEffect, useMemo, useState } from 'react';
import { usar } from '../App.jsx';
import { agrupar, corNota, MATERIAS, nomeCurto, somarProva } from '../dados.js';

export default function Provas() {
  const { banco, prog, provas, pedirProvas, rota } = usar();
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState(rota.params.get('por') || 'inteira');
  useEffect(() => { if (!provas) pedirProvas().catch((e) => setErro(e.message)); }, [provas, pedirProvas]);

  const porAno = useMemo(() => [...agrupar(provas || [], (q) => q.ano)].sort((a, b) => b[0] - a[0]), [provas]);
  const porAula = useMemo(() => agrupar(provas || [], (q) => q.aula), [provas]);
  const nota = (lista) => somarProva(lista, (q) => prog.provas?.[q.id]?.ultimaNota ?? null);

  if (erro) return <div className="vazio">{erro}</div>;
  if (!provas) return <div className="carregando"><div className="girando" /></div>;
  const materia = MATERIAS.includes(aba) ? aba : null;

  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        <button className={aba === 'inteira' ? 'ativa' : ''} onClick={() => setAba('inteira')}>Prova inteira</button>
        <span className="abas-sep">Por aula</span>
        {MATERIAS.map((m) => <button key={m} className={aba === m ? 'ativa' : ''} onClick={() => setAba(m)}>{nomeCurto(m)}</button>)}
      </div></nav>
      <section className="faixa"><div className="dentro">
        {!materia && porAno.map(([ano, questoes]) => (
          <div key={ano} className="ano">
            <h2>{ano}</h2>
            <div className="grade-provas">
              {[...agrupar(questoes, (q) => q.prova)].sort((a, b) => a[0].localeCompare(b[0])).map(([prova, lista]) => (
                <Carta key={prova} href={`#/prova?id=${ano}-${prova}`} nome={prova.replace('sub', ' substitutiva')} lista={lista} nota={nota(lista)} />
              ))}
            </div>
          </div>
        ))}
        {materia && (
          <div className="grade-provas larga">
            {banco.aulas.filter((a) => a.disciplina === materia && porAula.has(a.chave)).sort((a, b) => a.n - b.n).map((a) => {
              const lista = porAula.get(a.chave);
              return <Carta key={a.chave} href={`#/prova?aula=${a.chave}`} nome={a.titulo} rotulo={`Aula ${a.n}`} lista={lista} nota={nota(lista)} />;
            })}
          </div>
        )}
      </div></section>
    </>
  );
}

function Carta({ href, nome, rotulo, lista, nota }) {
  return (
    <a className="carta-prova" href={href}>
      {rotulo && <span className="rotulo">{rotulo}</span>}
      <span className="cp-nome">{nome}</span>
      <span className="cp-n linha espaco">
        <span>{nota.feitas ? `${nota.feitas} de ${lista.length} feitas` : `${lista.length} ${lista.length === 1 ? 'questão' : 'questões'}`}</span>
        {nota.media != null && <span className={'nota ' + corNota(nota.media)}>{nota.media}%</span>}
      </span>
    </a>
  );
}
