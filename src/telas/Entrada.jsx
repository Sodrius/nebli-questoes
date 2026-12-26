import { useState } from 'react';
import { usar } from '../App.jsx';
import * as A from '../nucleo/armazenamento.js';

export default function Entrada() {
  const { entrar } = usar();
  const [perfis, setPerfis] = useState(() => A.lerPerfis());
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  function criar(papel) {
    if (!nome.trim()) { setAviso('Escreva um nome para o perfil.'); return; }
    const p = A.criarPerfil(nome, papel);
    setPerfis(A.lerPerfis());
    entrar({ id: p.id, nome: p.nome, papel: p.papel, modo: 'local' });
  }

  async function entrarTurma() {
    if (!codigo.trim()) { setAviso('Falta o código da turma.'); return; }
    if (!nome.trim()) { setAviso('Escreva o seu nome para a turma saber quem é.'); return; }
    setOcupado(true);
    setAviso('');
    const r = await A.entrarNaTurma(codigo.trim(), nome.trim());
    setOcupado(false);
    if (r.ok) { entrar(r.usuario); return; }
    setAviso(
      r.status === 501 || r.status === 0
        ? 'A turma ainda não está ligada neste servidor. Dá para estudar no modo deste navegador normalmente.'
        : `Não consegui entrar: ${r.motivo}`
    );
  }

  return (
    <>
      <section className="hero curto">
        <div className="dentro">
          <h1 style={{ fontSize: 'clamp(38px, 6vw, 68px)' }}>Quem está estudando?</h1>
          <p className="sub" style={{ marginTop: 14 }}>
            Questões da UC03, Princípios do Desenvolvimento das Doenças.
          </p>
        </div>
      </section>

      <section className="faixa"><div className="dentro estreito">
        {perfis.length > 0 && (
          <>
            <div className="cabeca"><h2>Perfis deste navegador</h2></div>
            <div className="grade g-auto" style={{ marginBottom: 44 }}>
              {perfis.map((p) => (
                <div key={p.id} className="cartao alvo" style={{ position: 'relative' }}>
                  <button
                    onClick={() => entrar({ id: p.id, nome: p.nome, papel: p.papel, modo: 'local' })}
                    style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', width: '100%' }}
                  >
                    <h3 style={{ fontSize: 22 }}>{p.nome}</h3>
                    <div style={{ color: 'var(--tinta-3)', fontSize: 13, marginTop: 6 }}>
                      {p.papel === 'monitor' ? 'monitor' : 'aluno'} · desde {p.criadoEm}
                    </div>
                    <div style={{ marginTop: 16, fontSize: 13.5, color: 'var(--tinta)' }}>Entrar →</div>
                  </button>
                  <button
                    className="bt fantasma p"
                    style={{ position: 'absolute', top: 14, right: 14 }}
                    onClick={() => { if (confirm(`Apagar o perfil ${p.nome} e todo o histórico dele neste navegador?`)) { A.removerPerfil(p.id); setPerfis(A.lerPerfis()); } }}
                  >
                    apagar
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="grade g2">
          <div className="cartao">
            <h3 style={{ fontSize: 22 }}>Começar sozinho</h3>
            <p style={{ color: 'var(--tinta-3)', fontSize: 14, marginTop: 8 }}>
              O progresso fica só neste navegador.
            </p>
            <input className="campo" style={{ marginTop: 14 }} placeholder="Seu nome" value={nome}
              onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && criar('aluno')} />
            <div className="linha quebra" style={{ gap: 10, marginTop: 12 }}>
              <button className="bt cheio" onClick={() => criar('aluno')}>Criar perfil de aluno</button>
            </div>
          </div>

          <div className="cartao">
            <h3 style={{ fontSize: 22 }}>Entrar numa turma</h3>
            <p style={{ color: 'var(--tinta-3)', fontSize: 14, marginTop: 8 }}>
              Suas respostas e notas ficam visíveis para o professor e os monitores. Quem é monitor entra aqui com o código de monitor.
            </p>
            <input className="campo" style={{ marginTop: 14 }} placeholder="Seu nome" value={nome} onChange={(e) => setNome(e.target.value)} />
            <input className="campo" style={{ marginTop: 10 }} placeholder="Código da turma" value={codigo}
              onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && entrarTurma()} />
            <button className="bt cheio" style={{ marginTop: 12 }} onClick={entrarTurma} disabled={ocupado}>
              {ocupado ? 'Entrando…' : 'Entrar na turma'}
            </button>
          </div>
        </div>

        {aviso && <div className="cartao plano" style={{ marginTop: 18 }}>{aviso}</div>}
      </div></section>
    </>
  );
}
