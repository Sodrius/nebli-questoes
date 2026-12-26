import { sql, temBanco, semBanco, lerCorpo, responder, erro, papelDoCodigo, nomeDaTurma } from './_banco.js';

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return responder(res, 405, { erro: 'use POST' });
    const { codigo, nome } = await lerCorpo(req);
    if (!codigo || !nome) return responder(res, 400, { erro: 'informe nome e código' });

    const papel = papelDoCodigo(String(codigo));
    if (!papel) return responder(res, 403, { erro: 'código inválido' });
    if (!temBanco()) throw semBanco();

    const turma = nomeDaTurma();
    const limpo = String(nome).trim().slice(0, 80);
    const id = 'a' + Buffer.from(`${turma}:${limpo.toLowerCase()}`).toString('base64url').slice(0, 24);

    await sql(
      `insert into alunos (id, nome, papel, turma, ultima_em)
       values ($1, $2, $3, $4, now())
       on conflict (id) do update set nome = excluded.nome, papel = excluded.papel, ultima_em = now()`,
      [id, limpo, papel, turma]
    );

    responder(res, 200, { usuario: { id, nome: limpo, papel, turma } });
  } catch (e) {
    erro(res, e);
  }
}
