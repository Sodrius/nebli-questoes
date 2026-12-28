import { useEffect, useMemo, useState, createContext, useContext, useCallback, useRef, lazy, Suspense } from 'react';
import { carregarBanco, carregarProvas } from './dados.js';
import * as P from './nucleo/progresso.js';
import * as A from './nucleo/armazenamento.js';
import { sairDaConta, servico, usuarioDaConta } from './nucleo/conta.js';
import Entrada from './telas/Entrada.jsx';
import Inicio from './telas/Inicio.jsx';
const Praticar = lazy(() => import('./telas/Praticar.jsx'));
const Revisar = lazy(() => import('./telas/Revisar.jsx'));
const Progresso = lazy(() => import('./telas/Progresso.jsx'));
const Sessao = lazy(() => import('./telas/Sessao.jsx'));
const Relatorio = lazy(() => import('./telas/Relatorio.jsx'));
const Provas = lazy(() => import('./telas/Provas.jsx'));
const Prova = lazy(() => import('./telas/Prova.jsx'));
const Acompanhar = lazy(() => import('./telas/Acompanhar.jsx'));
const Ajustes = lazy(() => import('./telas/Ajustes.jsx'));
const Baixar = lazy(() => import('./telas/Baixar.jsx'));
import Busca from './componentes/Busca.jsx';
import BotaoTema from './componentes/BotaoTema.jsx';

const Ctx = createContext(null);
export const usar = () => useContext(Ctx);

function rotaAtual() {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [caminho, busca] = h.split('?');
  return { caminho: caminho || 'inicio', params: new URLSearchParams(busca || '') };
}

export function ir(caminho) {
  window.location.hash = '#/' + caminho;
}

const CHAVE_SESSAO = 'nebli-sessao-v2';
const CHAVE_BARRA = 'nebli-barra';

// Onde fica o menu: 'lado' (coluna à esquerda) ou 'topo'. Ajustável nas configurações.
// Enquanto se responde uma questão, o menu vai sempre para cima, para sobrar largura.
export function lerBarra() {
  try { return localStorage.getItem(CHAVE_BARRA) === 'topo' ? 'topo' : 'lado'; } catch { return 'lado'; }
}

export default function App() {
  const [banco, setBanco] = useState(null);
  const [provas, setProvas] = useState(null);
  const [casosProva, setCasosProva] = useState({});
  const [erro, setErro] = useState(null);
  const [usuario, setUsuario] = useState(() => A.lerUsuarioAtual());
  const [prog, setProg] = useState(null);
  const [rota, setRota] = useState(rotaAtual);
  const [barra, setBarraBruta] = useState(lerBarra);
  const setBarra = useCallback((v) => { try { localStorage.setItem(CHAVE_BARRA, v); } catch { /* só não lembra */ } setBarraBruta(v); }, []);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [sincronia, setSincronia] = useState('ok');
  const [online, setOnline] = useState(() => navigator.onLine);
  const repo = useMemo(() => (usuario ? A.criarRepositorio(usuario) : null), [usuario]);
  const salvarRef = useRef(null);
  const pendente = useRef(null);

  const [sessao, setSessaoBruta] = useState(() => {
    try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null'); } catch { return null; }
  });

  const setSessao = useCallback((valor) => {
    setSessaoBruta((antes) => {
      const s = typeof valor === 'function' ? valor(antes) : valor;
      try {
        if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
        else localStorage.removeItem(CHAVE_SESSAO);
      } catch { /* sem espaço: a sessão segue só na memória */ }
      return s;
    });
  }, []);

  useEffect(() => { carregarBanco().then(setBanco).catch((e) => setErro(e.message)); }, []);

  // carrega o progresso do perfil escolhido
  useEffect(() => {
    let vivo = true;
    if (!repo) { setProg(null); return; }
    setSincronia('carregando');
    repo.carregar()
      .then((p) => { if (vivo) { setProg(P.normalizar(p)); setSincronia('ok'); } })
      .catch(() => { if (vivo) { setProg(P.vazio()); setSincronia('erro'); } });
    return () => { vivo = false; };
  }, [repo]);

  // grava com um respiro, para não escrever a cada tecla
  const atualizar = useCallback((fn) => {
    setProg((anterior) => {
      const novo = typeof fn === 'function' ? fn(anterior) : fn;
      clearTimeout(salvarRef.current);
      pendente.current = novo;
      repo?.salvarLocal?.(novo);          // no aparelho, na hora; no servidor, com respiro
      salvarRef.current = setTimeout(() => {
        pendente.current = null;
        if (!repo) return;
        setSincronia('salvando');
        repo.salvar(novo).then((r) => {
          setSincronia('ok');
          if (r && r !== novo) setProg((agora) => (agora === novo ? r : P.juntar(JSON.parse(JSON.stringify(agora)), r)));   // veio coisa de outro aparelho
        }).catch(() => setSincronia('erro'));
      }, 2000);
      return novo;
    });
  }, [repo]);

  // fechou ou recarregou antes do respiro: grava na hora
  useEffect(() => {
    const f = () => { if (repo && pendente.current) { repo.salvar(pendente.current).catch(() => {}); pendente.current = null; } };
    window.addEventListener('pagehide', f);
    return () => window.removeEventListener('pagehide', f);
  }, [repo]);

  useEffect(() => {
    const liga = () => setOnline(true);
    const desliga = () => setOnline(false);
    window.addEventListener('online', liga);
    window.addEventListener('offline', desliga);
    return () => { window.removeEventListener('online', liga); window.removeEventListener('offline', desliga); };
  }, []);

  useEffect(() => {
    const f = () => setRota(rotaAtual());
    window.addEventListener('hashchange', f);
    if (!window.location.hash) window.location.hash = '#/inicio';
    return () => window.removeEventListener('hashchange', f);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [rota.caminho]);

  useEffect(() => {
    document.body.classList.toggle('rota-sessao', ['sessao', 'prova'].includes(rota.caminho));
  }, [rota.caminho]);

  // busca global
  useEffect(() => {
    const f = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setBuscaAberta((v) => !v); }
      if (e.key === 'Escape') setBuscaAberta(false);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  const pedirProvas = useCallback(async () => {
    if (provas) return provas;
    const d = await carregarProvas();
    setProvas(d.questoes);
    setCasosProva(d.casos);
    return d.questoes;
  }, [provas]);

  // A conta é obrigatória quando há servidor: o progresso tem de acompanhar a pessoa em qualquer aparelho.
  // Perfil só deste navegador vale apenas enquanto não houver servidor de contas configurado.
  useEffect(() => {
    usuarioDaConta().then((u) => {
      if (u) { setUsuario((antes) => (antes?.id === u.id && antes.papel === u.papel && antes.nome === u.nome ? antes : A.gravarUsuarioAtual(u))); return; }
      if (!navigator.onLine) return;
      servico().then((s) => {
        if (!s) return;
        setUsuario((antes) => (antes && (antes.modo === 'conta' || s.email) ? A.gravarUsuarioAtual(null) : antes));
      });
    }).catch(() => {});
  }, []);

  // Quando o site fica ocioso, puxa o código das outras telas: a primeira visita a cada uma abre na hora.
  useEffect(() => {
    const puxar = () => {
      import('./telas/Praticar.jsx'); import('./telas/Revisar.jsx'); import('./telas/Sessao.jsx');
      import('./telas/Provas.jsx'); import('./telas/Progresso.jsx');
    };
    const t = setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(puxar, { timeout: 4000 }) : puxar()), 1200);
    return () => clearTimeout(t);
  }, []);

  const entrar = useCallback((u) => { A.gravarUsuarioAtual(u); setUsuario(u); ir('inicio'); }, []);
  const sair = useCallback(() => { sairDaConta(); A.gravarUsuarioAtual(null); setUsuario(null); setSessao(null); ir('inicio'); }, [setSessao]);

  const valor = useMemo(
    () => ({ banco, prog, atualizar, setProg, sessao, setSessao, rota, usuario, entrar, sair, repo, provas, casosProva, pedirProvas, sincronia, barra, setBarra }),
    [banco, prog, atualizar, sessao, setSessao, rota, usuario, entrar, sair, repo, provas, casosProva, pedirProvas, sincronia, barra, setBarra]
  );

  if (erro) {
    return <div className="carregando"><strong>Não consegui abrir o banco.</strong><span>{erro}</span></div>;
  }
  if (!banco) {
    return <div className="carregando"><div className="girando" /><span>Carregando o banco de questões…</span></div>;
  }
  if (!usuario || !prog) {
    return (
      <Ctx.Provider value={valor}>
        <div className="app">
          <Barra lado={false} rota={rota} usuario={null} />
          <main className="conteudo">{!usuario ? <Entrada /> : <div className="carregando"><div className="girando" /><span>Abrindo o seu histórico…</span></div>}</main>
        </div>
      </Ctx.Provider>
    );
  }

  const telas = {
    inicio: Inicio, montar: Praticar, buscar: Praticar, praticar: Praticar,
    sessao: Sessao, relatorio: Relatorio, revisar: Revisar,
    provas: Provas, prova: Prova,
    progresso: Progresso, desempenho: Progresso, historico: Progresso,
    acompanhar: Acompanhar, ajustes: Ajustes, baixar: Baixar, entrada: Entrada,
  };
  const Tela = telas[rota.caminho] || Inicio;

  const respondendo = ['sessao', 'prova'].includes(rota.caminho);
  const lado = barra === 'lado' && !respondendo;

  return (
    <Ctx.Provider value={valor}>
      <div className={'app' + (lado ? ' com-lado' : '')}>
        <Barra lado={lado} rota={rota} usuario={usuario} onBusca={() => setBuscaAberta(true)} sincronia={sincronia} />
        <div className="corpo">
          {!online && <div className="sem-rede">Sem internet. Suas respostas continuam sendo salvas neste aparelho.</div>}
          <main className="conteudo">
            <Suspense fallback={<div className="carregando"><div className="girando" /></div>}>
              <div className="pagina" key={rota.caminho + (rota.params.get('aula') || '')}><Tela /></div>
            </Suspense>
          </main>
        </div>
        {buscaAberta && <Busca aoFechar={() => setBuscaAberta(false)} />}
      </div>
    </Ctx.Provider>
  );
}

const ITENS = [
  ['inicio', 'Início', 'M4 11l8-7 8 7M6 10v10h12V10'],
  ['montar', 'Praticar', 'M3 5h18M3 12h18M3 19h12'],
  ['provas', 'Provas', 'M6 3h9l4 4v14H6zM14 3v5h5'],
  ['revisar', 'Revisar', 'M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4'],
  ['progresso', 'Progresso', 'M4 20V9M10 20V4M16 20v-7M22 20H2'],
];
const ativa = (rota, c) => rota.caminho === c
  || (c === 'progresso' && ['desempenho', 'historico'].includes(rota.caminho))
  || (c === 'montar' && ['praticar', 'buscar', 'sessao', 'relatorio'].includes(rota.caminho))
  || (c === 'provas' && rota.caminho === 'prova');

function Barra({ lado, rota, usuario, onBusca, sincronia }) {
  const nome = usuario?.nome;
  const conta = usuario && (
    <>
      {usuario.papel === 'monitor' && usuario.modo === 'conta' && <a href="#/acompanhar" className="bt p">Acompanhar alunos</a>}
      <a href="#/ajustes" className="pilula" title={usuario.modo === 'conta' ? usuario.email : 'perfil neste navegador'}>
        {sincronia === 'salvando' ? '… ' : sincronia === 'erro' ? '! ' : ''}{nome}
      </a>
    </>
  );

  if (lado) {
    return (
      <aside className="lateral">
        <a className="marca" href="#/inicio"><b>NEBLI</b><span className="marca-uc">UC03</span></a>
        {usuario && <button className="busca-lado" onClick={onBusca} title="Buscar (⌘K)"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>Buscar<kbd>⌘K</kbd></button>}
        {usuario && (
          <nav className="nav-lado">
            {ITENS.map(([c, texto, d]) => (
              <a key={c} href={'#/' + c} className={ativa(rota, c) ? 'ativo' : ''}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
                {texto}
              </a>
            ))}
          </nav>
        )}
        <div className="lateral-fim"><BotaoTema />{conta}</div>
      </aside>
    );
  }

  return (
    <header className="topo">
      <div className="topo-dentro">
        <a className="marca" href="#/inicio"><b>NEBLI</b><span className="marca-uc">UC03</span></a>
        {usuario && (
          <nav className="nav">
            {ITENS.map(([c, texto]) => <a key={c} href={'#/' + c} className={ativa(rota, c) ? 'ativo' : ''}>{texto}</a>)}
          </nav>
        )}
        <div className="topo-fim"><button className="bt fantasma p" onClick={onBusca} title="Buscar (⌘K)">Buscar</button><BotaoTema />{conta}</div>
      </div>
    </header>
  );
}
