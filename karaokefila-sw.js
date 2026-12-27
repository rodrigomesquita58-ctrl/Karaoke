// Deixa a página de pedidos abrir sem internet. Cuida só de /karaokefila e da biblioteca de conexão;
// o resto do site passa direto. A página vem sempre da rede quando há rede, então publicar uma versão nova já vale.
const COFRE = 'karaokefila-1', PAGINA = '/karaokefila';
const BIBLIOTECA = 'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js';
const guardar = async (chave, resposta) => { if (resposta.ok) await (await caches.open(COFRE)).put(chave, resposta.clone()); return resposta; };

addEventListener('install', e => {
  skipWaiting();
  e.waitUntil(Promise.all([PAGINA, BIBLIOTECA].map(async u => guardar(u, await fetch(u))).map(p => p.catch(() => {}))));
});
addEventListener('activate', e => e.waitUntil((async () => {
  for (const c of await caches.keys()) if (c.startsWith('karaokefila-') && c !== COFRE) await caches.delete(c);
})()));

async function pagina(pedido) {
  const guardada = await caches.match(PAGINA);
  try {
    // rede lenta: depois de 5 segundos abre a cópia guardada
    const r = await (guardada ? Promise.race([fetch(pedido), new Promise((_, nao) => setTimeout(nao, 5000))]) : fetch(pedido));
    if (r.status >= 500 && guardada) return guardada;
    return await guardar(PAGINA, r);
  } catch (x) {
    if (guardada) return guardada;
    throw x;
  }
}
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.mode === 'navigate' && u.origin === location.origin && u.pathname.replace(/\/$/, '') === PAGINA) e.respondWith(pagina(e.request));
  else if (e.request.url === BIBLIOTECA) e.respondWith(caches.match(BIBLIOTECA).then(r => r || fetch(BIBLIOTECA).then(x => guardar(BIBLIOTECA, x))));
});
