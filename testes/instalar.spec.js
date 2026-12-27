const { test, expect, MQTT } = require('./base');
const LINK = 'https://youtu.be/dddddddddd1?si=abc';
// celular com os arquivos do app publicados; a biblioteca de conexão vem de um CDN falso, também para o service worker
async function comApp(festa, url, opcoes) {
  festa.instalavel(true);
  const ctx = await festa.contexto({ viewport: { width: 390, height: 760 }, hasTouch: true, ...opcoes });
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body: MQTT }));
  return festa.pagina(ctx, url);
}

test('o navegador aceita instalar: manifesto e ícones válidos', async ({ festa }) => {
  const cel = await comApp(festa, '/karaokefila#bcdfgh'), cdp = await cel.context().newCDPSession(cel);
  const m = await cdp.send('Page.getAppManifest');
  expect(m.errors).toEqual([]); expect(m.url).toContain('/karaokefila.webmanifest');
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.map(e => e.errorId).filter(e => e !== 'in-incognito')).toEqual([]);
  // cada ícone tem mesmo o tamanho que o manifesto diz
  for (const i of JSON.parse(m.data).icons) expect(await cel.evaluate(async s => { const b = await createImageBitmap(await (await fetch(s)).blob()); return `${b.width}x${b.height}`; }, i.src)).toBe(i.sizes);
});

test('música compartilhada do YouTube cai no campo, com título e capa, e só entra na fila com um toque', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv); festa.videos.dddddddddd1 = 'Evidências (Karaokê)';
  const cel = await comApp(festa, `/karaokefila?title=YouTube&text=${encodeURIComponent('Olha essa: ' + LINK)}#${sala}`);
  await expect(cel.locator('#video')).toContainText('Evidências (Karaokê)');
  expect(cel.url()).not.toContain('text=');
  await expect(tv.locator('#fila li')).toHaveCount(0);
  await cel.fill('#nome', 'Ana'); await cel.locator('#video button').first().click();
  await expect(tv.locator('#fila li span')).toHaveText('Ana: Evidências (Karaokê)');
});

test('compartilhado antes de entrar na sala espera o código; sem link, avisa', async ({ festa }) => {
  const sala = await festa.sala(await festa.tv()); festa.videos.dddddddddd1 = 'Evidências (Karaokê)';
  const cel = await comApp(festa, '/karaokefila?url=' + encodeURIComponent(LINK));
  await cel.fill('#codigo', sala); await cel.click('#porta button');
  await expect(cel.locator('#video')).toContainText('Evidências (Karaokê)');
  const outro = await comApp(festa, `/karaokefila?text=oi#${sala}`);
  await expect(outro.locator('#aviso')).toHaveText('Não achei um link do YouTube no que foi compartilhado.');
});

test('instalado, abre sem internet com a lista, guarda o pedido e envia quando a rede volta', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), cel = await comApp(festa, '/karaokefila#' + sala);
  await cel.fill('#nome', 'Ana'); await cel.locator('#nome').blur();
  await expect(cel.locator('#lista li').first()).toBeVisible();
  await cel.evaluate(() => { localStorage.setItem('nome', 'Ana'); return navigator.serviceWorker.ready; });
  await expect.poll(() => cel.evaluate(async () => (await (await caches.open('karaokefila-1')).keys()).length)).toBe(2);
  festa.siteFora(true);
  await cel.goto(festa.origem + '/karaokefila');
  await expect(cel.locator('#lista li').first()).toBeVisible(); await expect(cel.locator('#rede')).toBeVisible();
  await cel.locator('#lista button').first().click(); await expect(tv.locator('#fila li')).toHaveCount(0);
  festa.siteFora(false);
  await expect(cel.locator('#aviso')).toHaveText('Na fila: Evidências 🎶', { timeout: 12000 });
  await expect(tv.locator('#fila li')).toHaveCount(1);
});

test('com rede, a página publicada mais nova sempre ganha da cópia guardada', async ({ festa }) => {
  const cel = await comApp(festa, '/karaokefila#bcdfgh');
  await cel.evaluate(() => navigator.serviceWorker.ready);
  await cel.evaluate(async () => (await caches.open('karaokefila-1')).put('/karaokefila', new Response('<h1>versão velha</h1>', { headers: { 'content-type': 'text/html' } })));
  await cel.goto(festa.origem + '/karaokefila'); await expect(cel.locator('h1')).toHaveText('🎤 Pede a sua música');
  expect(await cel.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  // só cuida da página de pedidos: a da TV não passa por ele
  await cel.goto(festa.origem + '/karaoke'); expect(await cel.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
});

test('botão de instalar: aparece quando o Android oferece, e no iPhone explica o caminho', async ({ festa }) => {
  const cel = await comApp(festa, '/karaokefila#bcdfgh');
  await cel.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.pediu = true; }; dispatchEvent(e); });
  await cel.click('#instalar'); expect(await cel.evaluate(() => window.pediu)).toBe(true); await expect(cel.locator('#instalar')).toBeHidden();
  const iphone = await comApp(festa, '/karaokefila#bcdfgh', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });
  await iphone.click('#instalar'); await expect(iphone.locator('#como-instalar')).toContainText('Adicionar à Tela de Início');
});
