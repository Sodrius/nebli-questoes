import { useEffect, useState } from 'react';
import { usar } from '../App.jsx';
import { garantirRespostas } from '../dados.js';
import * as B from '../nucleo/baixar.js';
import * as P from '../nucleo/progresso.js';

// Tudo o que dá para levar embora. Cada arquivo é montado aqui no navegador:
// os de leitura abrem em qualquer computador e imprimem em PDF pelo próprio navegador;
// os de dados servem para reaproveitar o conteúdo em outro programa.
export default function Baixar() {
  const { banco, prog, provas, casosProva, pedirProvas, usuario } = usar();
  const [comMinhas, setComMinhas] = useState(true);
  const [comGabarito, setComGabarito] = useState(true);
  const [feito, setFeito] = useState('');
  const [ocupado, setOcupado] = useState('');

  useEffect(() => { if (!provas) pedirProvas(); }, [provas, pedirProvas]);

  const quando = P.hoje();
  const quem = (usuario?.nome || 'estudante').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const acervo = { questoes: provas || [], casos: casosProva || {} };

  async function gerar(qual, fn, nome, tipo) {
    setOcupado(qual); setFeito('');
    try {
      await garantirRespostas();
      const conteudo = await fn();
      B.salvar(nome, conteudo, tipo);
      setFeito(nome);
    } catch (e) {
      setFeito(`Não consegui gerar: ${e.message}`);
    }
    setOcupado('');
  }

  const cartoes = [
    {
      id: 'provas',
      titulo: 'Provas antigas da UC03',
      texto: `${(provas || []).length} questões das provas da disciplina, com o gabarito oficial, agrupadas por ano e por prova. Abre no navegador e imprime em PDF.`,
      espera: !provas,
      acao: () => gerar('provas', async () => B.provasEmHTML(acervo, { prog, comRespostas: comMinhas }),
        `nebli-provas-uc03${comMinhas ? '-com-minhas-respostas' : ''}-${quando}.html`),
    },
    {
      id: 'autorais',
      titulo: 'Questões autorais',
      texto: `${banco.aulas.reduce((s, a) => s + a.questoes.length, 0)} casos e ${banco.itens.length} perguntas escritas para o site, com critérios de correção, resposta esperada e comentário.`,
      acao: () => gerar('autorais', async () => B.autoraisEmHTML(banco, { prog, comRespostas: comMinhas, comGabarito }),
        `nebli-questoes-autorais${comGabarito ? '' : '-sem-gabarito'}-${quando}.html`),
    },
    {
      id: 'minhas',
      titulo: 'Só as minhas respostas',
      texto: 'Tudo o que você escreveu, na ordem em que escreveu, com a nota de cada uma. Serve de caderno de estudo e de registro do que já fez.',
      acao: () => gerar('minhas', async () => B.minhasRespostasEmHTML(banco, acervo, prog, usuario),
        `nebli-minhas-respostas-${quem}-${quando}.html`),
    },
    {
      id: 'tudo',
      titulo: 'Tudo da plataforma, em dados',
      texto: 'O banco inteiro num arquivo só: aulas, casos, perguntas, critérios, comentários e o acervo de provas. Formato JSON, para reaproveitar em outro programa.',
      acao: () => gerar('tudo', () => B.tudoEmJSON(banco, acervo), `nebli-banco-completo-${quando}.json`, 'application/json'),
    },
    {
      id: 'progresso',
      titulo: 'O meu progresso, em dados',
      texto: 'Notas, tentativas, revisões, anotações e grifos. É o arquivo que a tela de Ajustes importa de volta, em outro aparelho ou em outra conta.',
      acao: () => gerar('progresso', async () => P.exportar(prog, usuario), `nebli-progresso-${quem}-${quando}.json`, 'application/json'),
    },
  ];

  return (
    <>
      <section className="hero curto"><div className="dentro">
        <h1>Baixar o material</h1>
        <p className="sub">O conteúdo é seu para levar. Cada arquivo é gerado no seu próprio aparelho, na hora.</p>
      </div></section>

      <section className="faixa"><div className="dentro">
        <div className="cartao plano escolhas-baixar">
          <label><input type="checkbox" checked={comMinhas} onChange={(e) => setComMinhas(e.target.checked)} /> Incluir as respostas que eu escrevi</label>
          <label><input type="checkbox" checked={comGabarito} onChange={(e) => setComGabarito(e.target.checked)} /> Incluir gabarito e critérios nas questões autorais</label>
        </div>

        <div className="grade g-auto" style={{ marginTop: 22 }}>
          {cartoes.map((c) => (
            <div key={c.id} className="cartao">
              <h3 style={{ fontSize: 19 }}>{c.titulo}</h3>
              <p style={{ color: 'var(--tinta-3)', fontSize: 14, margin: '8px 0 16px' }}>{c.texto}</p>
              <button className="bt cheio" onClick={c.acao} disabled={!!ocupado || c.espera}>
                {ocupado === c.id ? 'Montando o arquivo…' : c.espera ? 'Carregando o acervo…' : 'Baixar'}
              </button>
            </div>
          ))}
        </div>

        {feito && <div className="cartao plano" style={{ marginTop: 18 }}>{feito.startsWith('Não consegui') ? feito : `Pronto: ${feito} foi para a sua pasta de downloads.`}</div>}

        <div className="cartao plano" style={{ marginTop: 22 }}>
          <h3 style={{ fontSize: 16 }}>Código aberto</h3>
          <p style={{ color: 'var(--tinta-3)', fontSize: 14, marginTop: 6 }}>
            O site e o conteúdo autoral estão no GitHub, livres para outras turmas reaproveitarem:{' '}
            <a href="https://github.com/Sodrius/nebli-questoes" target="_blank" rel="noreferrer">github.com/Sodrius/nebli-questoes</a>.
            As provas da disciplina são reproduzidas aqui para estudo e pertencem a quem as escreveu.
          </p>
        </div>
      </div></section>
    </>
  );
}
