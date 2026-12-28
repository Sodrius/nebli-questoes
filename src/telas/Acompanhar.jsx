import { useEffect, useMemo, useState } from 'react';
import { usar } from '../App.jsx';
import { duracao } from '../nucleo/progresso.js';
import { porMateria, MATERIAS, nomeCurto, corNota, rotuloItem } from '../dados.js';

// Só para professor e monitor: quem fez o quê, por matéria, e onde a turma erra.
export default function Acompanhar() {
  const { repo, usuario, banco } = usar();
  const [alunos, setAlunos] = useState(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState('alunos');
  const [aberto, setAberto] = useState(null);
  const pode = usuario.papel === 'monitor' && repo.tipo === 'remoto';

  useEffect(() => {
    if (!pode) return;
    repo.listarAlunos().then((l) => setAlunos(l.filter((a) => a.papel !== 'monitor'))).catch((e) => { setErro(e.message); setAlunos([]); });
  }, [repo, pode]);

  const questoes = useMemo(() => {
    const m = new Map();
    (alunos || []).forEach((a) => Object.entries(a.notas || {}).forEach(([k, n]) => { if (!m.has(k)) m.set(k, []); m.get(k).push(n); }));
    return [...m.entries()].map(([k, ns]) => ({ item: banco.itens.find((i) => i.chave === k), n: ns.length, media: Math.round(ns.reduce((x, y) => x + y, 0) / ns.length) }))
      .filter((x) => x.item).sort((a, b) => a.media - b.media);
  }, [alunos, banco]);

  if (!pode) return <div className="vazio">Esta página é do professor e dos monitores.</div>;
  if (!alunos) return <div className="carregando"><div className="girando" /></div>;
  const mats = MATERIAS.filter((d) => banco.aulas.some((a) => a.disciplina === d));

  return (
    <>
      <nav className="abas"><div className="abas-dentro">
        <button className={aba === 'alunos' ? 'ativa' : ''} onClick={() => setAba('alunos')}>Por aluno</button>
        <button className={aba === 'questoes' ? 'ativa' : ''} onClick={() => setAba('questoes')}>Questões com mais erro</button>
        <button className={aba === 'avaliacoes' ? 'ativa' : ''} onClick={() => setAba('avaliacoes')}>O que acharam das questões</button>
        <div className="abas-fim"><button className="bt p" onClick={() => baixarCsv(alunos, banco, mats)}>Baixar planilha</button></div>
      </div></nav>
      <section className="faixa"><div className="dentro">
        {erro && <div className="cartao">{erro}</div>}
        {alunos.length === 0 && !erro && <div className="vazio">Nenhum aluno entrou ainda.</div>}
        {aba === 'alunos' && alunos.length > 0 && (
          <div className="tabela-caixa"><table className="tabela">
            <thead><tr><th>Aluno</th><th>Itens</th><th>Média</th><th>Tempo por pergunta</th>{mats.map((d) => <th key={d}>{nomeCurto(d)}</th>)}<th>Último acesso</th></tr></thead>
            <tbody>{alunos.map((a) => <LinhaAluno key={a.id} a={a} mats={mats} banco={banco} aberto={aberto === a.id} abrir={() => setAberto(aberto === a.id ? null : a.id)} />)}</tbody>
          </table></div>
        )}
        {aba === 'avaliacoes' && <Avaliacoes banco={banco} />}
        {aba === 'questoes' && questoes.slice(0, 60).map(({ item, n, media }) => (
          <div key={item.chave} className="linha-fila">
            <span className="crescer"><span style={{ color: 'var(--tinta)' }}>{item.pergunta}</span>
              <span style={{ display: 'block', color: 'var(--tinta-3)', fontSize: 13 }}>{rotuloItem(item)} · {item.questao.aula.titulo} · {n} {n === 1 ? 'aluno' : 'alunos'}</span></span>
            <span className={'nota ' + corNota(media)}>{media}%</span>
          </div>
        ))}
      </div></section>
    </>
  );
}

// Estrelas e comentários da turma, sem dizer de quem são: é a questão que está sendo avaliada.
function Avaliacoes({ banco }) {
  const { repo } = usar();
  const [linhas, setLinhas] = useState(null);
  useEffect(() => { repo.lerAvaliacoes().then(setLinhas).catch(() => setLinhas([])); }, [repo]);
  const porQuestao = useMemo(() => {
    const m = new Map();
    (linhas || []).forEach((l) => {
      if (!m.has(l.chave)) m.set(l.chave, { chave: l.chave, estrelas: [], comentarios: [] });
      const e = m.get(l.chave);
      if (l.estrelas) e.estrelas.push(l.estrelas);
      if (l.comentario?.trim()) e.comentarios.push(l.comentario.trim());
    });
    return [...m.values()].map((e) => ({ ...e, media: e.estrelas.length ? e.estrelas.reduce((a, b) => a + b, 0) / e.estrelas.length : null }))
      .sort((a, b) => (a.media ?? 9) - (b.media ?? 9) || b.comentarios.length - a.comentarios.length);
  }, [linhas]);

  if (!linhas) return <div className="carregando"><div className="girando" /></div>;
  if (!porQuestao.length) return <div className="vazio">Ninguém avaliou nenhuma questão ainda.</div>;
  const nomeDe = (chave) => {
    if (chave.startsWith('prova::')) return { titulo: chave.slice(7), onde: 'questão de prova' };
    const i = banco.itens.find((x) => x.chave === chave);
    return i ? { titulo: i.pergunta, onde: `${i.questao.aula.titulo} · questão ${i.questao.numero}${i.letra || ''}` } : { titulo: chave, onde: '' };
  };
  return porQuestao.map((q) => {
    const n = nomeDe(q.chave);
    return (
      <div key={q.chave} className="linha-fila" style={{ alignItems: 'flex-start' }}>
        <span className="crescer">
          <span style={{ color: 'var(--tinta)' }}>{n.titulo}</span>
          <span style={{ display: 'block', color: 'var(--tinta-3)', fontSize: 13 }}>{n.onde} · {q.estrelas.length} {q.estrelas.length === 1 ? 'nota' : 'notas'}</span>
          {q.comentarios.map((c, k) => <span key={k} style={{ display: 'block', marginTop: 6 }}>“{c}”</span>)}
        </span>
        <span className="pilula">{q.media == null ? 'sem estrelas' : `${q.media.toFixed(1).replace('.', ',')} ★`}</span>
      </div>
    );
  });
}

const resumo = (a, banco) => new Map(porMateria(banco, {
  itens: Object.fromEntries(Object.entries(a.notas || {}).map(([k, n]) => [k, { ultimaNota: n }])),
}).map((d) => [d.nome, d.media]));

function LinhaAluno({ a, mats, banco, aberto, abrir }) {
  const { repo } = usar();
  const [prog, setProg] = useState(null);
  useEffect(() => { if (aberto && !prog) repo.progressoDe(a.id).then(setProg).catch(() => setProg({})); }, [aberto, prog, repo, a.id]);
  const m = resumo(a, banco);
  const Nota = ({ v }) => (v == null ? <span className="discreto">—</span> : <span className={'nota ' + corNota(v)}>{v}%</span>);
  const ultimas = Object.entries(prog?.itens || {}).filter(([, r]) => r.tentativas?.length)
    .sort((x, y) => (y[1].ultimaEm || '').localeCompare(x[1].ultimaEm || '')).slice(0, 15);
  return (
    <>
      <tr onClick={abrir} style={{ cursor: 'pointer' }}>
        <td style={{ color: 'var(--tinta)' }}>{a.nome}<span className="discreto" style={{ display: 'block', fontSize: 12.5 }}>{a.email}</span></td><td>{a.itens}</td><td><Nota v={a.media} /></td><td>{duracao(a.tempo)}</td>
        {mats.map((d) => <td key={d}><Nota v={m.get(d)} /></td>)}
        <td>{a.ultimaEm ? a.ultimaEm.split('-').reverse().join('/') : '—'}</td>
      </tr>
      {aberto && (
        <tr><td colSpan={mats.length + 5} style={{ background: 'var(--papel-2)' }}>
          {!prog ? 'Carregando…' : ultimas.length === 0 ? 'Ainda não respondeu nada.' : ultimas.map(([k, r]) => {
            const i = banco.itens.find((x) => x.chave === k);
            return i && (
              <details key={k} className="resposta-aluno">
                <summary>{i.pergunta} <span className={'nota ' + corNota(r.ultimaNota)}>{r.ultimaNota}%</span></summary>
                <p>{r.resposta || 'Em branco.'}</p>
              </details>
            );
          })}
        </td></tr>
      )}
    </>
  );
}

function baixarCsv(alunos, banco, mats) {
  const celula = (v) => {
    const s = String(v ?? '');
    return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;   // nome começando com = viraria fórmula
  };
  const linhas = [['Aluno', 'E-mail', 'Itens respondidos', 'Média', 'Segundos por pergunta', ...mats, 'Último acesso'],
    ...alunos.map((a) => { const m = resumo(a, banco); return [a.nome, a.email, a.itens, a.media, a.tempo, ...mats.map((d) => m.get(d)), a.ultimaEm]; })];
  const u = URL.createObjectURL(new Blob(['\ufeff' + linhas.map((l) => l.map(celula).join(';')).join('\n')], { type: 'text/csv' }));
  const el = Object.assign(document.createElement('a'), { href: u, download: 'uc03-acompanhamento.csv' });
  el.click();
  URL.revokeObjectURL(u);
}
