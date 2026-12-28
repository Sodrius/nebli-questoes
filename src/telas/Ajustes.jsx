import { useRef, useState } from 'react';
import { usar, ir } from '../App.jsx';
import * as P from '../nucleo/progresso.js';
import * as A from '../nucleo/armazenamento.js';
import { guardarTudo as guardarOffline } from '../nucleo/offline.js';
import BotaoDeck from '../componentes/BotaoDeck.jsx';
import { motorPreferido, preferirMotor, temAparelho, temNavegador } from '../nucleo/ditado.js';

export default function Ajustes() {
  const [motor, setMotor] = useState(motorPreferido);
  const { prog, atualizar, usuario, sair, barra, setBarra } = usar();
  const [aviso, setAviso] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function guardarTudo() {
    setGuardando(true);
    try {
      const r = await guardarOffline({ forcar: true });
      setAviso(r.feito
        ? `Guardando ${r.arquivos} arquivos. Pode fechar: o site já abre sem internet.`
        : 'Este navegador não guarda páginas para uso sem internet.');
    } catch (e) {
      setAviso('Não deu: ' + e.message);
    }
    setGuardando(false);
  }
  const arq = useRef(null);

  function baixar() {
    const b = new Blob([P.exportar(prog, usuario)], { type: 'application/json' });
    const u = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = u;
    a.download = `nebli-${(usuario.nome || 'progresso').toLowerCase().replace(/\s+/g, '-')}-${P.hoje()}.json`;
    a.click();
    URL.revokeObjectURL(u);
  }

  function subir(e, juntando) {
    const f = e.target.files?.[0];
    if (!f) return;
    const leitor = new FileReader();
    leitor.onload = () => {
      try {
        const vindo = P.importar(String(leitor.result));
        atualizar((atualProg) => (juntando ? P.juntar(atualProg, vindo) : vindo));
        setAviso(juntando ? 'Progressos juntados.' : 'Progresso restaurado.');
      } catch (err) {
        setAviso('Não deu: ' + err.message);
      }
    };
    leitor.readAsText(f);
    e.target.value = '';
  }

  return (
    <section className="faixa"><div className="dentro estreito"><div className="coluna" style={{ gap: 18 }}>
      <div>
        <span className="rotulo">Ajustes</span>
        <h1 style={{ marginTop: 10, fontSize: 44 }}>Perfil e progresso</h1>
      </div>

      <section className="cartao">
        <div className="linha espaco quebra" style={{ gap: 14 }}>
          <div>
            <h3 style={{ fontSize: 21 }}>{usuario.nome}</h3>
            <div style={{ color: 'var(--tinta-3)', fontSize: 13.5, marginTop: 4 }}>
              {usuario.papel === 'monitor' ? 'monitor' : 'aluno'} ·{' '}
              {usuario.modo === 'conta' ? usuario.email : 'só neste navegador'}
            </div>
          </div>
          <button className="bt fantasma" onClick={() => { sair(); ir('inicio'); }}>{usuario.modo === 'conta' ? 'Sair' : 'Trocar de perfil'}</button>
        </div>
      </section>

      <section className="cartao">
        <h2 style={{ fontSize: 24 }}>Levar o progresso para outro aparelho</h2>
        <p style={{ color: 'var(--tinta-3)', marginTop: 8 }}>
          {usuario.modo === 'conta'
            ? 'O seu progresso acompanha a sua conta em qualquer aparelho. O arquivo abaixo serve como cópia de segurança.'
            : 'Sem conta, tudo fica guardado neste navegador. Baixe o arquivo para levar para outro computador, ou junte com o que você já tinha lá.'}
        </p>
        <div className="linha quebra" style={{ gap: 10, marginTop: 14 }}>
          <button className="bt cheio" onClick={baixar}>Baixar o meu progresso</button>
          <button className="bt" onClick={() => { arq.current.dataset.juntar = ''; arq.current.click(); }}>Restaurar de um arquivo</button>
          <button className="bt fantasma" onClick={() => { arq.current.dataset.juntar = '1'; arq.current.click(); }}>Juntar com um arquivo</button>
          <input ref={arq} type="file" accept="application/json" hidden onChange={(e) => subir(e, e.target.dataset.juntar === '1')} />
        </div>
        <p style={{ marginTop: 14, fontSize: 14 }}>
          Para levar as provas antigas, as questões autorais e as suas respostas em arquivo de leitura,
          abra <a href="#/baixar">Baixar o material</a>.
        </p>
        {usuario.modo === 'conta' && A.lerPerfis().map((p) => (
          <button key={p.id} className="bt" style={{ marginTop: 10 }} onClick={async () => {
            const antigo = await A.repositorioLocal(p.id).carregar();
            if (!antigo) { setAviso(`O perfil ${p.nome} está vazio.`); return; }
            atualizar((agora) => ({ ...P.juntar(JSON.parse(JSON.stringify(agora)), antigo), atualizadoEm: new Date().toISOString() }));
            setAviso(`O progresso de ${p.nome} agora está na sua conta.`);
          }}>Trazer o progresso de {p.nome}, deste navegador</button>
        ))}
        {aviso && <div className="pilula azul" style={{ marginTop: 14 }}>{aviso}</div>}
      </section>

      <section className="cartao">
        <h2 style={{ fontSize: 24 }}>Onde fica o menu</h2>
        <p className="discreto" style={{ margin: '8px 0 12px' }}>Na lateral sobra altura para as listas; em cima sobra largura. Enquanto você responde uma questão, o menu vai sempre para cima.</p>
        <div className="escolhas">
          {[['lado', 'Na lateral esquerda'], ['topo', 'Em cima']].map(([v, nome]) => (
            <button key={v} className={'escolha' + (barra === v ? ' ativa' : '')} aria-pressed={barra === v} onClick={() => setBarra(v)}>{nome}</button>
          ))}
        </div>
      </section>

      {temNavegador && temAparelho && (
        <section className="cartao">
          <h2 style={{ fontSize: 24 }}>Ditado</h2>
          <p className="discreto" style={{ margin: '8px 0 12px' }}>O do navegador escreve enquanto você fala. O deste aparelho escreve quando você para, funciona sem internet depois do primeiro uso e não envia a sua voz.</p>
          <div className="escolhas">
            {[['navegador', 'Do navegador'], ['aparelho', 'Neste aparelho']].map(([m, nome]) => (
              <button key={m} className={'escolha' + (motor === m ? ' ativa' : '')} aria-pressed={motor === m} onClick={() => { preferirMotor(m); setMotor(m); }}>{nome}</button>
            ))}
          </div>
        </section>
      )}

      <section className="cartao">
        <h2 style={{ fontSize: 24 }}>Usar sem internet</h2>
        <p style={{ color: 'var(--tinta-3)', marginTop: 8 }}>
          Baixa as questões, as provas e as figuras para este aparelho.
        </p>
        <button className="bt cheio" style={{ marginTop: 12 }} onClick={guardarTudo} disabled={guardando}>
          {guardando ? 'Preparando…' : 'Deixar pronto para usar sem internet'}
        </button>
      </section>

      <section className="cartao" style={{ borderColor: 'var(--vermelho)' }}>
        <h2 style={{ fontSize: 24 }}>Recomeçar do zero</h2>
        <p style={{ color: 'var(--tinta-3)', marginTop: 8 }}>
          Apaga notas, datas de revisão, anotações e histórico deste perfil. Não dá para desfazer.
        </p>
        <button className="bt" style={{ borderColor: 'var(--vermelho)', color: 'var(--vermelho)', marginTop: 12 }}
          onClick={() => { if (confirm('Apagar todo o progresso deste perfil?')) { atualizar(() => P.vazio()); setAviso('Progresso apagado.'); } }}>
          Apagar o meu progresso
        </button>
      </section>
    </div></div></section>
  );
}
