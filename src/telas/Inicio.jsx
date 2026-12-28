import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import BotaoDeck from '../componentes/BotaoDeck.jsx';
import PorMateria from '../componentes/PorMateria.jsx';
import { corNota } from '../dados.js';

export default function Inicio() {
  const { banco, prog, sessao, setSessao } = usar();
  const g = P.medir(prog, banco.itens);
  const semana = P.medir(prog, banco.itens, 7);
  const aberta = sessao && !sessao.encerrado;

  return (
    <>
      <section className="hero"><div className="dentro">
        <h1>Princípios do Desenvolvimento das Doenças</h1>
        <p className="hero-sub">
          Você estuda a aula, escreve a resposta com as suas palavras e corrige pelo critério da banca, como numa prova de verdade.
          São casos clínicos reais e as questões que já caíram nas provas da UC03, com resposta comentada em cada uma.
        </p>
        <div className="linha quebra" style={{ gap: 12, marginTop: 28 }}>
          {aberta && <button className="bt cheio g" onClick={() => ir('sessao')}>Continuar de onde parei</button>}
          <a className={'bt g' + (aberta ? '' : ' cheio')} href="#/montar">Praticar por aula</a>
          <a className="bt g" href="#/provas">Fazer uma prova</a>
          <a className="bt g" href="#/revisar">Revisar</a>
          <BotaoDeck className="bt g" />
        </div>
        {aberta && <p className="discreto" style={{ marginTop: 14 }}>{sessao.descricao} · <button className="link" onClick={() => setSessao(null)}>descartar</button></p>}
      </div></section>


      {g.feitas > 0 && (
        <section className="faixa"><div className="dentro estreito">
          <div className="numeros" style={{ marginBottom: 34 }}>
            {[['Nota geral', g.nota == null ? '—' : `${g.nota}%`, 'pela primeira resposta de cada pergunta', g.nota],
              ['Últimos 7 dias', semana.nota == null ? '—' : `${semana.nota}%`, semana.feitas ? `${semana.feitas} ${semana.feitas === 1 ? 'pergunta' : 'perguntas'}` : 'nada respondido', semana.nota],
              ['Tempo por pergunta', P.duracao(g.tempo), 'em média, até corrigir', null],
              ['Respondidas', String(g.feitas), '', null]].map(([nome, valor, nota, cor]) => (
                <div key={nome} className="cartao">
                  <span className="rotulo">{nome}</span>
                  <strong className={cor == null ? '' : 'cor-' + corNota(cor)}>{valor}</strong>
                  {nota && <small>{nota}</small>}
                </div>
              ))}
          </div>
          <h2 style={{ marginBottom: 18 }}>Por matéria</h2>
          <PorMateria banco={banco} prog={prog} />
        </div></section>
      )}

      <section className="faixa"><div className="dentro estreito">
        <div className="cartao plano levar">
          <div>
            <h3>Leve o material com você</h3>
            <p>Provas antigas com gabarito, questões autorais e as suas respostas, em arquivo para ler ou imprimir.</p>
          </div>
          <a className="bt" href="#/baixar">Baixar o material</a>
        </div>
      </div></section>
    </>
  );
}
