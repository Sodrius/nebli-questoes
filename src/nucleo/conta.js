// Conta Google e progresso no servidor (Supabase). O endereço fica em public/conta.json; vazio = só perfis locais.
// Quem pode ver o quê é decidido no banco (supabase/esquema.sql), nunca aqui.
import * as P from './progresso.js';

let pronta = null;

// { cliente, google } ou null quando não há servidor configurado ou alcançável
export function servico() {
  pronta ||= (async () => {
    const c = await fetch(import.meta.env.BASE_URL + 'conta.json').then((r) => r.json()).catch(() => null);
    if (!c?.url) return null;
    const { createClient } = await import('@supabase/supabase-js');
    const cliente = createClient(c.url, c.chave, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } });
    const aberto = await fetch(c.url + '/auth/v1/settings', { headers: { apikey: c.chave } }).then((r) => r.json()).catch(() => null);
    return {
      cliente,
      google: Boolean(aberto?.external?.google),
      email: Boolean(aberto?.external?.email),
      cadastroAberto: aberto ? aberto.disable_signup !== true : false,
    };
  })().catch(() => { pronta = null; return null; });
  return pronta;
}

export async function entrarComGoogle() {
  const s = await servico();
  if (!s) throw new Error('sem conexão');
  const { error } = await s.cliente.auth.signInWithOAuth({
    provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw error;
}

// Conta por e-mail e senha, para quem não usa o Google.
export async function criarConta({ nome, email, senha }) {
  const s = await servico();
  if (!s) throw new Error('sem conexão');
  const { data, error } = await s.cliente.auth.signUp({
    email: email.trim().toLowerCase(),
    password: senha,
    options: { data: { full_name: nome.trim() }, emailRedirectTo: window.location.origin + window.location.pathname },
  });
  if (error) throw error;
  if (data.session) return { entrou: true, precisaConfirmar: false };
  // O servidor marca o e-mail como confirmado na hora do cadastro (a mensagem de confirmação não chegava),
  // então a entrada é imediata: basta pedir a sessão com a senha que a pessoa acabou de escolher.
  try {
    await entrarComEmail({ email, senha });
    return { entrou: true, precisaConfirmar: false };
  } catch (e) {
    return { entrou: false, precisaConfirmar: true };
  }
}

export async function entrarComEmail({ email, senha }) {
  const s = await servico();
  if (!s) throw new Error('sem conexão');
  const { error } = await s.cliente.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
  if (error) throw error;
}

export async function reenviarConfirmacao(email) {
  const s = await servico();
  if (!s) throw new Error('sem conexão');
  const { error } = await s.cliente.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
  if (error) throw error;
}

export async function esqueciASenha(email) {
  const s = await servico();
  if (!s) throw new Error('sem conexão');
  const { error } = await s.cliente.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: window.location.origin + window.location.pathname + '#/ajustes',
  });
  if (error) throw error;
}

export async function trocarSenha(senha) {
  const s = await servico();
  if (!s) throw new Error('sem conexão');
  const { error } = await s.cliente.auth.updateUser({ password: senha });
  if (error) throw error;
}

// Depois de voltar do Google, ou ao abrir o site com a conta já ligada.
export async function usuarioDaConta() {
  const s = await servico();
  if (!s) return null;
  const { data } = await s.cliente.auth.getSession();
  if (new URLSearchParams(window.location.search).has('code')) {
    window.history.replaceState(null, '', window.location.pathname + (window.location.hash || '#/inicio'));
  }
  const u = data.session?.user;
  if (!u) return null;
  const { data: monitor } = await s.cliente.rpc('sou_monitor');
  return {
    id: u.id, nome: u.user_metadata?.full_name || u.user_metadata?.name || u.email.split('@')[0],
    email: u.email, papel: monitor === true ? 'monitor' : 'aluno', modo: 'conta',
  };
}

export async function sairDaConta() {
  const s = await servico();
  await s?.cliente.auth.signOut({ scope: 'local' }).catch(() => {});
}

function resumir(p) {
  const feitos = Object.entries(p.itens || {}).filter(([, r]) => r.tentativas?.length && r.ultimaNota != null);
  const notas = Object.fromEntries(feitos.map(([k, r]) => [k, r.ultimaNota]));
  const v = Object.values(notas);
  const tempos = feitos.map(([, r]) => [...r.tentativas].reverse().find((t) => t.segundos > 0)?.segundos).filter(Boolean);
  return {
    itens: v.length, media: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null, notas,
    tempo: tempos.length ? Math.round(tempos.reduce((a, b) => a + b, 0) / tempos.length) : null,
    ultimaEm: feitos.map(([, r]) => r.ultimaEm || '').sort().pop() || '',
  };
}
const copia = (x) => JSON.parse(JSON.stringify(x));

export function repositorioConta(usuario) {
  const chave = `nebli-progresso-v2::${usuario.id}`;
  const lerLocal = () => { try { return JSON.parse(localStorage.getItem(chave) || 'null'); } catch { return null; } };
  const gravarLocal = (p) => { try { localStorage.setItem(chave, JSON.stringify(p)); } catch { /* sem espaço: vai só ao servidor */ } };
  let versao = null;                 // carimbo da linha que este aparelho conhece
  let fila = Promise.resolve();

  async function banco() {
    const s = await servico();
    if (!s) throw new Error('sem conexão');
    return s.cliente;
  }
  async function buscar(db) {
    const { data, error } = await db.from('progresso').select('dados, atualizado_em').eq('user_id', usuario.id).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function enviar(p, tentativa = 0) {
    const db = await banco();
    const linha = { dados: p, resumo: resumir(p) };
    if (versao) {
      const { data, error } = await db.from('progresso').update(linha).eq('user_id', usuario.id).eq('atualizado_em', versao).select('atualizado_em');
      if (error) throw error;
      if (data.length) { versao = data[0].atualizado_em; return p; }
    } else {
      const { data, error } = await db.from('progresso').insert({ user_id: usuario.id, ...linha }).select('atualizado_em');
      if (!error) { versao = data[0].atualizado_em; return p; }
      if (error.code !== '23505') throw error;
    }
    // outro aparelho gravou antes: junta os dois em vez de apagar um
    if (tentativa > 3) throw new Error('não consegui juntar');
    const la = await buscar(db);
    versao = la?.atualizado_em || null;
    const junto = la ? P.juntar(copia(p), la.dados) : p;
    gravarLocal(junto);
    return enviar(junto, tentativa + 1);
  }

  return {
    tipo: 'remoto',
    perfilId: usuario.id,
    async carregar() {
      const aqui = lerLocal();
      let la;
      try { la = await buscar(await banco()); } catch (e) { if (aqui) return aqui; throw e; }
      versao = la?.atualizado_em || null;
      if (!la) return aqui;
      if (!aqui || (aqui.atualizadoEm || '') <= (la.dados.atualizadoEm || '')) { gravarLocal(la.dados); return la.dados; }
      const junto = P.juntar(copia(aqui), la.dados);      // respondeu sem internet: sobe o que faltava
      gravarLocal(junto);
      this.salvar(junto).catch(() => {});
      return junto;
    },
    salvarLocal: gravarLocal,
    salvar(p) {
      gravarLocal(p);
      const vez = fila.then(() => enviar(p));
      fila = vez.catch(() => {});
      return vez;
    },
    async registrarEventos() { /* o próprio progresso já é o registro */ },
    // Estrelas e comentário da questão. Ficam numa tabela à parte, porque são da questão,
    // não do estudo de quem respondeu: é com elas que as questões melhoram de um ano para o outro.
    async avaliarQuestao(chave, { estrelas, comentario }) {
      const db = await banco();
      const { error } = await db.from('avaliacoes')
        .upsert({ user_id: usuario.id, chave, estrelas: estrelas || 0, comentario: comentario || null }, { onConflict: 'user_id,chave' });
      if (error) throw error;
    },
    async lerAvaliacoes() {
      const { data, error } = await (await banco()).from('avaliacoes').select('chave, estrelas, comentario, atualizado_em').order('atualizado_em', { ascending: false });
      if (error) throw new Error(error.message);
      return data;
    },
    async listarAlunos() {
      const { data, error } = await (await banco()).from('progresso').select('user_id, nome, email, resumo').neq('user_id', usuario.id).order('nome');
      if (error) throw new Error(error.message);
      return data.map((a) => ({ id: a.user_id, nome: a.nome, email: a.email, papel: 'aluno', itens: 0, notas: {}, ...a.resumo }));
    },
    async progressoDe(id) {
      const { data, error } = await (await banco()).from('progresso').select('dados').eq('user_id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data?.dados || null;
    },
  };
}
