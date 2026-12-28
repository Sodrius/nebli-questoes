// Usar sem internet é o padrão: na primeira visita, e sempre que o banco mudar,
// o site guarda sozinho tudo o que precisa (página, código, questões e figuras).
// A pessoa não precisa pedir nada; o botão em Ajustes só força a atualização.
const MARCA = 'nebli-offline-versao';

export async function guardarTudo({ forcar = false } = {}) {
  if (!('serviceWorker' in navigator)) return { feito: false, motivo: 'navegador sem suporte' };
  const base = import.meta.env.BASE_URL;
  const banco = await fetch(`${base}banco.json`, { cache: 'force-cache' });   // o app já baixou: aproveita a cópia
  const versao = banco.headers.get('etag') || banco.headers.get('last-modified') || String(banco.headers.get('content-length'));
  if (!forcar && localStorage.getItem(MARCA) === versao) return { feito: false, motivo: 'já guardado' };

  const dados = await banco.json();
  const provas = await fetch(`${base}provas.json`).then((r) => r.json()).catch(() => null);
  const figuras = new Set();
  const colher = (x) => [...JSON.stringify(x || '').matchAll(/"([\w-]+)\.webp"/g)].forEach((m) => figuras.add(m[1] + '.webp'));
  colher(dados);
  const urls = [base, `${base}index.html`, `${base}banco.json`, `${base}respostas.json`, `${base}provas.json`, `${base}deck.json`,
    ...[...figuras].map((f) => `${base}figuras/${f}`)];
  if (provas) {
    const img = new Set([...JSON.stringify(provas).matchAll(/[\w-]+\.webp/g)].map((m) => m[0]));
    urls.push(...[...img].map((f) => `${base}provas-img-v2/${f}`));
  }
  const reg = await navigator.serviceWorker.ready;
  (reg.active || reg.waiting)?.postMessage({ tipo: 'guardar-tudo', urls });
  try { localStorage.setItem(MARCA, versao); } catch { /* sem espaço */ }
  return { feito: true, arquivos: urls.length };
}

// Chamado ao abrir o site, sem atrapalhar o carregamento.
export function guardarQuandoDer() {
  if (!('serviceWorker' in navigator) || !navigator.onLine) return;
  // só depois que a pessoa já está usando o site, para não disputar banda com a primeira tela
  const comeca = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => guardarTudo().catch(() => {}), { timeout: 15000 });
    else guardarTudo().catch(() => {});
  };
  setTimeout(comeca, 12000);
}
