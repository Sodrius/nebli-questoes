// Carrega o banco e oferece índices e filtros.

// Minúsculas e sem acento, com o mesmo tamanho do original (para destacar o trecho achado).
export const simples = (t) => Array.from(t || '', (c) => (c.normalize('NFD')[0] || c).toLowerCase()[0] || c).join('');

let cache = null;

export async function carregarBanco() {
  if (cache) return cache;
  const r = await fetch(`${import.meta.env.BASE_URL}banco.json`);
  if (!r.ok) throw new Error('Não consegui carregar o banco de questões.');
  const banco = await r.json();
  banco.aulas.forEach((a) => {
    a.questoes.forEach((q) => {
      q.aula = a;
      q.itens.forEach((i, idx) => {
        i.questao = q;
        i.indice = idx;
        i.chave = `${a.chave}::${q.id}::${i.letra || idx}`;
        i.total = i.pecas.reduce((s, p) => s + p.pontos, 0) || 100;
        valorarPecas(i);
      });
      q.bonus.forEach((b, idx) => {
        b.chave = `${a.chave}::${q.id}::b${idx}`;
        b.aula = a;
        b.questao = q;
      });
    });
  });
  banco.itens = banco.aulas.flatMap((a) => a.questoes.flatMap((q) => q.itens));
  banco.porChave = new Map();
  banco.casos = banco.aulas.flatMap((a) => a.questoes);
  banco.bonus = banco.aulas.flatMap((a) => a.questoes.flatMap((q) => q.bonus));
  banco.itens.forEach((i) => banco.porChave.set(i.chave, i));
  cache = banco;
  garantirRespostas();            // em segundo plano: a correção só é usada minutos depois
  return banco;
}

// As respostas comentadas vêm num arquivo à parte, para a primeira tela abrir leve.
let respostas = null;
export function garantirRespostas() {
  respostas ||= fetch(`${import.meta.env.BASE_URL}respostas.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('respostas'))))
    .then((d) => {
      Object.entries(d.respostas || {}).forEach(([chave, v]) => {
        const i = cache?.porChave.get(chave);
        if (i) { i.comentario = v.c || ''; i.modelo = v.m || ''; }
      });
      if (cache) cache.comRespostas = true;
      return true;
    })
    .catch(() => { respostas = null; return false; });
  return respostas;
}

let cacheProvas = null;

export async function carregarProvas() {
  if (cacheProvas) return cacheProvas;
  const r = await fetch(`${import.meta.env.BASE_URL}provas.json`);
  if (!r.ok) throw new Error('Não consegui carregar o acervo de provas.');
  const d = await r.json();
  cacheProvas = { questoes: d.questoes || [], casos: d.casos || {} };
  return cacheProvas;
}

// Como a questão se chama na tela: número da aula + número da questão + letra do item.
export function rotuloItem(item) {
  const a = item.questao.aula;
  return `${a.uc} · aula ${a.n} · questão ${item.questao.numero || 1}${item.letra || ''}`;
}

export function rotuloCaso(aula, questao) {
  return `${aula.uc} · aula ${aula.n} · questão ${questao.numero || 1}`;
}

export function ucsDoBanco(banco) {
  const m = new Map();
  banco.aulas.forEach((a) => {
    if (!m.has(a.uc)) m.set(a.uc, { uc: a.uc, nome: banco.nomesUC?.[a.uc.toLowerCase()] || '', aulas: [], itens: 0, casos: 0 });
    const e = m.get(a.uc);
    e.aulas.push(a);
    e.casos += a.questoes.length;
    e.itens += a.questoes.reduce((s, q) => s + q.itens.length, 0);
  });
  return [...m.values()].sort((x, y) => x.uc.localeCompare(y.uc));
}

export function disciplinasDe(aulas) {
  const m = new Map();
  aulas.forEach((a) => {
    if (!m.has(a.disciplina)) m.set(a.disciplina, { nome: a.disciplina, aulas: [], itens: 0 });
    const e = m.get(a.disciplina);
    e.aulas.push(a);
    e.itens += a.questoes.reduce((s, q) => s + q.itens.length, 0);
  });
  return [...m.values()].sort((x, y) => y.itens - x.itens);
}

export function temasDoItem(item) {
  return item.pecas.map((p) => p.tema).filter(Boolean);
}

// Monta a lista de itens de um bloco a partir dos filtros escolhidos.
export function montarBloco(banco, prog, filtros) {
  const { ucs, disciplinas, aulas, estado, quantidade, ordem } = filtros;
  let itens = banco.itens.filter((i) => {
    const a = i.questao.aula;
    if (ucs.length && !ucs.includes(a.uc)) return false;
    if (disciplinas.length && !disciplinas.includes(a.disciplina)) return false;
    if (aulas.length && !aulas.includes(a.chave)) return false;
    const r = prog.itens[i.chave];
    if (estado === 'novas' && r && r.tentativas?.length) return false;
    if (estado === 'fracas' && !(r && r.ultimaNota != null && r.ultimaNota < 70)) return false;
    if (estado === 'marcadas' && !(r && r.marcado)) return false;
    if (estado === 'revisar') {
      const hoje = new Date().toISOString().slice(0, 10);
      if (!(r && r.proxima && r.proxima <= hoje)) return false;
    }
    return true;
  });
  // agrupa por caso: os itens de um mesmo enunciado andam juntos, como na prova
  const porCaso = new Map();
  itens.forEach((i) => {
    const k = i.questao.aula.chave + '::' + i.questao.id;
    if (!porCaso.has(k)) porCaso.set(k, []);
    porCaso.get(k).push(i);
  });
  let grupos = [...porCaso.values()];
  grupos.forEach((g) => g.sort((x, y) => x.indice - y.indice));
  if (ordem === 'sorteio') grupos = embaralhar(grupos);
  else grupos.sort((g, h) => {
    const a = g[0].questao.aula, b = h[0].questao.aula;
    return a.uc.localeCompare(b.uc) || a.disciplina.localeCompare(b.disciplina) || a.n - b.n;
  });
  const saida = [];
  for (const g of grupos) {
    if (saida.length >= quantidade) break;
    saida.push(...g);
  }
  // não corta um caso ao meio: aceita até 3 itens além do pedido
  return saida.slice(0, Math.min(saida.length, quantidade + 3));
}

export function embaralhar(lista) {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

export function contarPorEstado(banco, prog, base) {
  const hoje = new Date().toISOString().slice(0, 10);
  const c = { todas: base.length, novas: 0, fracas: 0, marcadas: 0, revisar: 0 };
  base.forEach((i) => {
    const r = prog.itens[i.chave];
    if (!r || !r.tentativas?.length) c.novas++;
    if (r && r.ultimaNota != null && r.ultimaNota < 70) c.fracas++;
    if (r && r.marcado) c.marcadas++;
    if (r && r.proxima && r.proxima <= hoje) c.revisar++;
  });
  return c;
}

export const MATERIAS = ['Radiologia', 'Patologia', 'Imunologia', 'Microbiologia', 'Bioquímica e biologia molecular', 'Outros'];
export const nomeCurto = (m) => (m === 'Bioquímica e biologia molecular' ? 'Bioquímica' : m);
export const ordemMateria = (m) => { const i = MATERIAS.indexOf(m); return i < 0 ? 99 : i; };
export const corNota = (n) => (n >= 70 ? 'verde' : n >= 50 ? 'ambar' : 'vermelha');

// Média e quantidade respondida em cada matéria, na ordem do cardápio.
export function porMateria(banco, prog) {
  const m = new Map();
  banco.itens.forEach((i) => {
    const d = i.questao.aula.disciplina;
    if (!m.has(d)) m.set(d, { nome: d, total: 0, feitos: 0, soma: 0 });
    const e = m.get(d);
    e.total++;
    const r = prog.itens?.[i.chave];
    if (r?.ultimaNota != null) { e.feitos++; e.soma += r.ultimaNota; }
  });
  return [...m.values()].map((e) => ({ ...e, media: e.feitos ? Math.round(e.soma / e.feitos) : null }))
    .sort((a, b) => ordemMateria(a.nome) - ordemMateria(b.nome));
}

// Todos os focos (temas das peças) do banco, com em quantos itens aparecem.
let cacheFocos = null;
export function focosDoBanco(banco) {
  if (cacheFocos) return cacheFocos;
  const m = new Map();
  banco.itens.forEach((i) => {
    new Set(i.pecas.map((p) => p.tema).filter(Boolean)).forEach((tema) => {
      if (!m.has(tema)) m.set(tema, { tema, itens: 0, ucs: new Set() });
      const e = m.get(tema);
      e.itens++;
      e.ucs.add(i.questao.aula.uc);
    });
  });
  cacheFocos = [...m.values()]
    .map((e) => ({ ...e, ucs: [...e.ucs].sort() }))
    .sort((a, b) => b.itens - a.itens);
  return cacheFocos;
}

// Filtro geral do catálogo: devolve os itens que batem com tudo o que foi pedido.
export function filtrarItens(banco, prog, f = {}) {
  const texto = (f.texto || '').trim().toLowerCase();
  const hoje = new Date().toISOString().slice(0, 10);
  return banco.itens.filter((i) => {
    const a = i.questao.aula;
    if (f.ucs?.length && !f.ucs.includes(a.uc)) return false;
    if (f.disciplinas?.length && !f.disciplinas.includes(a.disciplina)) return false;
    if (f.aulas?.length && !f.aulas.includes(a.chave)) return false;
    if (f.focos?.length && !i.pecas.some((p) => f.focos.includes(p.tema))) return false;
    if (f.volta?.length && !i.pecas.some((p) => f.volta.includes(p.volta))) return false;
    if (f.estado && f.estado !== 'todas') {
      const r = prog.itens[i.chave];
      const visto = Boolean(r?.tentativas?.length);
      if (f.estado === 'novas' && visto) return false;
      if (f.estado === 'vistas' && !visto) return false;
      if (f.estado === 'fracas' && !(visto && r.ultimaNota < 70)) return false;
      if (f.estado === 'marcadas' && !r?.marcado) return false;
      if (f.estado === 'revisar' && !(r?.proxima && r.proxima <= hoje)) return false;
    }
    if (texto) {
      const alvo = [
        i.pergunta, i.comentario, i.questao.caso, i.questao.resumo,
        a.titulo, a.disciplina, a.uc,
        ...i.pecas.map((p) => `${p.tema} ${p.cheio}`),
      ].join(' ').toLowerCase();
      if (!alvo.includes(texto)) return false;
    }
    return true;
  });
}

// Mesmos filtros, para o acervo de provas anteriores.
export function filtrarProvas(provas, prog, f = {}) {
  const texto = (f.texto || '').trim().toLowerCase();
  const hoje = new Date().toISOString().slice(0, 10);
  return provas.filter((q) => {
    if (f.anos?.length && !f.anos.includes(String(q.ano))) return false;
    if (f.provas?.length && !f.provas.includes(q.prova)) return false;
    if (f.disciplinas?.length && !f.disciplinas.includes(q.disciplina)) return false;
    if (f.estado && f.estado !== 'todas') {
      const r = prog.provas?.[q.id];
      const visto = Boolean(r?.tentativas?.length);
      if (f.estado === 'novas' && visto) return false;
      if (f.estado === 'vistas' && !visto) return false;
      if (f.estado === 'fracas' && !(visto && r.ultimaNota < 70)) return false;
      if (f.estado === 'revisar' && !(r?.proxima && r.proxima <= hoje)) return false;
      if (f.estado === 'marcadas') return false;
    }
    if (texto && !((q.enunciadoTexto + ' ' + q.gabaritoTexto + ' ' + (q.tag || '')).toLowerCase().includes(texto))) return false;
    return true;
  });
}

// Cria o objeto de sessão a partir de uma lista pronta de itens.
export function sessaoDeItens(itens, { descricao, modo = 'tutor', tempo = true } = {}) {
  return {
    chaves: itens.map((i) => i.chave),
    atual: 0,
    modo,
    tempo,
    inicio: Date.now(),
    respostas: {},
    descricao: descricao || `${itens.length} itens`,
  };
}

// Cada pergunta vale 1,0, como nas provas: três critérios de 0,4, 0,3 e 0,3.
// O critério que mais pesa no gabarito fica com 0,4. Quem tem dois ou quatro critérios divide na mesma escala.
const ESCALA = { 1: [1], 2: [0.5, 0.5], 3: [0.4, 0.3, 0.3], 4: [0.3, 0.3, 0.2, 0.2], 5: [0.2, 0.2, 0.2, 0.2, 0.2] };
export function valorarPecas(item) {
  const n = item.pecas.length;
  const escala = ESCALA[n] || item.pecas.map(() => 1 / n);
  const ordem = item.pecas.map((p, i) => [p.pontos, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  ordem.forEach(([, i], posicao) => {
    item.pecas[i].valor = escala[posicao];
    item.pecas[i].pontos = Math.round(escala[posicao] * 100);
  });
  item.valor = item.pecas.reduce((s, p) => s + p.valor, 0);
  item.total = item.pecas.reduce((s, p) => s + p.pontos, 0) || 100;
}

// Nota da pergunta em pontos (0 a 1,0), pelos critérios que você marcou.
export function pontosDoItem(item, marcas) {
  return item.pecas.reduce((s, p, i) => s + p.valor * (marcas?.[i] ?? 0), 0);
}

/* ---------------- questões de prova ---------------- */

export const nomeProva = (ano, prova) => `${prova.replace('sub', ' substitutiva')} de ${ano}`;
export const numeroBR = (n) => (Math.round(n * 100) / 100).toString().replace('.', ',');

// Quanto a questão vale na prova. Zero quando o PDF não informa.
export function valorDaQuestao(q) {
  return q.correcao?.max || Number(String(q.pontos || '0').replace(',', '.')) || 0;
}

// Nota de 0 a 100 (sem arredondar), ou null se ainda não dá para dizer.
export function notaDaQuestao(q, e) {
  if (!e?.aberta) return null;
  if (q.alternativas && q.certas?.length) return q.certas.includes(e.escolha) ? 100 : 0;
  const c = q.correcao;
  const marcas = e.marcas || {};
  if (c.tipo === 'faixa') return marcas.faixa == null ? null : Math.min(100, (c.linhas[marcas.faixa].v / c.max) * 100);
  if (c.tipo === 'soma') {
    if (!Object.keys(marcas).length) return null;
    return Math.min(100, (c.linhas.reduce((s, l, i) => s + l.v * (marcas[i] || 0), 0) / c.max) * 100);
  }
  return marcas.geral ?? null;
}

// Junta notas em um total. `notaDe(q)` devolve 0-100 ou null.
// Usa o valor de cada questão quando a prova inteira informa; senão, todas pesam igual.
export function somarProva(questoes, notaDe) {
  const comValor = questoes.every((q) => valorDaQuestao(q) > 0);
  const peso = (q) => (comValor ? valorDaQuestao(q) : 1);
  let ganho = 0, total = 0, pesoFeito = 0, feitas = 0;
  questoes.forEach((q) => {
    const n = notaDe(q);
    total += peso(q);
    if (n != null) { feitas++; pesoFeito += peso(q); ganho += (n / 100) * peso(q); }
  });
  return { comValor, ganho, total, feitas, questoes: questoes.length, media: pesoFeito ? Math.round((ganho / pesoFeito) * 100) : null };
}

// Média das questões de prova já feitas, por matéria. Grand Round entra em "Outros".
export function provasPorMateria(provas, prog) {
  return [...agrupar(provas, (q) => (MATERIAS.includes(q.disciplina) ? q.disciplina : 'Outros'))]
    .map(([nome, lista]) => ({ nome, ...somarProva(lista, (q) => prog.provas?.[q.id]?.ultimaNota ?? null) }));
}

export function agrupar(lista, chaveDe) {
  const m = new Map();
  lista.forEach((x) => { const k = chaveDe(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
  return m;
}
