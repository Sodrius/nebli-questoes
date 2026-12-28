// Camada de armazenamento. Dois adaptadores com a mesma interface:
//  - local  : tudo no navegador (padrão, funciona sem servidor)
//  - conta  : conta Google, com o progresso no servidor (conta.js)
//
// A interface é a mesma dos dois lados, de modo que as telas não sabem onde o dado está.

import { repositorioConta } from './conta.js';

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
    salvarLocal(progresso) {
      try { localStorage.setItem(chaveProgresso(perfilId), JSON.stringify(progresso)); } catch { /* sem espaço */ }
    },
    async salvar(progresso) {
      localStorage.setItem(chaveProgresso(perfilId), JSON.stringify(progresso));
      return progresso;
    },
    async registrarEventos() { /* no modo local o próprio progresso já é o registro */ },
    async avaliarQuestao() { /* sem conta, a avaliação fica só no progresso deste navegador */ },
    async lerAvaliacoes() { return []; },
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

/* ---------------- escolha do adaptador ---------------- */

export function criarRepositorio(usuario) {
  if (usuario?.modo === 'conta') return repositorioConta(usuario);
  return repositorioLocal(usuario?.id || 'convidado');
}
