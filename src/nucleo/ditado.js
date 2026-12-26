// Ditado com dois motores, para funcionar em qualquer aparelho.
//  1. navegador: o reconhecimento de fala do Chrome, Edge ou Safari. Escreve enquanto a pessoa fala.
//  2. aparelho : grava e transcreve aqui mesmo, sem mandar a voz para fora. Serve onde o 1 não existe
//     ou falha (Firefox, site aberto dentro de outro app, sem internet depois do primeiro uso).
const CHAVE = 'nebli-ditado';
const API = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const celular = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export const temNavegador = Boolean(API);
export const temAparelho = typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined' && typeof Worker !== 'undefined';

export function motorPreferido() {
  try { const m = localStorage.getItem(CHAVE); if (m === 'aparelho' && temAparelho) return m; if (m === 'navegador' && temNavegador) return m; } catch { /* segue o padrão */ }
  return temNavegador ? 'navegador' : temAparelho ? 'aparelho' : null;
}
export function preferirMotor(m) { try { localStorage.setItem(CHAVE, m); } catch { /* vale só agora */ } }
export function modeloBaixado() { try { return localStorage.getItem(CHAVE + '-modelo') === 'sim'; } catch { return false; } }

/* ---------------- texto ---------------- */

const FALADOS = [
  [/\s*\bnovo parágrafo\b[.,]?\s*/gi, '\n\n'], [/\s*\bnova linha\b[.,]?\s*/gi, '\n'],
  [/\s*\bponto de interrogação\b/gi, '?'], [/\s*\bponto e vírgula\b/gi, ';'],
  [/\s*\bponto final\b[.]?/gi, '.'], [/\s*\bdois pontos\b/gi, ':'], [/\s*\bvírgula\b,?/gi, ','],
  [/\s*\babre parênteses\b\s*/gi, ' ('], [/\s*\bfecha parênteses\b/gi, ')'],
];

// Junta a fala ao que já estava escrito, com pontuação falada, espaço e maiúscula no lugar.
export function juntarFala(antes, fala) {
  let t = ' ' + fala.trim();
  FALADOS.forEach(([de, para]) => { t = t.replace(de, para); });
  t = t.replace(/^ +/, '');
  if (!t) return antes;
  const base = antes || '';
  const comeco = !base.trim() || /[.?!]\s*$|\n\s*$/.test(base);
  if (comeco) t = t.replace(/^(\s*)(\p{Ll})/u, (_, e, l) => e + l.toUpperCase());
  t = t.replace(/([.?!]\s+|\n)(\p{Ll})/gu, (_, e, l) => e + l.toUpperCase());
  const cola = !base || /\s$/.test(base) || /^[\s.,;:?!)]/.test(t) ? '' : ' ';
  return base + cola + t;
}

// O transcritor do aparelho erra o som de termos técnicos ("custica", "perecogênico"). Só troca a palavra que não
// existe nas nossas questões por uma que tem as mesmas consoantes, na mesma ordem. Trocar por palavra apenas
// parecida seria pior: "adsorção" viraria "absorção" e a resposta da pessoa mudaria de sentido.
let sons = null, conhecidas = null;
const semAcento = (w) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const som = (k) => k.replace(/h/g, '').replace(/ss|sc(?=[ei])|c(?=[ei])|z/g, 's').replace(/(.)\1/g, '$1').replace(/y/g, 'i');
const esqueleto = (k) => som(k).replace(/[aeiou]/g, '');
const CERTAS = new Set(['precessao', 'topicos', 'topicas', 'topica', 'mediadas', 'medidores', 'passariam', 'levariam', 'chegariam',
  'falaram', 'contado', 'sentado', 'mercado', 'girando', 'passiveis', 'cervico', 'constricao', 'ressaltado', 'glicana', 'deferencia']);   // existem e são vizinhas de outras
function umaVogal(a, b) {
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let f = 0; while (f < a.length - i && f < b.length - i && a[a.length - 1 - f] === b[b.length - 1 - f]) f++;
  return Math.max(a.length, b.length) - i - f <= 1;
}

function montarVocabulario(banco) {
  sons = new Map(); conhecidas = new Set();
  const conta = new Map();
  banco.itens.forEach((i) => `${i.pergunta} ${i.comentario} ${i.modelo || ''}`.match(/\p{L}{7,}/gu)?.forEach((w) => {
    const k = semAcento(w), v = conta.get(k);
    if (v) v.n++; else conta.set(k, { k, palavra: w.toLowerCase(), n: 1 });
  }));
  for (const d of conta.values()) {
    conhecidas.add(d.k);
    const e = esqueleto(d.k);
    if (d.n >= 3 && e.length >= 4) sons.set(e, [...(sons.get(e) || []), d]);
  }
}
export function corrigirTermos(texto, banco) {
  if (!banco) return texto;
  if (!sons) montarVocabulario(banco);
  return texto.replace(/\p{L}{7,}/gu, (w) => {
    const k = semAcento(w);
    if (conhecidas.has(k) || CERTAS.has(k)) return w;
    const perto = (sons.get(esqueleto(k)) || []).filter((d) => d.k.slice(-2) === k.slice(-2)   // plural e gênero ficam
      && umaVogal(som(k), som(d.k))
      && !(/^i?pe/.test(som(k)) && /^ipo/.test(som(d.k)))                                       // hiper nunca vira hipo
      && !(/^[aeiou]/.test(k) && !/^[aeiou]/.test(d.k)));                                     // "acelular" não vira "celular"
    if (perto.length !== 1) return w;
    const novo = perto[0].palavra;
    return w[0] === w[0].toUpperCase() ? novo[0].toUpperCase() + novo.slice(1) : novo;
  });
}

/* ---------------- motor 1: navegador ---------------- */

export function ouvirNavegador({ aoTexto, aoParcial, aoErro, aoFim }) {
  let querendo = true, rec = null, seguidas = 0, inicio = 0;
  function abrir() {
    rec = new API();
    rec.lang = 'pt-BR';
    rec.continuous = !celular;          // no celular o modo contínuo repete frases; uma por vez e reabre
    rec.interimResults = true;
    let entregue = 0;                   // quantos resultados finais desta escuta já foram para o texto
    let pendente = '';
    rec.onresult = (ev) => {
      seguidas = 0;
      pendente = '';
      let fechado = '';
      for (let i = entregue; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) { entregue = i + 1; fechado += t; } else pendente += t;
      }
      if (fechado.trim()) aoTexto(fechado);
      aoParcial(pendente);
    };
    rec.onerror = (ev) => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;   // silêncio: reabre no onend
      querendo = false;
      aoErro(ev.error === 'not-allowed' ? 'permissao' : ev.error === 'audio-capture' ? 'microfone' : 'servico');
    };
    rec.onend = () => {
      if (pendente.trim()) { aoTexto(pendente); pendente = ''; }        // o Safari às vezes fecha sem marcar o final
      aoParcial('');
      // o navegador encerra sozinho depois de uma pausa; quem para é a pessoa
      seguidas = Date.now() - inicio < 1000 ? seguidas + 1 : 0;
      if (querendo && seguidas < 4) { setTimeout(() => { if (querendo) tentar(); else aoFim(); }, 150); return; }
      if (querendo) { querendo = false; aoErro('servico'); }
      aoFim();
    };
    inicio = Date.now();
    rec.start();
  }
  function tentar() { try { abrir(); } catch { querendo = false; aoErro('servico'); aoFim(); } }
  tentar();
  return () => { querendo = false; try { rec?.stop(); } catch { aoFim(); } };
}

/* ---------------- motor 2: neste aparelho ---------------- */

let operario = null;
let pedidos = 0;

function transcrever(audio, aoProgresso) {
  if (!operario) operario = new Worker(new URL('./transcritor.js', import.meta.url), { type: 'module' });
  const id = ++pedidos;
  const w = operario;
  return new Promise((ok, falha) => {
    const limpar = () => { w.removeEventListener('message', ouve); w.removeEventListener('error', quebrou); };
    const quebrou = () => { limpar(); operario = null; w.terminate(); falha(new Error('transcritor')); };
    function ouve({ data }) {
      if (data.tipo === 'baixando') aoProgresso(data.porcento);
      if (data.id !== id) return;
      if (data.tipo === 'texto') { limpar(); try { localStorage.setItem(CHAVE + '-modelo', 'sim'); } catch { /* só não lembra */ } ok(data.texto); }
      if (data.tipo === 'erro') quebrou();
    }
    w.addEventListener('message', ouve);
    w.addEventListener('error', quebrou);
    w.postMessage({ id, audio }, [audio.buffer]);
  });
}

// O transcritor espera um canal a 16 mil amostras por segundo.
async function prepararAudio(blob) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try {
    const som = await ctx.decodeAudioData(await blob.arrayBuffer());
    const fora = new OfflineAudioContext(1, Math.max(1, Math.ceil(som.duration * 16000)), 16000);
    const fonte = fora.createBufferSource();
    fonte.buffer = som; fonte.connect(fora.destination); fonte.start();
    return (await fora.startRendering()).getChannelData(0).slice();
  } finally { ctx.close(); }
}

export async function gravarAparelho({ aoTexto, aoEstado, aoErro, aoFim }) {
  let fluxo;
  try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } }); }
  catch (e) { aoErro(e.name === 'NotAllowedError' ? 'permissao' : 'microfone'); aoFim(); return () => {}; }
  const partes = [];
  const grav = new MediaRecorder(fluxo);
  grav.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  grav.onstop = async () => {
    fluxo.getTracks().forEach((t) => t.stop());
    aoEstado('Escrevendo…');
    try {
      const audio = await prepararAudio(new Blob(partes, { type: grav.mimeType }));
      const volume = audio.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      if (audio.length < 4800 || volume < 0.01) aoErro('silencio');
      else { const t = await transcrever(audio, (p) => aoEstado(`Preparando o ditado… ${p}%`)); if (t.trim()) aoTexto(t); else aoErro('silencio'); }
    } catch { aoErro('aparelho'); }
    aoFim();
  };
  grav.start(1000);
  return () => { if (grav.state !== 'inactive') grav.stop(); };
}
