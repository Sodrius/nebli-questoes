// Monta o texto que a pessoa leva para a IA que ela já usa. A IA não conhece o site, a disciplina
// nem o aluno, então o arquivo vai do geral ao particular:
//   1. o pedido   2. o contexto (disciplina, aulas, como a nota é dada)   3. o panorama
//   4. cada erro com pergunta, resposta da pessoa, critérios e resposta esperada
//   5. acertos, revisões atrasadas, anotações e grifos
// Quando passa do limite, saem primeiro os erros mais leves, e o texto avisa.
import { MATERIAS, nomeProva, numeroBR, porMateria, provasPorMateria } from '../dados.js';
import { hoje } from './progresso.js';

const LIMITE = 240000;            // caracteres: cabe nas IAs comuns como arquivo anexado
const limpa = (t) => (t || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const corta = (t, n) => { const x = limpa(t); return x.length > n ? x.slice(0, n) + '…' : x; };
const dia = (d) => (d || '').slice(0, 10).split('-').reverse().join('/');
const ultima = (r) => r?.tentativas?.[r.tentativas.length - 1];
const media = (l) => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : null);
const pct = (n) => (n == null ? 'não fez' : `${n}%`);

function pedidoPronto(extra) {
  return `# Pedido

Sou estudante do 1º ano de Medicina da USP e estou na UC03, Princípios do Desenvolvimento das Doenças. Este arquivo tem tudo o que o meu site de questões sabe do meu estudo: notas, respostas que escrevi, critérios que perdi, anotações e revisões. Leia inteiro antes de responder.
${extra.trim() ? `\n**O que eu quero além do padrão:** ${extra.trim()}\n` : ''}
Entregue, nesta ordem:

1. **Diagnóstico.** De 3 a 7 causas que explicam a maior parte dos pontos perdidos. Junte erros que têm a mesma causa, mesmo em aulas diferentes. Para cada causa, cite um trecho da minha resposta que a mostra e diga se é erro de conteúdo, resposta incompleta ou pergunta mal lida.
2. **Conceitos para revisar.** Para cada causa, explique o conceito certo do começo ao fim, na ordem em que as coisas acontecem, no nível do 1º ano. Use a resposta esperada que está no arquivo como referência. Termine com uma pergunta nova, sem a resposta, para eu tentar.
3. **Cards do Anki para tirar da suspensão.** Uso o deck NEBLI da UC03, com cards suspensos. Escreva a busca pronta para colar no navegador do Anki, juntando a tag da aula com uma ou duas palavras do conceito, em português e em inglês, porque há cards nas duas línguas. Modelo: \`tag:NOME-DA-TAG* (trombo OR thrombus) is:suspended\`. Poucos cards certeiros valem mais que a aula inteira. Você não vê o deck: não diga que um card existe.
4. **Leituras.** De 2 a 4, para as causas mais pesadas. Comece pelas leituras sugeridas das aulas, listadas abaixo. Outra só se você confirmar que existe, com link. Sem acesso à internet, diga isso e indique o capítulo de um livro-texto conhecido.
5. **Plano.** Dia a dia por uma semana, em blocos de 30 a 40 minutos, começando pelo que mais derruba a nota. Inclua as revisões atrasadas.

Regras: seja direto e não elogie. Não invente dado que não esteja aqui. Se o meu histórico for pequeno demais para uma conclusão, diga. Se discordar de um critério ou resposta esperada, avise e explique. Depois da entrega, faça comigo as perguntas do item 2, uma por vez, e corrija pelos mesmos tipos de critério.
`;
}

function criteriosDaProva(q, marcas) {
  const c = q.correcao;
  if (!c || q.alternativas) return '';
  if (c.tipo === 'soma') return c.linhas.map((l, k) => `  - [${['não', 'metade', 'sim'][(marcas?.[k] || 0) * 2]}] ${limpa(l.x)} (vale ${numeroBR(l.v)})`).join('\n');
  if (c.tipo === 'faixa') return `  - Nota cheia: ${limpa(c.linhas[0].x)}${marcas?.faixa != null ? `\n  - Onde a minha resposta ficou: ${limpa(c.linhas[marcas.faixa].x)}` : ''}`;
  return c.obs.map((x) => `  - ${corta(x, 500)}`).join('\n');
}

export function arquivoIA(banco, provas, prog, { materia = '', pedido = '' } = {}) {
  const daMateria = (d) => !materia || d === materia || (materia === 'Outros' && !MATERIAS.includes(d));
  const aulaDe = new Map(banco.aulas.map((a) => [a.chave, a]));
  const itens = banco.itens.map((i) => ({ i, a: i.questao.aula, r: prog.itens[i.chave] })).filter((x) => x.r?.tentativas?.length && daMateria(x.a.disciplina));
  const antigas = (provas || []).map((q) => ({ q, a: aulaDe.get(q.aula), r: prog.provas?.[q.id] })).filter((x) => x.r?.tentativas?.length && daMateria(x.q.disciplina));
  const s = [pedidoPronto(pedido)];

  s.push(`# Contexto

- Gerado em ${dia(hoje())}${materia ? `, só com ${materia}` : ', com todas as matérias'}.
- As provas da UC03 são quase todas discursivas: um caso clínico e perguntas curtas que pedem mecanismo, interpretação de exame ou justificativa.
- A nota vem de critérios. Cada um vale sim, metade ou não, e quem marca sou eu, comparando a minha resposta com o gabarito. Posso ter sido generoso ou duro: confira pelo texto da resposta.
- O item com 70% ou mais volta em 1, 3, 7, 16, 35 e 70 dias. Abaixo disso, volta no dia seguinte.`);

  s.push('\n# Panorama\n\n| Matéria | Questões das aulas | Questões de prova |\n|---|---|---|');
  const pm = new Map(provasPorMateria(provas || [], prog).map((x) => [x.nome, x]));
  porMateria(banco, prog).filter((m) => daMateria(m.nome)).forEach((m) => {
    const p = pm.get(m.nome);
    s.push(`| ${m.nome} | ${m.media == null ? 'não fez' : `${m.media}% em ${m.feitos}`} | ${p?.media == null ? 'não fez' : `${p.media}% em ${p.feitas}`} |`);
  });

  const porAula = new Map();
  const conta = (a, campo, n) => { if (!a) return; if (!porAula.has(a.chave)) porAula.set(a.chave, { a, nossas: [], provas: [] }); porAula.get(a.chave)[campo].push(n); };
  itens.forEach((x) => conta(x.a, 'nossas', x.r.ultimaNota));
  antigas.forEach((x) => conta(x.a, 'provas', x.r.ultimaNota));
  const feitas = [...porAula.values()].sort((x, y) => media([...x.nossas, ...x.provas]) - media([...y.nossas, ...y.provas]));
  if (feitas.length) {
    s.push('\n# Aulas em que já respondi, da pior para a melhor\n');
    feitas.forEach(({ a, nossas, provas: ps }) => {
      const art = a.artigos?.[0];
      s.push(`- **Aula ${a.n}, ${a.titulo}** (${a.disciplina}). Questões da aula: ${pct(media(nossas))}. Provas: ${pct(media(ps))}.${a.sintese ? ` Ideia central: ${limpa(a.sintese)}` : ''}${a.tag ? ` Tag do Anki: \`${a.tag}\`.` : ''}${art ? ` Leitura sugerida: ${art.titulo}, ${art.url}` : ''}`);
    });
  }
  const vistas = new Set(porAula.keys());
  const semNada = banco.aulas.filter((a) => daMateria(a.disciplina) && !vistas.has(a.chave));
  if (semNada.length) s.push(`\nAinda não respondi nada destas aulas: ${semNada.map((a) => `${a.n} ${a.titulo}`).join('; ')}.`);

  const erros = [
    ...itens.filter((x) => x.r.ultimaNota < 100).map(({ i, a, r }) => {
      const t = ultima(r);
      const antes = r.tentativas.slice(0, -1).map((x) => `${x.nota}%`).join(', ');
      return { nota: r.ultimaNota, texto: `## ${r.ultimaNota}% · aula ${a.n}, ${a.titulo} · questão ${i.questao.numero}${i.letra}
- Respondida em ${dia(r.ultimaEm)}${antes ? `. Notas anteriores: ${antes}` : ''}${t.segundos ? `. Tempo: ${Math.max(1, Math.round(t.segundos / 60))} min` : ''}
- Caso: ${corta(i.questao.caso, 1200)}
- Pergunta: ${limpa(i.pergunta)}
- Minha resposta: ${limpa(t.resposta || r.resposta) || 'em branco'}
- Critérios:
${i.pecas.map((p, k) => `  - [${['não', 'metade', 'sim'][(t.marcas?.[k] ?? 0) * 2]}] ${limpa(p.cheio)}${p.tema ? ` (tema: ${p.tema})` : ''}`).join('\n')}
- Resposta esperada: ${limpa(i.modelo) || corta(i.comentario, 1600)}${prog.anotacoes?.[i.chave] ? `\n- Minha anotação: ${limpa(prog.anotacoes[i.chave])}` : ''}` };
    }),
    ...antigas.filter((x) => x.r.ultimaNota < 100).map(({ q, a, r }) => {
      const t = ultima(r);
      const alts = q.alternativas ? `\n- Alternativas: ${q.alternativas.map((x, k) => `${'abcdefgh'[k]}) ${limpa(x)}`).join(' ')}\n- Certa: ${q.certas?.join(' ou ')}` : '';
      const crit = criteriosDaProva(q, t.marcas);
      return { nota: r.ultimaNota, texto: `## ${r.ultimaNota}% · ${nomeProva(q.ano, q.prova)}, questão ${q.numero}${a ? ` · aula ${a.n}, ${a.titulo}` : ''}
- Respondida em ${dia(r.ultimaEm)}
- Pergunta: ${corta(q.enunciadoTexto, 1500)}${alts}
- Minha resposta: ${limpa(t.resposta) || 'em branco'}${crit ? `\n- Critérios do professor:\n${crit}` : ''}
- Gabarito do professor: ${corta(q.gabaritoTexto, 1800) || 'não divulgado'}` };
    }),
  ].sort((x, y) => x.nota - y.nota);

  const fim = [];
  const bons = [...itens.filter((x) => x.r.ultimaNota === 100).map((x) => `aula ${x.a.n}: ${corta(x.i.pergunta, 110)}`), ...antigas.filter((x) => x.r.ultimaNota === 100).map((x) => `${x.q.id}: ${corta(x.q.enunciadoTexto, 110)}`)];
  if (bons.length) fim.push(`\n# O que acertei inteiro (${bons.length})\n\n${bons.slice(0, 80).map((x) => '- ' + x).join('\n')}`);
  const venc = [...itens.map((x) => ({ r: x.r, t: `aula ${x.a.n}, ${x.a.titulo}` })), ...antigas.map((x) => ({ r: x.r, t: `${nomeProva(x.q.ano, x.q.prova)}, questão ${x.q.numero}` }))].filter((x) => x.r.proxima && x.r.proxima <= hoje());
  if (venc.length) {
    const m = new Map(); venc.forEach((x) => m.set(x.t, (m.get(x.t) || 0) + 1));
    fim.push(`\n# Revisões atrasadas ou de hoje (${venc.length})\n\n${[...m].slice(0, 60).map(([t, n]) => `- ${t}${n > 1 ? ` (${n})` : ''}`).join('\n')}`);
  }
  const comErro = new Set(itens.filter((x) => x.r.ultimaNota < 100).map((x) => x.i.chave));
  const itemDe = new Map(banco.itens.map((i) => [i.chave, i]));
  const notas = Object.entries(prog.anotacoes || {}).filter(([k, v]) => v && !comErro.has(k) && itemDe.has(k) && daMateria(itemDe.get(k).questao.aula.disciplina));
  if (notas.length) fim.push(`\n# Outras anotações minhas\n\n${notas.map(([k, v]) => `- Aula ${itemDe.get(k).questao.aula.n}, "${corta(itemDe.get(k).pergunta, 90)}": ${limpa(v)}`).join('\n')}`);
  const grifos = materia ? [] : Object.values(prog.grifos || {}).flat().map((g) => limpa(typeof g === 'string' ? g : g?.texto)).filter(Boolean);
  if (grifos.length) fim.push(`\n# Trechos que grifei\n\n${grifos.slice(0, 80).map((g) => `- ${corta(g, 200)}`).join('\n')}`);
  if (!materia && prog.blocos?.length) fim.push(`\n# Últimas sessões\n\n${prog.blocos.slice(-15).map((b) => `- ${dia(b.data)}: ${b.descricao}, ${b.itens} questões, ${b.nota}%`).join('\n')}`);

  let resta = LIMITE - [...s, ...fim].join('\n').length;
  const cabem = [];
  for (const e of erros) { if (e.texto.length > resta) break; resta -= e.texto.length + 2; cabem.push(e.texto); }
  if (cabem.length) s.push(`\n# Onde perdi pontos (${cabem.length}${cabem.length < erros.length ? ` de ${erros.length}; ficaram de fora os erros mais leves` : ''})\n\n${cabem.join('\n\n')}`);
  return [...s, ...fim].join('\n') + '\n';
}
