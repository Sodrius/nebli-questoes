// Camada de banco das funções de servidor.
//
// Enquanto POSTGRES_URL não existir, toda função responde 501 com uma explicação,
// e o site continua funcionando no modo "só neste navegador".
//
// Para ligar: crie um Postgres (Vercel → Storage → Neon/Postgres), rode api/esquema.sql
// e defina as variáveis de ambiente POSTGRES_URL, NEBLI_CODIGO_TURMA e NEBLI_CODIGO_MONITOR.

let pool = null;

export function temBanco() {
  return Boolean(process.env.POSTGRES_URL);
}

export async function sql(texto, valores = []) {
  if (!temBanco()) throw semBanco();
  if (!pool) {
    const { Pool } = await import('pg');
    pool = new Pool({
      connectionString: process.env.POSTGRES_URL,
      ssl: process.env.POSTGRES_URL.includes('localhost') ? false : { rejectUnauthorized: false },
      max: 1,
    });
  }
  const r = await pool.query(texto, valores);
  return r.rows;
}

export function semBanco() {
  const e = new Error('A turma ainda não está ligada neste servidor: falta configurar o banco (POSTGRES_URL).');
  e.status = 501;
  return e;
}

export function lerCorpo(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve) => {
    let dados = '';
    req.on('data', (p) => { dados += p; });
    req.on('end', () => { try { resolve(JSON.parse(dados || '{}')); } catch { resolve({}); } });
  });
}

export function responder(res, status, corpo) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(corpo));
}

export function erro(res, e) {
  const status = e.status || 500;
  responder(res, status, { erro: e.message || 'erro inesperado' });
}

// Identifica quem está chamando pelos cabeçalhos que o site manda.
export async function autenticar(req) {
  const codigo = String(req.headers['x-nebli-codigo'] || '');
  const alunoId = String(req.headers['x-nebli-aluno'] || '');
  if (!codigo) { const e = new Error('falta o código da turma'); e.status = 401; throw e; }
  const papel = papelDoCodigo(codigo);
  if (!papel) { const e = new Error('código inválido'); e.status = 403; throw e; }
  if (!temBanco()) throw semBanco();
  const linhas = await sql('select id, nome, papel, turma from alunos where id = $1', [alunoId]);
  if (!linhas.length) { const e = new Error('aluno não encontrado; entre de novo'); e.status = 401; throw e; }
  return { ...linhas[0], papel: papel === 'monitor' ? 'monitor' : linhas[0].papel, codigo };
}

export function papelDoCodigo(codigo) {
  const turma = process.env.NEBLI_CODIGO_TURMA;
  const monitor = process.env.NEBLI_CODIGO_MONITOR;
  if (monitor && codigo === monitor) return 'monitor';
  if (turma && codigo === turma) return 'aluno';
  return null;
}

export function nomeDaTurma() {
  return process.env.NEBLI_NOME_TURMA || 'monitoria';
}
