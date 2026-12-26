import { sql, lerCorpo, responder, erro, autenticar } from './_banco.js';

export default async function handler(req, res) {
  try {
    const usuario = await autenticar(req);

    if (req.method === 'GET') {
      const linhas = await sql('select dados from progressos where aluno_id = $1', [usuario.id]);
      return responder(res, 200, { progresso: linhas[0]?.dados || null });
    }

    if (req.method === 'PUT') {
      const { progresso } = await lerCorpo(req);
      if (!progresso || typeof progresso !== 'object') return responder(res, 400, { erro: 'progresso ausente' });
      await sql(
        `insert into progressos (aluno_id, dados, atualizado) values ($1, $2, now())
         on conflict (aluno_id) do update set dados = excluded.dados, atualizado = now()`,
        [usuario.id, progresso]
      );
      await sql('update alunos set ultima_em = now() where id = $1', [usuario.id]);
      return responder(res, 200, { ok: true });
    }

    responder(res, 405, { erro: 'use GET ou PUT' });
  } catch (e) {
    erro(res, e);
  }
}
