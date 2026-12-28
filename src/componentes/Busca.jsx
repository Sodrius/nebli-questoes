import { useEffect, useMemo, useRef, useState } from 'react';
import { usar, ir } from '../App.jsx';
import { focosDoBanco, garantirRespostas, nomeCurto, nomeProva, simples } from '../dados.js';

// A resposta da busca vem em três blocos, do geral para o particular:
// a aula onde o assunto mora, as nossas questões e o que já caiu em prova.
export default function Busca({ aoFechar }) {
  const { banco, provas, pedirProvas } = usar();
  const [t, setT] = useState('');
  const [sel, setSel] = useState(0);
  const [abertos, setAbertos] = useState({});
  const entrada = useRef(null);
  const lista = useRef(null);

  const [, setProntas] = useState(false);
  useEffect(() => { entrada.current?.focus(); if (!provas) pedirProvas().catch(() => {}); garantirRespostas().then(setProntas); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSel(0); setAbertos({}); }, [t]);

  const termos = useMemo(() => simples(t).split(/\s+/).filter((x) => x.length > 1), [t]);
  const grupos = useMemo(() => (termos.length ? procurar(banco, provas || [], termos) : []), [banco, provas, termos]);
  const visiveis = grupos.map((g) => ({ ...g, itens: abertos[g.id] ? g.todos.slice(0, 60) : g.todos.slice(0, 4) }));
  const planos = visiveis.flatMap((g) => g.itens);
  const abrir = (r) => { aoFechar(); ir(r.ir); };

  function tecla(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, planos.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    if (e.key === 'Enter' && planos[sel]) abrir(planos[sel]);
  }
  useEffect(() => { lista.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  let n = -1;
  return (
    <div className="cortina" onClick={aoFechar}>
      <div className="busca" role="dialog" aria-label="Buscar" onClick={(e) => e.stopPropagation()}>
        <input ref={entrada} className="busca-campo" placeholder="Que assunto você quer estudar?" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={tecla} />
        <div className="busca-lista" ref={lista}>
          {!termos.length && (
            <div className="busca-vazia">
              <span className="rotulo">Assuntos que mais aparecem</span>
              <div className="escolhas" style={{ marginTop: 10 }}>
                {focosDoBanco(banco).slice(0, 14).map((f) => <button key={f.tema} className="escolha p" onClick={() => { setT(f.tema); entrada.current?.focus(); }}>{f.tema}</button>)}
              </div>
            </div>
          )}
          {termos.length > 0 && !planos.length && <div className="vazio">Nada com “{t}”. Tente uma palavra só, ou o nome da aula.</div>}
          {visiveis.map((g) => (
            <section key={g.id} className="busca-grupo">
              <div className="busca-cab"><span>{g.nome}</span><span className="conta">{g.todos.length}</span></div>
              {g.itens.map((r) => {
                n += 1;
                const k = n;
                return (
                  <button key={r.id} className={'busca-item' + (k === sel ? ' sel' : '')} onMouseMove={() => setSel(k)} onClick={() => abrir(r)}>
                    <span className="busca-titulo"><Destaque texto={r.titulo} termos={termos} /></span>
                    {r.trecho && <span className="busca-trecho"><Destaque texto={r.trecho} termos={termos} /></span>}
                    <span className="busca-onde">{r.onde}</span>
                  </button>
                );
              })}
              {g.todos.length > 4 && !abertos[g.id] && <button className="link busca-mais" onClick={() => setAbertos({ ...abertos, [g.id]: true })}>Ver {g.todos.length > 60 ? 'mais' : `as ${g.todos.length}`}</button>}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

// Começa a valer no início da palavra: "rim" não acha "primeiro".
const acha = (alvo, termo) => { const i = (' ' + alvo).search(new RegExp('[^a-z0-9]' + termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))); return i; };
const temTodos = (alvo, termos) => termos.every((x) => acha(alvo, x) >= 0);

function trechoCom(texto, termos, tamanho = 150) {
  const limpo = texto.replace(/\*\*/g, '').replace(/\s+/g, ' ');
  const i = Math.max(0, acha(simples(limpo), termos[0]));
  const ini = i < 60 ? 0 : limpo.indexOf(' ', i - 50) + 1;
  return (ini ? '… ' : '') + limpo.slice(ini, ini + tamanho).trim() + (limpo.length > ini + tamanho ? ' …' : '');
}

function procurar(banco, provas, termos) {
  const aulas = [], nossas = [], antigas = [];
  const porAula = new Map();
  const soma = (chave, campo) => { if (!porAula.has(chave)) porAula.set(chave, { nossas: 0, provas: 0 }); porAula.get(chave)[campo] += 1; };

  banco.itens.forEach((i) => {
    const a = i.questao.aula;
    const pergunta = simples(i.pergunta);
    const temas = simples(i.pecas.map((p) => p.tema).join(' · '));
    const caso = simples(i.questao.caso);
    const resposta = simples(`${i.modelo || ''} ${i.comentario} ${i.pecas.map((p) => p.cheio).join(' ')}`);
    if (!temTodos(`${pergunta} ${temas} ${caso} ${resposta}`, termos)) return;
    soma(a.chave, 'nossas');
    const peso = temTodos(pergunta, termos) ? 3 : temTodos(temas, termos) ? 2.5 : temTodos(caso, termos) ? 2 : 1;
    nossas.push({
      id: i.chave, peso, titulo: i.pergunta, trecho: peso === 2 ? 'No caso: ' + trechoCom(i.questao.caso, termos, 120) : '',
      onde: `${nomeCurto(a.disciplina)} · aula ${a.n}, ${a.titulo} · questão ${i.questao.numero}${i.letra}${peso === 1 ? ' · o assunto aparece na resposta' : ''}`,
      ir: `montar?caso=${a.chave}::${i.questao.id}`,
    });
  });

  provas.forEach((q) => {
    const enunciado = simples(q.enunciadoTexto + ' ' + (q.alternativas || []).join(' '));
    const gabarito = simples(q.gabaritoTexto);
    if (!temTodos(enunciado + ' ' + gabarito, termos)) return;
    if (q.aula) soma(q.aula, 'provas');
    const na = temTodos(enunciado, termos);
    antigas.push({
      id: q.id, peso: (na ? 3 : 1) + (q.ano - 2015) / 20, titulo: trechoCom(q.enunciadoTexto, na ? termos : ['\u0000'], 190),
      onde: `${nomeProva(q.ano, q.prova)}, questão ${q.numero} · ${nomeCurto(q.disciplina)}${na ? '' : ' · o assunto aparece no gabarito'}`,
      ir: `prova?q=${q.id}`,
    });
  });

  banco.aulas.forEach((a) => {
    const noTitulo = temTodos(simples(`${a.titulo} ${a.disciplina}`), termos);
    const c = porAula.get(a.chave) || { nossas: 0, provas: 0 };
    if (!noTitulo && c.nossas + c.provas < 2) return;
    const conta = [c.nossas && `${c.nossas} ${c.nossas === 1 ? 'pergunta nossa' : 'perguntas nossas'}`, c.provas && `${c.provas} de prova`].filter(Boolean).join(' e ');
    aulas.push({
      id: a.chave, peso: (noTitulo ? 1000 : 0) + c.nossas + c.provas, titulo: a.titulo, trecho: a.sintese,
      onde: `${nomeCurto(a.disciplina)} · aula ${a.n}${conta ? ' · ' + conta + ' sobre isso' : ''}`, ir: `montar?aula=${a.chave}`,
    });
  });

  const ordena = (l) => l.sort((x, y) => y.peso - x.peso);
  return [
    { id: 'aulas', nome: 'Onde estudar', todos: ordena(aulas).slice(0, 12) },
    { id: 'nossas', nome: 'Questões das aulas', todos: ordena(nossas) },
    { id: 'provas', nome: 'Já caiu em prova', todos: ordena(antigas) },
  ].filter((g) => g.todos.length);
}

function Destaque({ texto, termos }) {
  const base = simples(texto);
  const marcas = [];
  termos.forEach((x) => {
    let i = -1;
    while ((i = base.indexOf(x, i + 1)) >= 0) if (i === 0 || !/[a-z0-9]/.test(base[i - 1])) marcas.push([i, i + x.length]);
  });
  marcas.sort((a, b) => a[0] - b[0]);
  const chars = Array.from(texto);
  const saida = [];
  let pos = 0;
  marcas.forEach(([a, b], k) => {
    if (a < pos) return;
    saida.push(chars.slice(pos, a).join(''), <mark key={k}>{chars.slice(a, b).join('')}</mark>);
    pos = b;
  });
  saida.push(chars.slice(pos).join(''));
  return <>{saida}</>;
}
