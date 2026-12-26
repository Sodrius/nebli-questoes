import { useEffect, useState } from 'react';
import { usar } from '../App.jsx';
import * as A from '../nucleo/armazenamento.js';
import { entrarComGoogle, servico } from '../nucleo/conta.js';

// Com o Google ligado no servidor, todos entram com a conta. Enquanto não está, valem os perfis do navegador.
export default function Entrada() {
  const { entrar } = usar();
  const [perfis, setPerfis] = useState(() => A.lerPerfis());
  const [nome, setNome] = useState('');
  const [aviso, setAviso] = useState('');
  const [google, setGoogle] = useState(null);

  useEffect(() => { servico().then((s) => setGoogle(Boolean(s?.google))); }, []);

  function criar() {
    if (!nome.trim()) { setAviso('Escreva o seu nome.'); return; }
    const p = A.criarPerfil(nome);
    entrar({ id: p.id, nome: p.nome, papel: p.papel, modo: 'local' });
  }

  return (
    <>
      <section className="hero curto">
        <div className="dentro">
          <h1 style={{ fontSize: 'clamp(38px, 6vw, 68px)' }}>Quem está estudando?</h1>
          <p className="sub" style={{ marginTop: 14 }}>Questões da UC03, Princípios do Desenvolvimento das Doenças.</p>
        </div>
      </section>

      <section className="faixa"><div className="dentro estreito">
        {google === null && <div className="girando" />}

        {google && (
          <div className="cartao" style={{ marginBottom: 32 }}>
            <h3 style={{ fontSize: 22 }}>Entrar com a conta Google</h3>
            <p style={{ color: 'var(--tinta-3)', fontSize: 14, margin: '8px 0 14px' }}>
              O seu progresso acompanha você em qualquer aparelho. O professor e os monitores da disciplina veem o seu nome, o seu e-mail, as suas respostas, anotações e notas.
            </p>
            <button className="bt cheio" onClick={() => entrarComGoogle().catch(() => setAviso('Não consegui abrir o Google. Confira a internet e tente de novo.'))}>Continuar com o Google</button>
          </div>
        )}

        {google !== null && perfis.length > 0 && (
          <>
            <div className="cabeca"><h2>Perfis deste navegador</h2></div>
            <div className="grade g-auto" style={{ marginBottom: 32 }}>
              {perfis.map((p) => (
                <div key={p.id} className="cartao alvo" style={{ position: 'relative' }}>
                  <button onClick={() => entrar({ id: p.id, nome: p.nome, papel: p.papel, modo: 'local' })}
                    style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', width: '100%' }}>
                    <h3 style={{ fontSize: 22 }}>{p.nome}</h3>
                    <div style={{ color: 'var(--tinta-3)', fontSize: 13, marginTop: 6 }}>desde {p.criadoEm}</div>
                    <div style={{ marginTop: 16, fontSize: 13.5, color: 'var(--tinta)' }}>Entrar →</div>
                  </button>
                  <button className="bt fantasma p" style={{ position: 'absolute', top: 14, right: 14 }}
                    onClick={() => { if (confirm(`Apagar o perfil ${p.nome} e todo o histórico dele neste navegador?`)) { A.removerPerfil(p.id); setPerfis(A.lerPerfis()); } }}>
                    apagar
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {google === false && (
          <div className="cartao">
            <h3 style={{ fontSize: 22 }}>Começar</h3>
            <p style={{ color: 'var(--tinta-3)', fontSize: 14, marginTop: 8 }}>O progresso fica só neste navegador.</p>
            <input className="campo" style={{ marginTop: 14 }} placeholder="Seu nome" value={nome}
              onChange={(e) => setNome(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && criar()} />
            <button className="bt cheio" style={{ marginTop: 12 }} onClick={criar}>Criar perfil de aluno</button>
          </div>
        )}

        {aviso && <div className="cartao plano" style={{ marginTop: 18 }}>{aviso}</div>}
      </div></section>
    </>
  );
}
