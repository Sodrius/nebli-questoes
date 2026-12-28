// Memória do que já foi feito. Versão 2: guarda cada tentativa, a resposta escrita,
// as peças marcadas, anotações e a escada de revisão por item, bônus e questão de prova.

const DEGRAUS = [1, 3, 7, 16, 35, 70];

export function vazio() {
  return {
    versao: 2,
    itens: {},      // chave do item -> { tentativas[], ultimaNota, proxima, degrau, marcado, resposta }
    bonus: {},      // chave do bônus -> { acertos, erros, degrau, proxima }
    provas: {},     // id da questão de prova -> { tentativas[], ultimaNota, proxima, degrau, marcado, resposta }
    temas: {},      // tema -> { cheio, meio, zero, volta, aulas[] }
    blocos: [],     // histórico de blocos
    anotacoes: {},  // chave do item -> texto livre do aluno
    grifos: {},     // chave -> trechos que o aluno grifou
    avaliacoes: {}, // chave -> { estrelas, comentario, em }
    atualizadoEm: null,
  };
}

export function normalizar(p) {
  const base = vazio();
  if (!p) return base;
  return { ...base, ...p, versao: 2 };
}

export function hoje() {
  return new Date().toISOString().slice(0, 10);
}

export function emDias(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function proximoDegrau(degrau, bom) {
  if (!bom) return 0;
  return Math.min((degrau || 0) + 1, DEGRAUS.length - 1);
}

export function agendar(registro, bom) {
  registro.degrau = proximoDegrau(registro.degrau, bom);
  registro.proxima = emDias(bom ? DEGRAUS[registro.degrau] : 1);
  return registro;
}

/* ---------------- itens do banco autoral ---------------- */

export function notaDoItem(item, marcas) {
  if (!marcas) return 0;
  const total = item.pecas.reduce((s, p) => s + p.pontos, 0) || 100;
  const ganho = item.pecas.reduce((s, p, i) => s + p.pontos * (marcas[i] ?? 0), 0);
  return Math.round((ganho / total) * 100);
}

export function registrarItem(prog, item, { nota, marcas, segundos, marcado, resposta, modo }) {
  const p = { ...prog, itens: { ...prog.itens }, temas: { ...prog.temas } };
  const r = { tentativas: [], degrau: 0, marcado: false, ...(p.itens[item.chave] || {}) };
  const bom = nota >= 70;
  agendar(r, bom);
  r.ultimaNota = nota;
  r.ultimaEm = hoje();
  r.vezes = (r.vezes || 0) + 1;
  if (marcado !== undefined) r.marcado = marcado;
  if (resposta !== undefined) r.resposta = resposta;
  r.tentativas = [...(r.tentativas || []), {
    data: hoje(), em: new Date().toISOString(), nota,
    segundos: segundos || 0, marcas: { ...(marcas || {}) }, resposta: resposta || '', modo: modo || 'tutor',
  }].slice(-30);
  p.itens[item.chave] = r;

  item.pecas.forEach((peca, idx) => {
    if (!peca.tema) return;
    const t = { cheio: 0, meio: 0, zero: 0, aulas: [], ...(p.temas[peca.tema] || {}) };
    const m = marcas?.[idx];
    if (m === 1) t.cheio++;
    else if (m === 0.5) t.meio++;
    else t.zero++;
    t.volta = peca.volta;
    const nomeAula = `${item.questao.aula.uc} · ${item.questao.aula.titulo}`;
    if (!t.aulas.includes(nomeAula)) t.aulas = [...t.aulas, nomeAula].slice(-4);
    t.ultimaEm = hoje();
    p.temas[peca.tema] = t;
  });

  p.atualizadoEm = new Date().toISOString();
  return p;
}

export function marcarItem(prog, chave, marcado) {
  const p = { ...prog, itens: { ...prog.itens } };
  p.itens[chave] = { tentativas: [], degrau: 0, ...(p.itens[chave] || {}), marcado };
  p.atualizadoEm = new Date().toISOString();
  return p;
}

export function grifar(prog, chave, trecho) {
  const p = { ...prog, grifos: { ...prog.grifos } };
  const atuais = p.grifos[chave] || [];
  if (!atuais.includes(trecho)) p.grifos[chave] = [...atuais, trecho];
  p.atualizadoEm = new Date().toISOString();
  return p;
}

export function desgrifar(prog, chave, trecho) {
  const p = { ...prog, grifos: { ...prog.grifos } };
  p.grifos[chave] = (p.grifos[chave] || []).filter((x) => !x.includes(trecho) && !trecho.includes(x));
  if (!p.grifos[chave].length) delete p.grifos[chave];
  p.atualizadoEm = new Date().toISOString();
  return p;
}

export function anotar(prog, chave, texto) {
  const p = { ...prog, anotacoes: { ...prog.anotacoes } };
  if (texto?.trim()) p.anotacoes[chave] = texto;
  else delete p.anotacoes[chave];
  p.atualizadoEm = new Date().toISOString();
  return p;
}

// "Quero refazer como se fosse a primeira vez": apaga as tentativas desta pergunta.
// A anotação, o grifo e a avaliação continuam.
export function esquecer(prog, chave, onde = 'itens') {
  const p = { ...prog, [onde]: { ...prog[onde] } };
  delete p[onde][chave];
  p.atualizadoEm = new Date().toISOString();
  return p;
}

/* ---------------- o que o aluno acha da questão ---------------- */

// Estrelas de 1 a 5 e um comentário livre. Serve para melhorarmos as questões ano a ano.
export function avaliar(prog, chave, { estrelas, comentario }) {
  const p = { ...prog, avaliacoes: { ...(prog.avaliacoes || {}) } };
  const a = { ...(p.avaliacoes[chave] || {}) };
  if (estrelas !== undefined) a.estrelas = estrelas;
  if (comentario !== undefined) a.comentario = comentario;
  a.em = new Date().toISOString();
  if (!a.estrelas && !a.comentario?.trim()) delete p.avaliacoes[chave];
  else p.avaliacoes[chave] = a;
  p.atualizadoEm = new Date().toISOString();
  return p;
}

/* ---------------- bônus ---------------- */

export function registrarBonus(prog, bonus, acertou) {
  const p = { ...prog, bonus: { ...prog.bonus } };
  const r = { acertos: 0, erros: 0, degrau: 0, ...(p.bonus[bonus.chave] || {}) };
  if (acertou) r.acertos++; else r.erros++;
  agendar(r, acertou);
  r.ultimaEm = hoje();
  p.bonus[bonus.chave] = r;
  p.atualizadoEm = new Date().toISOString();
  return p;
}

/* ---------------- questões de prova ---------------- */

// `vez` identifica a passada atual: mudar a correção na mesma passada troca a tentativa, não cria outra.
export function registrarProva(prog, questao, { nota, resposta, segundos, marcas, vez }) {
  const p = { ...prog, provas: { ...prog.provas } };
  const r = { tentativas: [], degrau: 0, ...(p.provas[questao.id] || {}) };
  const tentativas = [...(r.tentativas || [])];
  const ultima = tentativas[tentativas.length - 1];
  let antes = r.degrau || 0;
  if (vez && ultima?.vez === vez) { antes = ultima.degrauAntes || 0; tentativas.pop(); }
  r.degrau = antes;
  agendar(r, nota >= 70);
  r.ultimaNota = Math.round(nota);
  r.ultimaEm = hoje();
  r.resposta = resposta || '';
  r.tentativas = [...tentativas, { data: hoje(), nota: Math.round(nota), segundos: segundos || 0, resposta: resposta || '', marcas: marcas || null, vez, degrauAntes: antes }].slice(-20);
  p.provas[questao.id] = r;
  p.atualizadoEm = new Date().toISOString();
  return p;
}

/* ---------------- blocos ---------------- */

export function registrarBloco(prog, resumo) {
  const p = { ...prog, blocos: [...(prog.blocos || []), { ...resumo, em: new Date().toISOString() }].slice(-300) };
  p.atualizadoEm = new Date().toISOString();
  return p;
}

/* ---------------- leitura ---------------- */

export function estatisticas(prog, banco) {
  const feitos = Object.entries(prog.itens).filter(([, r]) => r.tentativas?.length);
  const notas = feitos.map(([, r]) => notaBase(r)).filter((n) => n != null);
  const media = notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length) : null;
  const h = hoje();
  const paraHoje =
    Object.values(prog.itens).filter((r) => r.proxima && r.proxima <= h).length +
    Object.values(prog.bonus).filter((r) => r.proxima && r.proxima <= h).length +
    Object.values(prog.provas || {}).filter((r) => r.proxima && r.proxima <= h).length;
  const dias = new Set((prog.blocos || []).map((b) => b.data));
  let sequencia = 0;
  for (let k = 0; k < 400; k++) {
    const d = new Date();
    d.setDate(d.getDate() - k);
    const iso = d.toISOString().slice(0, 10);
    if (dias.has(iso)) sequencia++;
    else if (k > 0) break;
  }
  return {
    feitos: feitos.length,
    total: banco ? banco.itens.length : 0,
    media,
    paraHoje,
    sequencia,
    marcados: Object.values(prog.itens).filter((r) => r.marcado).length,
    fracos: feitos.filter(([, r]) => notaBase(r) < 70).length,
    tentativas: feitos.reduce((s, [, r]) => s + (r.tentativas?.length || 0), 0),
    minutos: Math.round((prog.blocos || []).reduce((s, b) => s + (b.segundos || 0), 0) / 60),
    provasFeitas: Object.keys(prog.provas || {}).length,
    blocos: (prog.blocos || []).length,
  };
}

const mediaDe = (l) => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null);

// A nota que conta nas estatísticas é a da PRIMEIRA tentativa: refazer serve para aprender,
// não para melhorar o número. As outras aparecem no histórico e na tela de revisão.
export function notaBase(r) {
  if (!r) return null;
  const primeira = r.tentativas?.find((t) => t.nota != null);
  return primeira ? primeira.nota : (r.tentativas?.length ? r.ultimaNota : null);
}
export const vezes = (r) => r?.tentativas?.length || 0;

// Nota e tempo de um conjunto de perguntas. `nota` usa a última resposta de cada uma;
// `tempo` é o que se levou para responder, antes de ver a correção (respostas antigas sem tempo ficam de fora).
export function medir(prog, itens, dias = null) {
  const feitos = itens.map((i) => prog.itens[i.chave]).filter((r) => (dias == null ? r?.tentativas?.length : desde(r, dias)));
  const tempos = feitos.map((r) => r.tentativas.find((t) => t.segundos > 0)?.segundos).filter(Boolean);
  const refeitos = feitos.filter((r) => r.tentativas.length > 1);
  return {
    feitas: feitos.length, total: itens.length,
    nota: mediaDe(feitos.map(notaBase).filter((n) => n != null)),
    ultima: mediaDe(feitos.map((r) => r.ultimaNota).filter((n) => n != null)),
    tempo: mediaDe(tempos), comTempo: tempos.length,
    refeitas: refeitos.length,
    antes: mediaDe(refeitos.map((r) => r.tentativas[0].nota)), depois: mediaDe(refeitos.map((r) => r.ultimaNota)),
  };
}

// 45 s · 3 min 20 s · 1 h 05 min
export function duracao(s) {
  if (s == null) return '—';
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
  return `${Math.floor(s / 3600)} h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')} min`;
}

export function temasFracos(prog, limite = 12) {
  return Object.entries(prog.temas || {})
    .map(([tema, t]) => {
      const total = t.cheio + t.meio + t.zero;
      return { tema, ...t, total, taxa: (t.cheio + t.meio * 0.5) / Math.max(1, total) };
    })
    .filter((t) => t.total > 0)
    .sort((a, b) => a.taxa - b.taxa || b.total - a.total)
    .slice(0, limite);
}

// Atividade dos últimos N dias, para o gráfico de barras.
export function atividade(prog, dias = 30) {
  const porDia = new Map();
  (prog.blocos || []).forEach((b) => {
    const e = porDia.get(b.data) || { itens: 0, soma: 0, n: 0, segundos: 0 };
    e.itens += b.itens || 0;
    e.soma += (b.nota || 0) * (b.itens || 1);
    e.n += b.itens || 1;
    e.segundos += b.segundos || 0;
    porDia.set(b.data, e);
  });
  const saida = [];
  for (let k = dias - 1; k >= 0; k--) {
    const d = new Date();
    d.setDate(d.getDate() - k);
    const iso = d.toISOString().slice(0, 10);
    const e = porDia.get(iso);
    saida.push({ data: iso, itens: e?.itens || 0, nota: e ? Math.round(e.soma / Math.max(1, e.n)) : null, segundos: e?.segundos || 0 });
  }
  return saida;
}

export function exportar(prog, perfil) {
  return JSON.stringify({ perfil: perfil?.nome, exportadoEm: new Date().toISOString(), progresso: prog }, null, 2);
}

export function importar(texto) {
  const bruto = JSON.parse(texto);
  const p = bruto.progresso || bruto;
  if (!p || typeof p !== 'object' || !p.itens) throw new Error('arquivo não parece um progresso do NEBLI');
  return normalizar(p);
}

// Junta dois progressos ficando com a tentativa mais recente de cada item.
export function juntar(a, b) {
  const r = normalizar(a);
  const o = normalizar(b);
  ['itens', 'bonus', 'provas'].forEach((campo) => {
    Object.entries(o[campo]).forEach(([k, v]) => {
      const meu = r[campo][k];
      if (!meu || (v.ultimaEm || '') > (meu.ultimaEm || '')) r[campo][k] = v;
    });
  });
  Object.entries(o.temas).forEach(([k, v]) => {
    const meu = r.temas[k];
    if (!meu) r.temas[k] = v;
    else r.temas[k] = {
      ...meu,
      cheio: Math.max(meu.cheio, v.cheio), meio: Math.max(meu.meio, v.meio), zero: Math.max(meu.zero, v.zero),
    };
  });
  const vistos = new Set(r.blocos.map((x) => x.em || x.data + x.descricao));
  o.blocos.forEach((x) => { if (!vistos.has(x.em || x.data + x.descricao)) r.blocos.push(x); });
  r.blocos.sort((x, y) => (x.em || x.data).localeCompare(y.em || y.data));
  r.anotacoes = { ...o.anotacoes, ...r.anotacoes };
  r.avaliacoes = { ...(o.avaliacoes || {}), ...(r.avaliacoes || {}) };
  r.grifos = { ...o.grifos, ...r.grifos };
  return r;
}

/* ---------------- revisão espaçada: o que voltar e quando ---------------- */

export function diasDesde(iso) {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return null;
  return Math.floor((new Date(hoje() + 'T00:00:00') - d) / 86400000);
}

export function venceuHoje(registro) {
  return Boolean(registro?.proxima && registro.proxima <= hoje());
}

// Itens já respondidos cuja última vez foi há pelo menos `minDias`
// (e, se maxDias for dado, há no máximo isso).
export function porIdade(prog, itens, minDias, maxDias = Infinity) {
  return itens.filter((i) => {
    const r = prog.itens[i.chave];
    if (!r?.tentativas?.length) return false;
    const d = diasDesde(r.ultimaEm);
    return d != null && d >= minDias && d <= maxDias;
  });
}

export const FAIXAS = [
  { id: 'agenda', nome: 'Para hoje', descricao: 'o que a escada de revisão marcou para hoje ou já passou', min: null },
  { id: 'd1', nome: '1 dia', descricao: 'o de ontem para trás, enquanto ainda está fresco', min: 1 },
  { id: 'd7', nome: '1 semana', descricao: 'o que você viu na semana passada ou antes', min: 7 },
  { id: 'd30', nome: '1 mês', descricao: 'o que já está sumindo da memória', min: 30 },
  { id: 'd90', nome: '3 meses', descricao: 'o mais antigo de todos', min: 90 },
];

// Lista os itens de uma faixa. `base` já vem filtrada por UC, matéria ou foco.
export function itensDaFaixa(prog, base, faixa) {
  if (faixa === 'agenda') {
    return base.filter((i) => venceuHoje(prog.itens[i.chave]));
  }
  const f = FAIXAS.find((x) => x.id === faixa);
  if (!f || f.min == null) return [];
  return porIdade(prog, base, f.min);
}

// Respondido nos últimos `dias`.
export function desde(r, dias) {
  if (!r?.tentativas?.length) return false;
  const d = diasDesde(r.ultimaEm);
  return d != null && d <= dias;
}

export function contarFaixas(prog, base) {
  const c = {};
  FAIXAS.forEach((f) => { c[f.id] = itensDaFaixa(prog, base, f.id).length; });
  return c;
}

// Mesma ideia para as questões de prova anteriores.
export function provasDaFaixa(prog, provas, faixa) {
  if (faixa === 'agenda') return provas.filter((q) => venceuHoje(prog.provas?.[q.id]));
  const f = FAIXAS.find((x) => x.id === faixa);
  if (!f || f.min == null) return [];
  return provas.filter((q) => {
    const r = prog.provas?.[q.id];
    if (!r?.tentativas?.length) return false;
    const d = diasDesde(r.ultimaEm);
    return d != null && d >= f.min;
  });
}

// Linha do tempo das tentativas, uma por vez respondida, da mais recente para a mais antiga.
// Entram as perguntas das aulas e as de prova, com a tentativa numerada (1ª, 2ª…).
export function tentativas(prog, banco, provas = []) {
  const saida = [];
  banco.itens.forEach((i) => {
    const r = prog.itens[i.chave];
    (r?.tentativas || []).forEach((t, k) => saida.push({
      tipo: 'item', chave: i.chave, item: i, vez: k + 1, de: r.tentativas.length,
      nota: t.nota, segundos: t.segundos, data: t.data, em: t.em || t.data,
      titulo: i.pergunta, onde: `${i.questao.aula.titulo} · questão ${i.questao.numero}${i.letra || ''}`,
      materia: i.questao.aula.disciplina, ir: `montar?caso=${i.questao.aula.chave}::${i.questao.id}`,
    }));
  });
  provas.forEach((q) => {
    const r = prog.provas?.[q.id];
    (r?.tentativas || []).forEach((t, k) => saida.push({
      tipo: 'prova', chave: q.id, questao: q, vez: k + 1, de: r.tentativas.length,
      nota: Math.round(t.nota), segundos: t.segundos, data: t.data, em: t.em || t.data,
      titulo: q.enunciadoTexto, onde: `${q.prova} de ${q.ano}, questão ${q.numero}`,
      materia: q.disciplina, ir: `prova?q=${q.id}`,
    }));
  });
  return saida.sort((a, b) => String(b.em).localeCompare(String(a.em)));
}

// Ordena o que vai voltar: primeiro o mais atrasado e o que você foi pior.
export function ordemDeRevisao(prog, itens) {
  return [...itens].sort((a, b) => {
    const ra = prog.itens[a.chave] || {}, rb = prog.itens[b.chave] || {};
    const atraso = (diasDesde(rb.ultimaEm) || 0) - (diasDesde(ra.ultimaEm) || 0);
    if (atraso) return atraso;
    return (ra.ultimaNota ?? 100) - (rb.ultimaNota ?? 100);
  });
}
