// Prova do app num emulador de Android TV já ligado: node android/teste/app.js <apk de debug>
// Usa a página deste repositório, com o broker trocado por um endereço morto, para não mexer na sala de verdade.
const fs = require('fs'), http = require('http'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process'), { _android, chromium } = require('playwright');
const RAIZ = path.join(__dirname, '../..'), PORTA = 8099, APP = 'br.com.vmalab.karaoke', BROKER = 'wss://broker.emqx.io:8084/mqtt';
const FOTOS = path.join(RAIZ, 'android/build/fotos'); fs.mkdirSync(FOTOS, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 5e7 });
const espera = ms => new Promise(r => setTimeout(r, ms));
async function ate(oque, f, prazo = 30000) {
  const fim = Date.now() + prazo; let ultimo;
  for (;;) { try { ultimo = await f(); if (ultimo) { console.log('ok: ' + oque); return ultimo; } } catch (e) { ultimo = e.message; } if (Date.now() > fim) throw new Error(`não aconteceu: ${oque} (último: ${ultimo})`); await espera(300); }
}
const servidor = http.createServer((q, r) => {
  if (q.url.split('?')[0] !== '/karaoke') { r.writeHead(404); return r.end(); }
  const html = fs.readFileSync(path.join(RAIZ, 'karaoke.html'), 'utf8'); assert(html.includes(BROKER), 'endereço do broker mudou');
  r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html.replaceAll(BROKER, 'ws://127.0.0.1:1'));
});
const liga = () => new Promise(r => servidor.listen(PORTA, r)), desliga = () => new Promise(r => { servidor.close(r); servidor.closeAllConnections(); });
const tecla = async (...t) => { for (const x of t) { adb('shell', 'input', 'keyevent', x); await espera(250); } };
const foto = nome => fs.writeFileSync(path.join(FOTOS, nome + '.png'), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7 }));
const abrir = () => adb('shell', 'am', 'start', '-W', '-n', APP + '/.MainActivity', '--es', 'endereco', `http://localhost:${PORTA}/karaoke`);
const naFrente = () => /(topResumedActivity|mResumedActivity|ResumedActivity).*br\.com\.vmalab\.karaoke/.test(adb('shell', 'dumpsys', 'activity', 'activities'));
const textoNaTela = () => { adb('shell', 'uiautomator', 'dump', '/sdcard/tela.xml'); return adb('shell', 'cat', '/sdcard/tela.xml'); };

(async () => {
  // a Play Store do emulador se atualiza sozinha ao ligar, junto com o Google Play Services, e o Android encerra
  // os apps que dependem dele no meio da prova
  adb('shell', 'pm', 'disable-user', '--user', '0', 'com.android.vending');
  // logo depois de ligar, o emulador derruba a conexão e reinicia serviços; começa quando ficar 20 s sem cair
  const inicio = Date.now(); let firme = Date.now();
  while (Date.now() - firme < 20000) {
    try { adb('shell', 'true'); } catch { console.log('a conexão com o emulador caiu aos', Math.round((Date.now() - inicio) / 1000), 's'); firme = Date.now(); }
    assert(Date.now() - inicio < 180000, 'o emulador não ficou estável'); await espera(500);
  }
  try { adb('shell', 'am', 'wait-for-broadcast-idle'); } catch {}
  adb('logcat', '-b', 'all', '-c'); adb('install', '-r', process.argv[2]); adb('reverse', `tcp:${PORTA}`, `tcp:${PORTA}`);
  const [tv] = await _android.devices(); assert(tv, 'nenhum emulador ligado');
  const abrirPagina = async () => {
    const v = await tv.webView({ pkg: APP }), pg = await v.page();
    await pg.waitForFunction(() => typeof voltar === 'function' && document.readyState === 'complete'); return pg;
  };
  // fecha de vez e abre de novo; espera a página antiga sumir para não se ligar a ela
  const reabrir = async () => {
    adb('shell', 'am', 'force-stop', APP);
    await ate('o app fechou por inteiro', () => !tv.webViews().some(v => v.pkg() === APP)); abrir(); return abrirPagina();
  };
  const focado = pg => pg.evaluate(() => document.activeElement.id);

  // sem internet: avisa, e entra sozinho quando ela volta
  abrir(); await ate('sem conexão, a TV avisa', () => textoNaTela().includes('Sem conexão')); foto('1-sem-conexao');
  await liga(); let pg = await abrirPagina(); console.log('ok: a página abre sozinha quando a conexão volta');
  console.log('navegador:', await pg.evaluate(() => navigator.userAgent.match(/Chrome\/\S+/)[0]), 'tela:', await pg.evaluate(() => `${innerWidth}x${innerHeight}`));

  // senha pelo teclado da TV, e daí só com o controle remoto
  await pg.focus('#pin'); adb('shell', 'input', 'text', '1234'); await tecla('KEYCODE_ENTER');
  await ate('a senha entra pelo teclado', () => pg.evaluate(() => !document.body.classList.contains('trancado')));
  await espera(1500); foto('2-parado');
  assert(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1), 'a tela não cabe na TV');
  const visitados = new Set(); for (const t of ['DPAD_DOWN', 'DPAD_RIGHT', 'DPAD_RIGHT', 'DPAD_UP', 'DPAD_LEFT']) { await tecla('KEYCODE_' + t); visitados.add(await focado(pg)); }
  assert(visitados.size >= 3, 'as setas não andam: ' + [...visitados]); console.log('ok: as setas andam:', [...visitados].join(', '));
  await pg.focus('#palco'); await tecla('KEYCODE_DPAD_CENTER'); await ate('OK aperta o botão', () => pg.evaluate(() => !document.body.classList.contains('palco'))); foto('3-musicas');

  // voltar: primeiro fecha o painel; depois pede confirmação
  await tecla('KEYCODE_BACK'); await ate('Voltar fecha o painel de músicas', () => pg.evaluate(() => document.body.classList.contains('palco'))); assert(naFrente());
  await tecla('KEYCODE_BACK'); await espera(3000); assert(naFrente(), 'um Voltar só fechou o app'); console.log('ok: um Voltar só não sai');

  // teclas de mídia chegam à página
  await pg.evaluate(() => { window.teclas = []; addEventListener('keydown', e => teclas.push(e.key), true); });
  await tecla('KEYCODE_MEDIA_PLAY_PAUSE', 'KEYCODE_MEDIA_NEXT'); await ate('teclas de mídia chegam à página', () => pg.evaluate(() => teclas.includes('MediaPlayPause') && teclas.includes('MediaTrackNext')));

  // a página não sai do karaokê
  await pg.evaluate(() => { location.href = 'https://example.com/'; }); await espera(1500); assert((await pg.evaluate(() => location.pathname)) === '/karaoke'); console.log('ok: não navega para fora');

  // microfone: a TV pergunta, e só depois do sim ele liga
  pg = await reabrir(); // do zero: o teste ficaria esperando a navegação barrada
  if (await pg.evaluate(() => document.body.classList.contains('trancado'))) { await pg.focus('#pin'); adb('shell', 'input', 'text', '1234'); await tecla('KEYCODE_ENTER'); }
  await pg.focus('#mic'); await tecla('KEYCODE_DPAD_CENTER');
  await ate('o Android pergunta do microfone', () => /permissioncontroller|packageinstaller/.test(textoNaTela())); foto('4-microfone');
  assert(await pg.evaluate(() => !analyser), 'microfone ligou sem permissão');
  const botao = /resource-id="[^"]*permission_allow[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(textoNaTela()); assert(botao, 'botão de permitir não encontrado');
  adb('shell', 'input', 'tap', String((+botao[1] + +botao[3]) >> 1), String((+botao[2] + +botao[4]) >> 1));
  await ate('com o sim, o microfone liga', () => pg.evaluate(() => !!analyser));

  // a fila sobrevive a fechar e abrir o app
  await pg.evaluate(() => { const [ids, musica] = Object.values(catalogo)[0][0], outras = ids.split(' '); fila.push({ id: outras[0], outras, titulo: musica, cantor: 'Ana', n: 1 }); desenhar(); });
  await tecla('KEYCODE_BACK'); if (naFrente()) { adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); await espera(300); adb('shell', 'input', 'keyevent', 'KEYCODE_BACK'); }
  await ate('dois Voltar saem do app', () => !naFrente(), 8000); foto('5-saiu');
  pg = await reabrir(); assert.strictEqual(await pg.evaluate(() => fila.length), 1); console.log('ok: a fila continua depois de abrir de novo');

  // só informação, porque o YouTube pode recusar um servidor: um vídeo da base tocando de verdade, aqui e num Chrome comum.
  // Se nenhum dos dois toca, o motivo não é o app
  const verVideo = pg => pg.evaluate(async () => {
    const erros = []; player.addEventListener('onError', e => erros.push(e.data));
    const [ids, titulo] = Object.values(catalogo)[0][0], outras = ids.split(' ');
    tocar({ id: outras[0], outras, titulo, cantor: 'Ana' }); largar?.();
    for (let i = 0; i < 40 && !(player.getPlayerState() === 1 && player.getCurrentTime() > 1); i++) await new Promise(r => setTimeout(r, 1000));
    return JSON.stringify({ tocou: player.getCurrentTime() > 1, estado: player.getPlayerState(), tempo: player.getCurrentTime(), erros });
  });
  try {
    const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] }), c = await b.newPage();
    await c.goto(`http://localhost:${PORTA}/karaoke`); await c.fill('#pin', '1234'); await c.click('#senha button'); await c.waitForFunction(() => pronto, null, { timeout: 20000 });
    console.log('informação, vídeo real no Chrome comum:', await verVideo(c)); await b.close();
  } catch (e) { console.log('informação, vídeo real no Chrome comum: não deu para ver:', e.message.split('\n')[0]); }
  try {
    await pg.focus('#pin'); adb('shell', 'input', 'text', '1234'); await tecla('KEYCODE_ENTER'); await pg.waitForFunction(() => pronto, null, { timeout: 20000 });
    console.log('informação, vídeo real no app:', await verVideo(pg)); foto('6-video');
  } catch (e) { console.log('informação, vídeo real no app: não deu para ver:', e.message.split('\n')[0]); }
  const quebras = adb('logcat', '-d', '-b', 'crash'); assert(!quebras.includes(APP), 'o app quebrou durante a prova:\n' + quebras.slice(0, 3000)); console.log('ok: o app não quebrou nenhuma vez');
  await tv.close(); await desliga();
})().then(() => { console.log('tudo certo'); process.exit(0); }, e => { try { foto('falha'); } catch {} console.error('FALHOU:', e.message); process.exit(1); });
