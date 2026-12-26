import { sql, lerCorpo, responder, erro, autenticar } from './_banco.js';

export default async function handler(req, res) {
  try {
    const usuario = await autenticar(req);
    if (req.method !== 'POST') return responder(res, 405, { erro: 'use POST' });

    const { eventos } = await lerCorpo(req);
    if (!Array.isArray(eventos) || !eventos.length) return responder(res, 400, { erro: 'nenhum evento' });

    for (const ev of eventos.slice(0, 200)) {
      await sql(
        'insert into eventos (aluno_id, tipo, referencia, nota, segundos, dados) values ($1, $2, $3, $4, $5, $6)',
        [usuario.id, String(ev.tipo || 'item'), ev.referencia || null,
         Number.isFinite(ev.nota) ? ev.nota : null, Number.isFinite(ev.segundos) ? ev.segundos : null, ev.dados || {}]
      );
    }
    responder(res, 200, { ok: true, gravados: Math.min(eventos.length, 200) });
  } catch (e) {
    erro(res, e);
  }
}
