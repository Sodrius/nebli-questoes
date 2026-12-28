import { useEffect, useState } from 'react';
import { usar } from '../App.jsx';
import { entrarComEmail, entrarComGoogle, servico, usuarioDaConta } from '../nucleo/conta.js';

const RECADOS = {
  'Invalid login credentials': 'E-mail ou senha não conferem.',
  'Email not confirmed': 'Falta confirmar o e-mail. Procure a mensagem na caixa de entrada ou no spam.',
};
const recado = (e) => RECADOS[e?.message] || e?.message || 'Não consegui agora. Tente de novo em instantes.';

// A entrada é pela conta Google: o progresso fica no servidor e acompanha a pessoa
// em qualquer aparelho. O formulário de e-mail e senha só aparece com ?qa=1 na
// barra de endereço, para os testes automáticos do próprio site.
export default function Entrada() {
  const { entrar } = usar();
  const [aviso, setAviso] = useState('');
  const [servidor, setServidor] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [form, setForm] = useState({ email: '', senha: '' });
  const qa = typeof window !== 'undefined' && window.location.href.includes('qa=1');

  useEffect(() => {
    servico().then((s) => setServidor(s ? { google: s.google, email: s.email } : { google: false, email: false }));
  }, []);

  const muda = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  async function enviar(e) {
    e?.preventDefault();
    setAviso('');
    if (!form.email.trim() || !form.senha) { setAviso('Preencha o e-mail e a senha.'); return; }
    setOcupado(true);
    try {
      await entrarComEmail(form);
      const u = await usuarioDaConta();
      if (u) entrar(u); else setAviso('Entrei na conta, mas não consegui carregar o perfil. Recarregue a página.');
    } catch (erro) {
      setAviso(recado(erro));
    }
    setOcupado(false);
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
        {servidor === null && <div className="girando" />}

        {servidor?.google && (
          <div className="cartao entrada-google">
            <h3>Entre com a sua conta Google</h3>
            <p>
              O seu progresso fica guardado na sua conta e acompanha você em qualquer aparelho: computador, tablet e celular.
              O professor e os monitores da disciplina veem o seu nome, o seu e-mail, as suas respostas e as suas notas.
            </p>
            <button className="bt cheio bt-google" onClick={() => entrarComGoogle().catch((e) => setAviso(recado(e)))}>
              <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2.5 24 .5 14.6.5 6.5 5.9 2.6 13.8l7.8 6.1C12.3 13.9 17.7 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.9 7.2l7.6 5.9c4.4-4.1 7.1-10.2 7.1-17.6z" />
                <path fill="#FBBC05" d="M10.4 28.1c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-7.8-6.1C1 16.1 0 19.9 0 23.5s1 7.4 2.6 10.7l7.8-6.1z" />
                <path fill="#34A853" d="M24 47.5c6.2 0 11.5-2 15.3-5.5l-7.6-5.9c-2.1 1.4-4.8 2.3-7.7 2.3-6.3 0-11.7-4.4-13.6-10.3l-7.8 6.1C6.5 42.1 14.6 47.5 24 47.5z" />
              </svg>
              Continuar com o Google
            </button>
            <p className="miudo">Usamos a conta só para saber quem é você e guardar o seu estudo. Não vemos a sua senha.</p>
          </div>
        )}

        {servidor && !servidor.google && (
          <div className="cartao plano">
            <h3 style={{ fontSize: 18 }}>Entrada indisponível no momento</h3>
            <p style={{ color: 'var(--tinta-3)', fontSize: 14, marginTop: 6 }}>
              A entrada com a conta Google está fora do ar. Tente de novo em alguns minutos.
            </p>
          </div>
        )}

        {qa && servidor?.email && (
          <form className="cartao plano" style={{ marginTop: 18 }} onSubmit={enviar}>
            <h3 style={{ fontSize: 16 }}>Entrada de teste</h3>
            <input className="campo" style={{ margin: '10px 0' }} type="email" placeholder="E-mail" autoComplete="email" value={form.email} onChange={muda('email')} />
            <input className="campo" type="password" placeholder="Senha" autoComplete="current-password" value={form.senha} onChange={muda('senha')} />
            <button className="bt" style={{ marginTop: 12 }} type="submit" disabled={ocupado}>{ocupado ? 'Um instante…' : 'Entrar'}</button>
          </form>
        )}

        {aviso && <div className="cartao plano" style={{ marginTop: 18 }}>{aviso}</div>}
      </div></section>
    </>
  );
}
