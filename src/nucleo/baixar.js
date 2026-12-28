// Tudo o que a pessoa pode levar embora: as provas antigas, as questões autorais,
// as respostas que ela escreveu e o banco inteiro. Nada aqui depende de servidor:
// o arquivo é montado no próprio navegador e salvo na pasta de downloads.
const SITE = 'https://nebli-questoes.vercel.app';

export function salvar(nome, conteudo, tipo = 'text/html;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const esc = (t) => String(t ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const negrito = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const dia = (d) => (d || '').slice(0, 10).split('-').reverse().join('/');

// Os blocos das provas e dos casos vêm como {t:'p'|'img'|'tab'}.
function blocos(lista, pasta = 'provas-img-v2') {
  return (lista || []).map((b) => {
    if (b.t === 'img') return `<figure><img src="${SITE}/${pasta}/${esc(b.f)}" alt=""></figure>`;
    if (b.t === 'tab') {
      const l = b.l || [];
      return `<table>${l.map((linha, k) => `<tr>${linha.map((c) => `<${k ? 'td' : 'th'}>${esc(c)}</${k ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`;
    }
    return `<p>${negrito(b.x)}</p>`;
  }).join('\n');
}

function pagina(titulo, subtitulo, corpo) {
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<style>
  :root { --linha: #e3ded6; --tinta-3: #6f6a62; }
  * { box-sizing: border-box; }
  body { font: 16px/1.65 Georgia, 'Times New Roman', serif; color: #1c1a17; background: #fbf9f6;
         max-width: 820px; margin: 0 auto; padding: 48px 28px 90px; }
  h1 { font-size: 30px; line-height: 1.2; margin: 0 0 6px; }
  h2 { font-size: 21px; margin: 44px 0 10px; padding-top: 18px; border-top: 2px solid var(--linha); }
  h3 { font-size: 17px; margin: 26px 0 6px; }
  .sub { color: var(--tinta-3); font-size: 14px; margin: 0 0 8px; }
  .indice { font-size: 14px; columns: 2; column-gap: 26px; margin: 18px 0 10px; }
  .indice a { color: inherit; }
  .caixa { border: 1px solid var(--linha); border-radius: 10px; padding: 14px 18px; margin: 14px 0; background: #fff; }
  .caixa.gab { background: #f4f7f3; }
  .caixa.minha { background: #fdf6ef; }
  .rot { font: 600 11px/1 -apple-system, system-ui, sans-serif; letter-spacing: .09em;
         text-transform: uppercase; color: var(--tinta-3); margin-bottom: 8px; }
  table { border-collapse: collapse; width: 100%; font-size: 13.5px; margin: 12px 0; }
  th, td { border: 1px solid var(--linha); padding: 6px 9px; text-align: left; vertical-align: top; }
  th { background: #f3efe9; }
  img { max-width: 100%; height: auto; border: 1px solid var(--linha); border-radius: 6px; }
  figure { margin: 14px 0; }
  ol.alt { margin: 8px 0 0 18px; padding: 0; }
  ol.alt li { margin: 3px 0; }
  .nota { font: 600 13px -apple-system, system-ui, sans-serif; color: var(--tinta-3); }
  footer { margin-top: 60px; border-top: 1px solid var(--linha); padding-top: 14px; font-size: 13px; color: var(--tinta-3); }
  @media print { body { background: #fff; padding: 0; max-width: none; } h2 { page-break-before: always; } .indice { display: none; } }
</style></head><body>
<h1>${esc(titulo)}</h1>
<p class="sub">${esc(subtitulo)}</p>
${corpo}
<footer>Gerado pelo NEBLI UC03 em ${dia(new Date().toISOString())} · ${SITE}<br>
Material de estudo. As provas são da disciplina; as questões autorais e os comentários são do projeto NEBLI.</footer>
</body></html>`;
}

const nomeProvaLonga = (ano, prova) => `${ano} · ${prova.replace('sub', ' substitutiva').replace(/^P/, 'Prova ')}`;

// ---------------------------------------------------------------- provas antigas
export function provasEmHTML(provas, { prog, comRespostas } = {}) {
  const porProva = new Map();
  provas.questoes.forEach((q) => {
    const k = `${q.ano}-${q.prova}`;
    if (!porProva.has(k)) porProva.set(k, { ano: q.ano, prova: q.prova, questoes: [] });
    porProva.get(k).questoes.push(q);
  });
  const ordenadas = [...porProva.values()].sort((a, b) => b.ano - a.ano || a.prova.localeCompare(b.prova));

  const indice = `<div class="indice">${ordenadas
    .map((p) => `<div><a href="#p-${p.ano}-${p.prova}">${esc(nomeProvaLonga(p.ano, p.prova))}</a> · ${p.questoes.length} questões</div>`)
    .join('')}</div>`;

  const corpo = ordenadas.map((p) => {
    let casoAtual = null;
    const itens = p.questoes
      .sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt-BR', { numeric: true }))
      .map((q) => {
        let abre = '';
        if (q.caso && q.caso !== casoAtual) {
          casoAtual = q.caso;
          const c = provas.casos[q.caso];
          if (c) abre = `<div class="caixa"><div class="rot">${esc(c.titulo || 'Caso')}</div>${blocos(c.blocos)}</div>`;
        }
        const r = prog?.provas?.[q.id];
        const minha = comRespostas && r?.resposta
          ? `<div class="caixa minha"><div class="rot">A minha resposta${r.ultimaNota != null ? ` · nota ${r.ultimaNota}%` : ''}</div><p>${negrito(r.resposta)}</p></div>`
          : '';
        const alt = q.alternativas
          ? `<ol class="alt" type="a">${q.alternativas.map((x) => `<li>${negrito(x)}</li>`).join('')}</ol>`
          : '';
        const gab = q.gabarito?.length
          ? `<div class="caixa gab"><div class="rot">Gabarito oficial</div>${blocos(q.gabarito)}</div>`
          : '';
        return `${abre}<h3>Questão ${esc(q.numero)}${q.pontos ? ` <span class="nota">(${esc(q.pontos)} ponto${q.pontos === '1' ? '' : 's'})</span>` : ''}</h3>
${blocos(q.contexto)}${blocos(q.enunciado)}${alt}${minha}${gab}`;
      }).join('\n');
    return `<h2 id="p-${p.ano}-${p.prova}">${esc(nomeProvaLonga(p.ano, p.prova))}</h2>${itens}`;
  }).join('\n');

  return pagina(
    'Provas da UC03',
    `${provas.questoes.length} questões de ${ordenadas.length} provas, com gabarito oficial${comRespostas ? ' e as respostas que eu escrevi' : ''}.`,
    indice + corpo,
  );
}

// ------------------------------------------------------------ questões autorais
export function autoraisEmHTML(banco, { prog, comRespostas, comGabarito = true } = {}) {
  const indice = `<div class="indice">${banco.aulas
    .map((a) => `<div><a href="#a-${a.chave}">${esc(a.uc)} · aula ${a.n} — ${esc(a.titulo || a.disciplina)}</a></div>`)
    .join('')}</div>`;

  const corpo = banco.aulas.map((a) => {
    const casos = a.questoes.map((q) => {
      const figs = (q.figuras || []).map((g) => `<figure><img src="${SITE}/${g.pasta || 'figuras'}/${esc(g.f)}" alt="">
<figcaption class="sub">${esc(g.legenda || '')}${g.fonte ? ` — ${esc(g.fonte)}` : ''}</figcaption></figure>`).join('');
      const exames = (q.exames || []).map((bl) => `<table><tr><th colspan="3">${esc(bl.titulo)}</th></tr>
${(bl.linhas || []).map((l) => `<tr><td>${esc(l[0])}</td><td>${esc(l[1])}</td><td>${esc(l[2])}</td></tr>`).join('')}</table>`).join('');
      const perguntas = q.itens.map((i) => {
        const r = prog?.itens?.[i.chave];
        const ult = r?.tentativas?.[r.tentativas.length - 1];
        const minha = comRespostas && ult?.resposta
          ? `<div class="caixa minha"><div class="rot">A minha resposta${r.ultimaNota != null ? ` · nota ${r.ultimaNota}%` : ''}</div><p>${negrito(ult.resposta)}</p></div>`
          : '';
        const criterios = comGabarito && i.pecas?.length
          ? `<div class="caixa gab"><div class="rot">Critérios de correção</div><ol class="alt">${i.pecas
              .map((p) => `<li>${negrito(p.cheio || p.x || '')} <span class="nota">(${p.pontos} pontos)</span></li>`).join('')}</ol></div>`
          : '';
        const modelo = comGabarito && i.modelo
          ? `<div class="caixa gab"><div class="rot">Resposta esperada</div><p>${negrito(i.modelo)}</p></div>`
          : '';
        const coment = comGabarito && i.comentario
          ? `<div class="caixa"><div class="rot">Comentário</div><p>${negrito(i.comentario)}</p></div>`
          : '';
        return `<h3>${esc(i.letra || '')}) ${negrito(i.pergunta || i.enunciado || '')}</h3>${minha}${criterios}${modelo}${coment}`;
      }).join('\n');
      return `<div class="caixa"><div class="rot">Caso ${esc(q.numero || 1)}${q.condicao ? ` · ${esc(q.condicao)}` : ''}</div>
${(q.caso || '').split(/\n{2,}/).map((p) => `<p>${negrito(p)}</p>`).join('')}
${figs}${exames}
${q.caso_fonte?.url ? `<p class="sub">Caso real adaptado de <a href="${esc(q.caso_fonte.url)}">${esc(q.caso_fonte.titulo || 'relato publicado')}</a>${q.caso_fonte.licenca ? ` (${esc(q.caso_fonte.licenca)})` : ''}</p>` : ''}</div>
${perguntas}`;
    }).join('\n');
    return `<h2 id="a-${a.chave}">${esc(a.uc)} · aula ${a.n} — ${esc(a.titulo || a.disciplina)}</h2>${casos}`;
  }).join('\n');

  const total = banco.aulas.reduce((s, a) => s + a.questoes.length, 0);
  return pagina(
    'Questões autorais do NEBLI',
    `${total} casos e ${banco.itens.length} perguntas de ${banco.aulas.length} aulas${comGabarito ? ', com critérios e resposta esperada' : ', sem gabarito'}${comRespostas ? ', e as respostas que eu escrevi' : ''}.`,
    indice + corpo,
  );
}

// ------------------------------------------------------ só as respostas da pessoa
export function minhasRespostasEmHTML(banco, provas, prog, usuario) {
  const linhas = [];
  banco.itens.forEach((i) => {
    const r = prog?.itens?.[i.chave];
    (r?.tentativas || []).forEach((t) => {
      if (t.resposta) linhas.push({ quando: t.em, onde: `${i.questao.aula.uc} · aula ${i.questao.aula.n} · caso ${i.questao.numero || 1}${i.letra || ''}`, pergunta: i.pergunta || '', resposta: t.resposta, nota: t.nota });
    });
  });
  (provas?.questoes || []).forEach((q) => {
    const r = prog?.provas?.[q.id];
    if (r?.resposta) linhas.push({ quando: r.ultimaEm, onde: `prova ${q.ano} ${q.prova} · questão ${q.numero}`, pergunta: (q.enunciado || []).map((b) => b.x).join(' '), resposta: r.resposta, nota: r.ultimaNota });
  });
  linhas.sort((a, b) => String(a.quando || '').localeCompare(String(b.quando || '')));

  const corpo = linhas.length
    ? linhas.map((l) => `<div class="caixa"><div class="rot">${esc(dia(l.quando))} · ${esc(l.onde)}${l.nota != null ? ` · nota ${l.nota}%` : ''}</div>
<p class="sub">${negrito((l.pergunta || '').slice(0, 400))}</p><p>${negrito(l.resposta)}</p></div>`).join('\n')
    : '<p>Ainda não há resposta escrita guardada nesta conta.</p>';

  return pagina(
    `Respostas de ${usuario?.nome || 'estudante'}`,
    `${linhas.length} respostas escritas, na ordem em que foram feitas.`,
    corpo,
  );
}

// -------------------------------------------------------------- banco inteiro
export async function tudoEmJSON(banco, provas) {
  const base = import.meta.env.BASE_URL;
  const [b, r, p] = await Promise.all([
    fetch(`${base}banco.json`).then((x) => x.json()).catch(() => null),
    fetch(`${base}respostas.json`).then((x) => x.json()).catch(() => null),
    fetch(`${base}provas.json`).then((x) => x.json()).catch(() => null),
  ]);
  return JSON.stringify({
    geradoEm: new Date().toISOString(),
    site: SITE,
    licenca: 'Questões autorais e comentários do projeto NEBLI. Provas da disciplina, reproduzidas para estudo.',
    banco: b || { aulas: [] },
    respostasComentadas: r || {},
    provas: p || provas || {},
  });
}
