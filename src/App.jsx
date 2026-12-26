import { useEffect, useMemo, useState, createContext, useContext, useCallback, useRef } from 'react';
import { carregarBanco, carregarProvas } from './dados.js';
import * as P from './nucleo/progresso.js';
import * as A from './nucleo/armazenamento.js';
import { sairDaConta, servico, usuarioDaConta } from './nucleo/conta.js';
import Entrada from './telas/Entrada.jsx';
import Inicio from './telas/Inicio.jsx';
import Praticar from './telas/Praticar.jsx';
import Revisar from './telas/Revisar.jsx';
import Progresso from './telas/Progresso.jsx';
import Sessao from './telas/Sessao.jsx';
import Relatorio from './telas/Relatorio.jsx';
import Provas from './telas/Provas.jsx';
import Prova from './telas/Prova.jsx';
import Acompanhar from './telas/Acompanhar.jsx';
import Ajustes from './telas/Ajustes.jsx';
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

export default function App() {
  const [banco, setBanco] = useState(null);
  const [provas, setProvas] = useState(null);
  const [casosProva, setCasosProva] = useState({});
  const [erro, setErro] = useState(null);
  const [usuario, setUsuario] = useState(() => A.lerUsuarioAtual());
  const [prog, setProg] = useState(null);
  const [rota, setRota] = useState(rotaAtual);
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
      salvarRef.current = setTimeout(() => {
        pendente.current = null;
        if (!repo) return;
        setSincronia('salvando');
        repo.salvar(novo).then((r) => {
          setSincronia('ok');
          if (r && r !== novo) setProg((agora) => (agora === novo ? r : P.juntar(JSON.parse(JSON.stringify(agora)), r)));   // veio coisa de outro aparelho
        }).catch(() => setSincronia('erro'));
      }, 350);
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

  // voltou do Google, ou a conta já estava ligada: confirma quem é e o papel, que o servidor decide
  useEffect(() => {
    usuarioDaConta().then((u) => {
      if (u) setUsuario((antes) => (antes?.id === u.id && antes.papel === u.papel && antes.nome === u.nome ? antes : A.gravarUsuarioAtual(u)));
      else if (navigator.onLine) servico().then((s) => { if (s) setUsuario((antes) => (antes?.modo === 'conta' ? A.gravarUsuarioAtual(null) : antes)); });
    }).catch(() => {});
  }, []);

  const entrar = useCallback((u) => { A.gravarUsuarioAtual(u); setUsuario(u); ir('inicio'); }, []);
  const sair = useCallback(() => { sairDaConta(); A.gravarUsuarioAtual(null); setUsuario(null); setSessao(null); ir('inicio'); }, [setSessao]);

  const valor = useMemo(
    () => ({ banco, prog, atualizar, setProg, sessao, setSessao, rota, usuario, entrar, sair, repo, provas, casosProva, pedirProvas, sincronia }),
    [banco, prog, atualizar, sessao, setSessao, rota, usuario, entrar, sair, repo, provas, casosProva, pedirProvas, sincronia]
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
          <Topo rota={rota} prog={null} usuario={null} />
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
    acompanhar: Acompanhar, ajustes: Ajustes, entrada: Entrada,
  };
  const Tela = telas[rota.caminho] || Inicio;

  return (
    <Ctx.Provider value={valor}>
      <div className="app">
        <Topo rota={rota} prog={prog} usuario={usuario} onBusca={() => setBuscaAberta(true)} sincronia={sincronia} />
        {!online && <div className="sem-rede">Sem internet. Suas respostas continuam sendo salvas neste aparelho.</div>}
        <main className="conteudo"><Tela key={rota.caminho + (rota.params.get('aula') || '')} /></main>
        {buscaAberta && <Busca aoFechar={() => setBuscaAberta(false)} />}
      </div>
    </Ctx.Provider>
  );
}

function Topo({ rota, prog, usuario, onBusca, sincronia }) {
  const st = prog ? P.estatisticas(prog, null) : null;
  const itens = [
    ['montar', 'Praticar'],
    ['revisar', 'Revisar'],
    ['provas', 'Provas'],
    ['progresso', 'Progresso'],
  ];

  return (
    <header className="topo">
      <div className="topo-dentro">
        <a className="marca" href="#/inicio"><b>NEBLI</b></a>
        {usuario && (
          <nav className="nav">
            {itens.map(([c, nome]) => (
              <a key={c} href={'#/' + c}
                 className={rota.caminho === c || (c === 'progresso' && ['desempenho', 'historico'].includes(rota.caminho)) ? 'ativo' : ''}>
                {nome}
              </a>
            ))}
          </nav>
        )}
        <div className="topo-fim">
          <BotaoTema />
          {usuario && (
            <>
              <button className="bt fantasma p" onClick={onBusca} title="Buscar (⌘K)">Buscar</button>
              {st?.paraHoje > 0 && (
                <a href="#/revisar" className="nota ambar">{st.paraHoje} para revisar</a>
              )}
              {usuario.papel === 'monitor' && usuario.modo === 'conta' && <a href="#/acompanhar" className="bt p">Acompanhar alunos</a>}
              <a href="#/ajustes" className="pilula" title={usuario.modo === 'conta' ? usuario.email : 'perfil neste navegador'}>
                {sincronia === 'salvando' ? '… ' : sincronia === 'erro' ? '! ' : ''}{usuario.nome}
              </a>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
