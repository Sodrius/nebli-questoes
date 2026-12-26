// Faz o site abrir e funcionar sem internet.
// Guarda o essencial (página, código, banco de questões) e serve do cache quando a rede falta.
const VERSAO = 'nebli-v2';
const ESSENCIAL = ['/', '/index.html', '/banco.json', '/provas.json', '/deck.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    await Promise.allSettled(ESSENCIAL.map((u) => c.add(u)));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;   // turma precisa de rede de verdade

  // arquivos com hash no nome e figuras: cache primeiro, são imutáveis
  const imutavel = url.pathname.startsWith('/assets/') || url.pathname.startsWith('/provas-img-v2/');
  if (imutavel) {
    e.respondWith((async () => {
      const achado = await caches.match(req);
      if (achado) return achado;
      const resp = await fetch(req);
      if (resp.ok) (await caches.open(VERSAO)).put(req, resp.clone());
      return resp;
    })());
    return;
  }

  // página e dados: rede primeiro, cache como rede reserva
  e.respondWith((async () => {
    try {
      const resp = await fetch(req);
      if (resp.ok) (await caches.open(VERSAO)).put(req, resp.clone());
      return resp;
    } catch (erro) {
      const achado = await caches.match(req) || await caches.match('/index.html');
      if (achado) return achado;
      throw erro;
    }
  })());
});

// guarda tudo o que o site precisa para rodar sem rede, a pedido da página
self.addEventListener('message', (e) => {
  if (e.data?.tipo !== 'guardar-tudo') return;
  e.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    await Promise.allSettled((e.data.urls || []).map((u) => c.add(u)));
    const clientes = await self.clients.matchAll();
    clientes.forEach((cl) => cl.postMessage({ tipo: 'guardado' }));
  })());
});
