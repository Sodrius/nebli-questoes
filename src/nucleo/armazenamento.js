// Camada de armazenamento. Dois adaptadores com a mesma interface:
//  - local  : tudo no navegador (padrão, funciona sem servidor)
//  - remoto : fala com /api (turma de monitoria, quando houver banco configurado)
//
// A interface é a mesma dos dois lados, de modo que as telas não sabem onde o dado está.

export const CHAVE_PERFIS = 'nebli-perfis-v1';
export const CHAVE_SESSAO_USUARIO = 'nebli-usuario-v1';

function chaveProgresso(perfilId) {
  return `nebli-progresso-v2::${perfilId}`;
}

/* ---------------- perfis locais ---------------- */

export function lerPerfis() {
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE_PERFIS) || '[]');
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

export function gravarPerfis(lista) {
  localStorage.setItem(CHAVE_PERFIS, JSON.stringify(lista));
  return lista;
}

export function criarPerfil(nome, papel = 'aluno') {
  const perfis = lerPerfis();
  const perfil = {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    nome: nome.trim() || 'Sem nome',
    papel,
    criadoEm: new Date().toISOString().slice(0, 10),
  };
  gravarPerfis([...perfis, perfil]);
  return perfil;
}

export function removerPerfil(id) {
  gravarPerfis(lerPerfis().filter((p) => p.id !== id));
  localStorage.removeItem(chaveProgresso(id));
}

export function lerUsuarioAtual() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_SESSAO_USUARIO) || 'null');
  } catch {
    return null;
  }
}

export function gravarUsuarioAtual(u) {
  if (u) localStorage.setItem(CHAVE_SESSAO_USUARIO, JSON.stringify(u));
  else localStorage.removeItem(CHAVE_SESSAO_USUARIO);
  return u;
}

/* ---------------- adaptador local ---------------- */

export function repositorioLocal(perfilId) {
  return {
    tipo: 'local',
    perfilId,
    async carregar() {
      try {
        const bruto = localStorage.getItem(chaveProgresso(perfilId));
        if (bruto) return JSON.parse(bruto);
        return migrarDaVersao1();
      } catch {
        return null;
      }
    },
    async salvar(progresso) {
      localStorage.setItem(chaveProgresso(perfilId), JSON.stringify(progresso));
      return progresso;
    },
    async registrarEventos() { /* no modo local o próprio progresso já é o registro */ },
    async listarAlunos() { return []; },
    async progressoDe() { return null; },
  };
}

// O site antigo guardava tudo em nebli-questoes-v1. Trazemos o que havia.
function migrarDaVersao1() {
  try {
    const bruto = localStorage.getItem('nebli-questoes-v1');
    if (!bruto) return null;
    const v1 = JSON.parse(bruto);
    return {
      versao: 2,
      migradoDe: 'v1',
      itens: v1.itens || {},
      bonus: v1.bonus || {},
      temas: v1.temas || {},
      blocos: v1.blocos || [],
      anotacoes: {},
    };
  } catch {
    return null;
  }
}

/* ---------------- adaptador remoto ---------------- */

export function repositorioRemoto(usuario) {
  const cabecalhos = () => ({
    'Content-Type': 'application/json',
    'x-nebli-codigo': usuario?.codigo || '',
    'x-nebli-aluno': usuario?.id || '',
  });

  async function pedir(caminho, opcoes = {}) {
    const r = await fetch('/api/' + caminho, { ...opcoes, headers: cabecalhos() });
    if (!r.ok) {
      const corpo = await r.json().catch(() => ({}));
      const erro = new Error(corpo.erro || `falha em /api/${caminho}`);
      erro.status = r.status;
      erro.detalhe = corpo;
      throw erro;
    }
    return r.json();
  }

  return {
    tipo: 'remoto',
    perfilId: usuario?.id,
    async carregar() {
      const r = await pedir('progresso');
      return r.progresso || null;
    },
    async salvar(progresso) {
      await pedir('progresso', { method: 'PUT', body: JSON.stringify({ progresso }) });
      return progresso;
    },
    async registrarEventos(eventos) {
      if (!eventos?.length) return;
      await pedir('eventos', { method: 'POST', body: JSON.stringify({ eventos }) });
    },
    async listarAlunos() {
      const r = await pedir('turma');
      return r.alunos || [];
    },
    async progressoDe(alunoId) {
      const r = await pedir('turma?aluno=' + encodeURIComponent(alunoId));
      return r.progresso || null;
    },
  };
}

/* ---------------- escolha do adaptador ---------------- */

export function criarRepositorio(usuario) {
  if (usuario?.modo === 'turma') return repositorioRemoto(usuario);
  return repositorioLocal(usuario?.id || 'convidado');
}

// Tenta entrar numa turma. Se a API não estiver configurada, devolve o motivo
// para a tela oferecer o modo local sem travar ninguém.
export async function entrarNaTurma(codigo, nome) {
  try {
    const r = await fetch('/api/entrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codigo, nome }),
    });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, motivo: corpo.erro || 'não consegui entrar', status: r.status };
    return { ok: true, usuario: { ...corpo.usuario, codigo, modo: 'turma' } };
  } catch {
    return { ok: false, motivo: 'servidor fora do ar', status: 0 };
  }
}
