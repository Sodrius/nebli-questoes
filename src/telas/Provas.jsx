import { useEffect, useMemo, useState } from 'react';
import { usar } from '../App.jsx';
import { agrupar, corNota, MATERIAS, nomeCurto, somarProva, simples } from '../dados.js';

// Duas entradas para o mesmo acervo: a prova inteira, por ano, ou as questões
// de uma aula, escolhendo a matéria na coluna da esquerda.
export default function Provas() {
  const { banco, prog, provas, pedirProvas, rota } = usar();
  const [erro, setErro] = useState('');
  const inicial = rota.params.get('por');
  const [aba, setAba] = useState(MATERIAS.includes(inicial) || inicial === 'aula' ? 'aula' : 'inteira');
  const [materia, setMateria] = useState(MATERIAS.includes(inicial) ? inicial : MATERIAS[0]);
  const [busca, setBusca] = useState('');
  useEffect(() => { if (!provas) pedirProvas().catch((e) => setErro(e.message)); }, [provas, pedirProvas]);

  const porAno = useMemo(() => [...agrupar(provas || [], (q) => q.ano)].sort((a, b) => b[0] - a[0]), [provas]);
  const porAula = useMemo(() => agrupar(provas || [], (q) => q.aula), [provas]);
  const nota = (lista) => somarProva(lista, (q) => prog.provas?.[q.id]?.ultimaNota ?? null);

  if (erro) return <div className="vazio">{erro}</div>;
  if (!provas) return <div className="carregando"><div className="girando" /></div>;

  const t = simples(busca.trim());
  const aulas = banco.aulas
    .filter((a) => porAula.has(a.chave) && (t ? simples(`${a.n} ${a.titulo}`).includes(t) : a.disciplina === materia))
    .sort((a, b) => a.n - b.n);
  const contar = (d) => banco.aulas.filter((a) => a.disciplina === d && porAula.has(a.chave)).length;

  return (
    <>
      <section className="hero curto">
        <div className="dentro">
          <h1 style={{ fontSize: 'clamp(30px, 4.4vw, 46px)' }}>Provas da UC03</h1>
          <p className="sub" style={{ marginTop: 12, maxWidth: 680 }}>
            Aqui estão as questões que já caíram nas provas da UC03, com o gabarito comentado. Dois jeitos de usar o mesmo
            acervo: fazer uma <strong>prova inteira</strong>, na ordem em que ela caiu, ou fazer só as
            <strong>questões de provas anteriores que são do assunto de uma aula</strong>, para treinar logo depois de estudar.
          </p>
          <div className="escolha-modo">
            <button className={aba === 'inteira' ? 'ativa' : ''} onClick={() => setAba('inteira')}>
              <b>Prova inteira</b><small>Por ano e por prova, na ordem original</small>
            </button>
            <button className={aba === 'aula' ? 'ativa' : ''} onClick={() => setAba('aula')}>
              <b>Questões de prova por aula</b><small>O que já caiu em prova sobre a aula que você acabou de estudar</small>
            </button>
          </div>
        </div>
      </section>

      <nav className="abas"><div className="abas-dentro">
        <button className={aba === 'inteira' ? 'ativa' : ''} onClick={() => setAba('inteira')}>Prova inteira</button>
        <button className={aba === 'aula' ? 'ativa' : ''} onClick={() => setAba('aula')}>Questões de prova por aula</button>
        {aba === 'aula' && (
          <div className="abas-fim">
            <input className="campo p" style={{ width: 210 }} placeholder="Buscar aula" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
        )}
      </div></nav>

      <section className="faixa"><div className="dentro">
        {aba === 'inteira' && porAno.map(([ano, questoes]) => (
          <div key={ano} className="ano">
            <h2>{ano}</h2>
            <div className="grade-provas">
              {[...agrupar(questoes, (q) => q.prova)].sort((a, b) => a[0].localeCompare(b[0])).map(([prova, lista]) => (
                <Carta key={prova} href={`#/prova?id=${ano}-${prova}`} nome={prova.replace('sub', ' substitutiva')} lista={lista} nota={nota(lista)} />
              ))}
            </div>
          </div>
        ))}

        {aba === 'aula' && (
          <div className="praticar">
            <div className="lista-aulas">
              {MATERIAS.filter(contar).map((d) => (
                <button key={d} className={'aula-linha' + (!t && d === materia ? ' ativa' : '')} onClick={() => { setMateria(d); setBusca(''); }}>
                  <span className="crescer">{nomeCurto(d)}</span>
                  <span className="aula-n">{contar(d)}</span>
                </button>
              ))}
            </div>
            <div>
              <h1 className="titulo-painel">{t ? `Aulas com “${busca}”` : nomeCurto(materia)}</h1>
              {aulas.length === 0 && <div className="vazio">Nenhuma aula com questões de prova aqui.</div>}
              <div className="grade-provas larga" style={{ marginTop: 16 }}>
                {aulas.map((a) => (
                  <Carta key={a.chave} href={`#/prova?aula=${a.chave}`} nome={a.titulo}
                    rotulo={`Aula ${a.n}${t ? ' · ' + nomeCurto(a.disciplina) : ''}`} lista={porAula.get(a.chave)} nota={nota(porAula.get(a.chave))} />
                ))}
              </div>
              <p className="legenda-ia">A divisão por aula é uma classificação automática, feita por inteligência artificial, das questões de provas anteriores: ela indica a aula a que cada questão corresponde. Pode haver questão fora de lugar.</p>
            </div>
          </div>
        )}
      </div></section>
    </>
  );
}

function Carta({ href, nome, rotulo, lista, nota }) {
  const objetivas = lista.filter((q) => q.alternativas).length;
  return (
    <a className="carta-prova" href={href}>
      {rotulo && <span className="rotulo">{rotulo}</span>}
      <span className="cp-nome">{nome}</span>
      <span className="cp-n linha espaco">
        <span>{nota.feitas ? `${nota.feitas} de ${lista.length} feitas` : `${lista.length} ${lista.length === 1 ? 'questão' : 'questões'}`}{objetivas > 0 && ` · ${objetivas} objetiva${objetivas > 1 ? 's' : ''}`}</span>
        {nota.media != null && <span className={'nota ' + corNota(nota.media)}>{nota.media}%</span>}
      </span>
    </a>
  );
}
