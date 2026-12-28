import { useEffect, useMemo, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import { sessaoDeItens, MATERIAS, nomeCurto, corNota, nomeProva } from '../dados.js';

// Revisar é a linha do tempo do seu estudo, com o que vale a pena refazer em cima.
// Cada tentativa é uma linha: a nota daquela vez, quando foi e quantas vezes você já fez.
export default function Revisar() {
  const { banco, prog, provas, pedirProvas, setSessao, atualizar } = usar();
  const [materia, setMateria] = useState(null);
  const [ordem, setOrdem] = useState('recentes');
  const [so, setSo] = useState('tudo');
  const [quantas, setQuantas] = useState(40);
  useEffect(() => { if (!provas) pedirProvas().catch(() => {}); }, [provas, pedirProvas]);

  const todas = useMemo(() => P.tentativas(prog, banco, provas || []), [prog, banco, provas]);

  const lista = useMemo(() => {
    let l = todas.filter((t) => (!materia || t.materia === materia));
    if (so === 'fracas') l = l.filter((t) => t.nota < 70);
    if (so === 'uma') l = l.filter((t) => t.de === 1);
    if (so === 'aulas') l = l.filter((t) => t.tipo === 'item');
    if (so === 'provas') l = l.filter((t) => t.tipo === 'prova');
    const dias = (t) => P.diasDesde(t.data) ?? 0;
    if (ordem === 'antigas') l = [...l].sort((a, b) => dias(b) - dias(a));
    if (ordem === 'piores') l = [...l].sort((a, b) => a.nota - b.nota || dias(b) - dias(a));
    if (ordem === 'esquecendo') l = [...l].sort((a, b) => peso(b) - peso(a));
    return l;
  }, [todas, materia, so, ordem]);

  // O que o aluno deveria refazer agora, com um motivo em cada caso.
  const sugestoes = useMemo(() => montarSugestoes(prog, banco, materia), [prog, banco, materia]);

  function praticar(itens, descricao) {
    if (!itens.length) return;
    setSessao(sessaoDeItens(itens, { descricao }));
    ir('sessao');
  }
  const refazer = (t) => (t.tipo === 'item' ? praticar([t.item], `Refazendo · ${t.onde}`) : ir(t.ir));

  const feitas = todas.length;
  const perguntas = new Set(todas.map((t) => t.chave)).size;

  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        {[['tudo', 'Tudo'], ['fracas', 'Abaixo de 70%'], ['uma', 'Só fiz uma vez'], ['aulas', 'Das aulas'], ['provas', 'De provas']].map(([id, nome]) => (
          <button key={id} className={so === id ? 'ativa' : ''} onClick={() => setSo(id)}>{nome}</button>
        ))}
        <div className="abas-fim">
          <span className="discreto">{feitas} {feitas === 1 ? 'resposta' : 'respostas'} · {perguntas} {perguntas === 1 ? 'pergunta' : 'perguntas'}</span>
        </div>
      </div></nav>

      <section className="faixa"><div className="dentro estreito">
        {sugestoes.length > 0 && (
          <>
            <h2 style={{ marginBottom: 14 }}>Vale refazer agora</h2>
            <div className="sugestoes">
              {sugestoes.map((s) => (
                <button key={s.id} className="sugestao" onClick={() => praticar(s.itens.slice(0, 12), s.nome)}>
                  <span className="sg-n">{s.itens.length}</span>
                  <span className="sg-t">{s.nome}</span>
                  <span className="sg-d">{s.porque}</span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="linha espaco quebra" style={{ margin: '40px 0 12px', gap: 12 }}>
          <div>
            <h2>Tudo o que você respondeu</h2>
            <p className="sub-h2">Uma linha por resposta, da mais recente para a mais antiga.</p>
          </div>
        </div>
        <div className="filtros-rolo">
          <div className="escolhas">
            <span className="fr-rotulo">Ordem</span>
            {[['recentes', 'Mais recentes'], ['antigas', 'Mais antigas'], ['piores', 'Menor nota'], ['esquecendo', 'Esquecendo']].map(([id, nome]) => (
              <button key={id} className={'escolha p ' + (ordem === id ? 'ativa' : '')} onClick={() => setOrdem(id)}>{nome}</button>
            ))}
          </div>
          <div className="escolhas">
            <span className="fr-rotulo">Matéria</span>
            <button className={'escolha p ' + (!materia ? 'ativa' : '')} onClick={() => setMateria(null)}>Todas</button>
            {MATERIAS.map((d) => <button key={d} className={'escolha p ' + (materia === d ? 'ativa' : '')} onClick={() => setMateria(d)}>{nomeCurto(d)}</button>)}
          </div>
        </div>

        {lista.length === 0 && <div className="vazio">Nada aqui ainda. <a className="link" href="#/montar">Praticar</a></div>}

        <div className="rolo">
          {lista.slice(0, quantas).map((t, i, l) => (
            <div key={t.chave + '#' + t.vez}>
            {['recentes', 'antigas'].includes(ordem) && balde(t.data) !== (i ? balde(l[i - 1].data) : null) && (
              <h3 className="rolo-titulo">{balde(t.data)}</h3>
            )}
            <div className={'rolo-linha' + (t.vez < t.de ? ' antiga' : '')}>
              <span className={'nota ' + corNota(t.nota)}>{t.nota}%</span>
              <span className="crescer">
                <span className="rl-titulo">{t.titulo.length > 180 ? t.titulo.slice(0, 180) + '…' : t.titulo}</span>
                <span className="rl-onde">
                  {t.tipo === 'prova' ? `${nomeProva(t.questao.ano, t.questao.prova)}, questão ${t.questao.numero}` : t.onde}
                  {' · '}{quando(t.data)}
                  {t.de > 1 && ` · ${ordinal(t.vez)} de ${t.de} tentativas`}
                  {t.segundos > 0 && ` · ${P.duracao(t.segundos)}`}
                </span>
              </span>
              {t.vez === t.de && <button className="bt p" onClick={() => refazer(t)}>Refazer</button>}
              {t.vez === t.de && (
                <button className="bt fantasma p" title="Volta a contar como não respondida"
                  onClick={() => { if (confirm('Apagar as suas respostas desta pergunta? Ela volta a aparecer como não respondida.')) atualizar((p) => P.esquecer(p, t.chave, t.tipo === 'item' ? 'itens' : 'provas')); }}>Zerar</button>
              )}
            </div>
            </div>
          ))}
        </div>
        {lista.length > quantas && <button className="bt" style={{ marginTop: 18 }} onClick={() => setQuantas(quantas + 60)}>Mostrar mais ({lista.length - quantas})</button>}
      </div></section>
    </>
  );
}

// Quanto esta resposta "pesa" para voltar: nota baixa e tempo parado contam juntos.
const peso = (t) => (100 - t.nota) + Math.min(120, P.diasDesde(t.data) || 0) * 1.2;
// Divide a lista por período, para a rolagem não virar um bloco só.
function balde(data) {
  const d = P.diasDesde(data) ?? 0;
  if (d <= 0) return 'Hoje';
  if (d === 1) return 'Ontem';
  if (d <= 7) return 'Nesta semana';
  if (d <= 30) return 'Neste mês';
  if (d <= 180) return 'Nos últimos seis meses';
  return 'Mais antigas';
}
const ordinal = (n) => ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '7ª', '8ª'][n - 1] || `${n}ª`;

function quando(data) {
  const d = P.diasDesde(data);
  if (d == null) return '';
  if (d <= 0) return 'hoje';
  if (d === 1) return 'ontem';
  if (d < 30) return `há ${d} dias`;
  if (d < 365) return `há ${Math.round(d / 30)} ${Math.round(d / 30) === 1 ? 'mês' : 'meses'}`;
  return `há ${(d / 365).toFixed(1).replace('.', ',')} anos`;
}

function montarSugestoes(prog, banco, materia) {
  const base = banco.itens.filter((i) => !materia || i.questao.aula.disciplina === materia);
  const r = (i) => prog.itens[i.chave];
  const feito = (i) => r(i)?.tentativas?.length;
  const fora = [];
  const grupo = (id, nome, porque, itens) => { if (itens.length) fora.push({ id, nome, porque, itens }); };

  grupo('erros', 'Errei e nunca refiz', 'abaixo de 70% na única vez que você respondeu',
    base.filter((i) => feito(i) && r(i).tentativas.length === 1 && P.notaBase(r(i)) < 70));
  grupo('meio', 'Fiquei no meio do caminho', 'entre 70% e 99%, e já faz uma semana',
    base.filter((i) => feito(i) && r(i).ultimaNota >= 70 && r(i).ultimaNota < 100 && (P.diasDesde(r(i).ultimaEm) || 0) >= 7));
  grupo('parado', 'Faz tempo que não vejo', 'respondido há mais de 30 dias',
    base.filter((i) => feito(i) && (P.diasDesde(r(i).ultimaEm) || 0) >= 30));
  grupo('marcadas', 'As que eu marquei', 'você pôs estrela para voltar', base.filter((i) => r(i)?.marcado));
  grupo('novas', 'Ainda não respondi', 'perguntas que você nunca abriu', base.filter((i) => !feito(i)));

  const ordenar = (l) => [...l].sort((a, b) => (P.notaBase(r(a)) ?? 0) - (P.notaBase(r(b)) ?? 0));
  return fora.map((s) => ({ ...s, itens: s.id === 'novas' ? s.itens : ordenar(s.itens) }));
}
