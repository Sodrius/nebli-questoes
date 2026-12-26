// Monta um arquivo de texto que a pessoa manda para a IA que ela já usa.
// O pedido vai pronto no começo; o resto são os dados dela, do pior para o melhor.
import { nomeProva, porMateria, provasPorMateria } from '../dados.js';
import { hoje } from './progresso.js';

const LIMITE = 40;
const corta = (t, n) => { const x = (t || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };

const PEDIDO = `# Pedido

Você vai me ajudar a estudar para a UC03 (Princípios do Desenvolvimento das Doenças, 1º ano de Medicina). Abaixo está o meu desempenho em questões discursivas: o que eu respondi, o que os critérios de correção pediam e o que faltou.

Leia tudo antes de responder e me entregue, nesta ordem:

1. **Conceitos para revisar.** De 3 a 7 conceitos que explicam a maior parte dos meus erros. Agrupe erros com a mesma causa em vez de repetir a lista. Para cada um: o que eu mostrei que não entendi (cite a minha resposta), a explicação correta em um parágrafo que siga causa e consequência, e uma pergunta curta para eu testar se entendi.
2. **Cards do Anki para tirar da suspensão.** Uso o deck NEBLI da UC03. Para cada conceito, escreva a busca pronta para colar no navegador do Anki, combinando a tag da aula (está em cada erro) com uma ou duas palavras do conceito. Exemplo: \`tag:NEBLI::2026-uc03-exemplo* (insulina OR glucagon) is:suspended\`. Prefira poucos cards certeiros a uma aula inteira.
3. **Leituras.** De 2 a 4 artigos de revisão ou capítulos de livro-texto, um para cada conceito mais fraco, dizendo o que ler neles e por quê. Só indique o que você conseguiu confirmar que existe, com link. Se não puder buscar na internet, diga isso e indique capítulos de livros conhecidos.
4. **Plano da semana.** O que fazer em cada dia, em blocos de 30 a 40 minutos, começando pelo que mais derruba a minha nota.

Regras: separe erro de conteúdo, resposta incompleta e pergunta mal lida, porque cada um pede um estudo diferente. Não elogie sem motivo e não invente dado que não esteja aqui. Se faltar informação para concluir algo, diga.
`;

export function arquivoIA(banco, provas, prog) {
  const erros = banco.itens
    .map((i) => ({ i, r: prog.itens[i.chave] }))
    .filter(({ r }) => r?.tentativas?.length && r.ultimaNota < 100)
    .sort((a, b) => a.r.ultimaNota - b.r.ultimaNota);
  const deProva = (provas || [])
    .map((q) => ({ q, r: prog.provas?.[q.id] }))
    .filter(({ r }) => r?.tentativas?.length && r.ultimaNota < 100)
    .sort((a, b) => a.r.ultimaNota - b.r.ultimaNota);
  const aulaDe = new Map(banco.aulas.map((a) => [a.chave, a]));
  const s = [PEDIDO, `# Meu desempenho\n\nGerado em ${hoje().split('-').reverse().join('/')}.\n`];

  s.push('| Matéria | Questões das aulas | Questões de prova |\n|---|---|---|');
  const pm = new Map(provasPorMateria(provas || [], prog).map((x) => [x.nome, x]));
  porMateria(banco, prog).forEach((m) => {
    const p = pm.get(m.nome);
    if (m.media == null && p?.media == null) return;
    s.push(`| ${m.nome} | ${m.media == null ? 'não fiz' : `${m.media}% em ${m.feitos}`} | ${p?.media == null ? 'não fiz' : `${p.media}% em ${p.feitas}`} |`);
  });

  if (erros.length) {
    s.push(`\n# Questões das aulas em que perdi pontos (${Math.min(erros.length, LIMITE)} de ${erros.length})`);
    erros.slice(0, LIMITE).forEach(({ i, r }) => {
      const a = i.questao.aula;
      const marcas = r.tentativas[r.tentativas.length - 1].marcas || {};
      const faltou = i.pecas.map((p, k) => ({ p, m: marcas[k] ?? 0 })).filter((x) => x.m < 1).map((x) => `  - ${x.m === 0.5 ? '(pela metade) ' : ''}${x.p.cheio}`);
      s.push(`\n## ${r.ultimaNota}% · aula ${a.n}, ${a.titulo}\n- Tag do Anki: \`${a.tag || 'sem tag'}\`\n- Caso: ${corta(i.questao.caso, 350)}\n- Pergunta: ${corta(i.pergunta, 500)}\n- Minha resposta: ${corta(r.resposta, 900) || 'em branco'}\n- O que faltou:\n${faltou.join('\n')}`);
    });
  }
  if (deProva.length) {
    s.push(`\n# Questões de prova em que perdi pontos (${Math.min(deProva.length, LIMITE)} de ${deProva.length})`);
    deProva.slice(0, LIMITE).forEach(({ q, r }) => {
      const a = aulaDe.get(q.aula);
      const alts = q.alternativas ? `\n- Alternativas: ${q.alternativas.map((x, k) => `${'abcde'[k]}) ${x}`).join(' ')}\n- Certa: ${q.certas?.join(' ou ')}` : '';
      s.push(`\n## ${r.ultimaNota}% · ${nomeProva(q.ano, q.prova)}, questão ${q.numero}${a ? ` · aula ${a.n}, ${a.titulo}` : ''}${a?.tag ? `\n- Tag do Anki: \`${a.tag}\`` : ''}\n- Pergunta: ${corta(q.enunciadoTexto, 600)}${alts}\n- Minha resposta: ${corta(r.resposta, 900) || 'em branco'}\n- Gabarito do professor: ${corta(q.gabaritoTexto, 700) || 'não divulgado'}`);
    });
  }
  return s.join('\n') + '\n';
}
