import { useEffect, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import BotaoDeck from '../componentes/BotaoDeck.jsx';
import PorMateria from '../componentes/PorMateria.jsx';

export default function Inicio() {
  const { banco, prog, sessao, setSessao } = usar();
  const st = P.estatisticas(prog, banco);
  const aberta = sessao && !sessao.encerrado;
  return (
    <>
      <section className="hero"><div className="dentro">
        <h1>Princípios do Desenvolvimento das Doenças</h1>
        <div className="linha quebra" style={{ gap: 12, marginTop: 30 }}>
          {aberta && <button className="bt cheio g" onClick={() => ir('sessao')}>Continuar de onde parei</button>}
          <a className={'bt g' + (aberta ? '' : ' cheio')} href="#/montar">Praticar por aula</a>
          <a className="bt g" href="#/provas">Fazer uma prova</a>
          {st.paraHoje > 0 && <a className="bt g" href="#/revisar">Revisar</a>}
          <BotaoDeck className="bt g" />
        </div>
        {aberta && <p className="discreto" style={{ marginTop: 14 }}>{sessao.descricao} · <button className="link" onClick={() => setSessao(null)}>descartar</button></p>}
      </div></section>
      {st.feitos > 0 && <section className="faixa"><div className="dentro estreito"><h2 style={{ marginBottom: 18 }}>Por matéria</h2><PorMateria banco={banco} prog={prog} /></div></section>}
    </>
  );
}
