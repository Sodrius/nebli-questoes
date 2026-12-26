import { useState } from 'react';
import { usar } from '../App.jsx';
import Desempenho from './Desempenho.jsx';
import Historico from './Historico.jsx';

export default function Progresso() {
  const { rota } = usar();
  const [aba, setAba] = useState(rota.params.get('aba') || 'onde');
  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        {[['onde', 'Onde estou'], ['itens', 'O que já respondi'], ['anotacoes', 'Minhas anotações']].map(([id, nome]) => (
          <button key={id} className={aba === id ? 'ativa' : ''} onClick={() => setAba(id)}>{nome}</button>
        ))}
      </div></nav>
      {aba === 'onde' ? <Desempenho /> : <Historico aba={aba} />}
    </>
  );
}
