// Monta uma "festa" isolada para cada teste: servidor das páginas, broker MQTT e YouTube falsos.
// Nada sai para a internet: pedido a endereço desconhecido é cortado.
const fs = require('fs'), http = require('http'), path = require('path');
const base = require('@playwright/test');
const { Aedes } = require('aedes');
const { WebSocketServer, createWebSocketStream } = require('ws');

const RAIZ = path.join(__dirname, '..');
const PAGINAS = { '/karaoke': 'karaoke.html', '/karaokefila': 'karaokefila.html' };
const BROKER = 'wss://broker.emqx.io:8084/mqtt';
const lib = p => fs.readFileSync(path.join(RAIZ, 'node_modules', p), 'utf8');
const MQTT = lib('mqtt/dist/mqtt.min.js'), QR = lib('qrcodejs/qrcode.min.js');

// player falso: guarda o que mandaram tocar e deixa o teste simular fim e erro do vídeo
const PLAYER = `window.YT={PlayerState:{ENDED:0,PLAYING:1,PAUSED:2},Player:function(id,o){
  const p=window.ytFalso=this;p.tocados=[];p.estado=-1;
  const muda=e=>{p.estado=e;o.events.onStateChange({data:e})};
  p.loadVideoById=v=>{p.tocados.push(v);muda(1)};
  p.stopVideo=()=>{p.estado=5};p.pauseVideo=()=>{if(p.estado!==2)muda(2)};p.playVideo=()=>muda(1);p.volume=100;p.setVolume=v=>{p.volume=v};p.getVolume=()=>p.volume;p.getPlayerState=()=>p.estado;
  p.acabar=()=>muda(0);p.falhar=n=>o.events.onError({data:n});
  setTimeout(()=>o.events.onReady(),0);
}};onYouTubeIframeAPIReady();`;

// arquivos do app instalável; sem eles no site, a página tem de funcionar igual
const ARQUIVOS = { '/karaokefila.webmanifest': 'application/manifest+json', '/karaokefila-sw.js': 'text/javascript', '/karaokefila-192.png': 'image/png', '/karaokefila-512.png': 'image/png' };
async function montar(browser, testeInterno) {
  const aedes = await Aedes.createBroker(), mensagens = [], erros = [], buscas = [];
  aedes.on('publish', (p, cliente) => { if (cliente) mensagens.push({ topico: p.topic, texto: p.payload.toString() }); });
  let instalavel = false, siteFora = false;
  const servidor = http.createServer((req, res) => {
    if (siteFora) return req.destroy();
    const extra = req.url.split('?')[0];
    if (instalavel && ARQUIVOS[extra]) { res.writeHead(200, { 'content-type': ARQUIVOS[extra], 'cache-control': 'no-store' }); return res.end(fs.readFileSync(path.join(RAIZ, extra))); }
    const arq = PAGINAS[req.url.split('?')[0]];
    if (!arq) { res.writeHead(404); return res.end(); }
    let html = fs.readFileSync(path.join(RAIZ, arq), 'utf8');
    // os testes rodam no modo de verdade, com sala e PIN sorteados; interno.spec.js testa o modo de teste
    html = html.replace(/const TESTE_INTERNO=(true|false);/, `const TESTE_INTERNO=${testeInterno};`);
    if (!html.includes(BROKER)) throw new Error('endereço do broker mudou em ' + arq + '; atualize testes/base.js');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html.replaceAll(BROKER, `ws://localhost:${servidor.address().port}`));
  });
  const wss = new WebSocketServer({ server: servidor });
  let foraDoAr = false;
  wss.on('connection', (s, req) => { if (foraDoAr) return s.terminate(); const f = createWebSocketStream(s); f.on('error', () => {}); aedes.handle(f, req); });
  await new Promise(r => servidor.listen(0, r));
  const origem = `http://localhost:${servidor.address().port}`;

  const festa = {
    aedes, mensagens, erros, buscas, origem,
    // o que o YouTube responde sobre cada vídeo: título, código de erro ou 'fora do ar'
    videos: {}, conferidos: [],
    // resposta da busca do YouTube; o teste pode trocar
    respostaBusca: { items: [{ id: { videoId: 'busca000001' }, snippet: { title: 'Música Achada &amp; Cia (Karaokê)', thumbnails: { default: { url: 'https://i.ytimg.com/x.jpg' } } } }] },
    contexto: opcoes => browser.newContext({ permissions: ['microphone'], ...opcoes }),
    async pagina(ctx, url) {
      const pg = await ctx.newPage();
      await pg.route('**/*', r => {
        const u = r.request().url(), js = body => r.fulfill({ contentType: 'application/javascript', body });
        if (u.startsWith(origem)) return r.continue();
        if (u.includes('/mqtt.min.js')) return js(MQTT);
        if (u.includes('/qrcode.min.js')) return js(QR);
        if (u.includes('youtube.com/iframe_api')) return js(PLAYER);
        if (u.includes('googleapis.com/youtube/v3/search')) { buscas.push(u); return r.fulfill({ json: festa.respostaBusca, headers: { 'access-control-allow-origin': '*' } }); }
        if (u.startsWith('https://www.youtube.com/oembed')) {
          const id = new URL(new URL(u).searchParams.get('url')).searchParams.get('v'), v = festa.videos[id] ?? 400;
          festa.conferidos.push(id);
          if (v === 'fora do ar') return r.abort();
          return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, ...(typeof v === 'number' ? { status: v, body: 'erro' } : { json: { title: v } }) });
        }
        if (u.startsWith('https://i.ytimg.com/')) return r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#357"/></svg>' });
        return r.abort();
      });
      pg.on('pageerror', e => erros.push(`${url}: ${e.message}`));
      await pg.goto(origem + url);
      return pg;
    },
    // abre a TV já destrancada e conectada; sem contexto, é como um navegador novo
    async tv({ ctx, guardado, palco } = {}) {
      ctx ??= await festa.contexto({ viewport: { width: 1366, height: 768 } });
      if (guardado) await ctx.addInitScript(g => { if (!localStorage.getItem('sala')) for (const k in g) localStorage.setItem(k, JSON.stringify(g[k])); }, guardado);
      const pg = await festa.pagina(ctx, '/karaoke');
      await pg.fill('#pin', '1234'); await pg.click('#senha button');
      await base.expect(pg.locator('#ligacao')).toHaveText('Recebendo pedidos ✓');
      // a TV abre no palco; quem não testa o palco abre o painel de músicas, como uma pessoa faria
      if (!palco && await pg.evaluate(() => document.body.classList.contains('palco'))) await pg.click('#palco');
      return pg;
    },
    // broker fora do ar (true) e de volta (false); quem estava conectado cai
    queda(sim) { foraDoAr = sim; if (sim) for (const c of wss.clients) c.terminate(); },
    // publica (ou não) os arquivos do app instalável, e derruba o site inteiro
    instalavel(sim) { instalavel = sim; }, siteFora(sim) { siteFora = sim; festa.queda(sim); if (sim) servidor.closeAllConnections(); },
    sala: tv => tv.evaluate(() => sala),
    async celular(codigo, nome) {
      const ctx = await festa.contexto({ viewport: { width: 390, height: 760 }, hasTouch: true });
      const pg = await festa.pagina(ctx, '/karaokefila' + (codigo ? '#' + codigo : ''));
      if (nome) { await base.expect(pg.locator('#lista li').first()).toBeVisible(); await pg.fill('#nome', nome); }
      return pg;
    },
    async fechar() {
      await Promise.all(browser.contexts().map(c => c.close()));
      for (const c of wss.clients) c.terminate();
      await new Promise(r => aedes.close(r)); servidor.closeAllConnections(); await new Promise(r => servidor.close(r));
    },
  };
  return festa;
}

exports.MQTT = MQTT;
exports.expect = base.expect;
exports.test = base.test.extend({
  testeInterno: [false, { option: true }],
  festa: async ({ browser, testeInterno }, use) => {
    const festa = await montar(browser, testeInterno);
    await use(festa);
    await festa.fechar();
    base.expect(festa.erros, 'erros de JavaScript nas páginas').toEqual([]);
  },
});
