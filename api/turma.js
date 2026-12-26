import { sql, responder, erro, autenticar } from './_banco.js';

export default async function handler(req, res) {
  try {
    const usuario = await autenticar(req);
    if (usuario.papel !== 'monitor') return responder(res, 403, { erro: 'só o monitor vê a turma' });

    const url = new URL(req.url, 'http://local');
    const alvo = url.searchParams.get('aluno');

    if (alvo) {
      const linhas = await sql(
        'select p.dados from progressos p join alunos a on a.id = p.aluno_id where p.aluno_id = $1 and a.turma = $2', [alvo, usuario.turma]);
      return responder(res, 200, { progresso: linhas[0]?.dados || null });
    }

    const alunos = await sql(
      `select a.id, a.nome, a.papel, a.ultima_em,
              coalesce(jsonb_array_length(coalesce(p.dados->'blocos', '[]'::jsonb)), 0) as blocos,
              p.dados as dados
         from alunos a
         left join progressos p on p.aluno_id = a.id
        where a.turma = $1
        order by a.ultima_em desc nulls last`,
      [usuario.turma]
    );

    const resumo = alunos.map((a) => {
      const itens = a.dados?.itens || {};
      const notas = Object.values(itens).map((r) => r.ultimaNota).filter((n) => typeof n === 'number');
      return {
        id: a.id,
        notas: Object.fromEntries(Object.entries(itens).filter(([, r]) => typeof r.ultimaNota === 'number').map(([k, r]) => [k, r.ultimaNota])),
        nome: a.nome,
        papel: a.papel,
        ultimaEm: a.ultima_em ? new Date(a.ultima_em).toISOString().slice(0, 10) : null,
        itens: Object.keys(itens).length,
        blocos: Number(a.blocos) || 0,
        media: notas.length ? Math.round(notas.reduce((x, y) => x + y, 0) / notas.length) : null,
      };
    });

    responder(res, 200, { turma: usuario.turma, alunos: resumo });
  } catch (e) {
    erro(res, e);
  }
}
