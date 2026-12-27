const { test, expect } = require('./base');
const NOMES = ['Ana', 'Bia', 'Carlos Eduardo', 'Davi', 'Eva'];
const encher = tv => tv.evaluate(l => { fila = l.map(cantor => ({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo: 'Todo Mundo Menos Você (Marília Mendonça, Maiara & Maraisa)', cantor })); desenhar(); }, NOMES);
const abrir = async (festa, largura, altura) => festa.tv({ palco: true, guardado: { sala: 'wwwwww' }, ctx: await festa.contexto({ viewport: { width: largura, height: altura } }) });

for (const [largura, altura] of [[1920, 1080], [1366, 768], [1280, 720], [960, 540]]) test(`palco em ${largura}x${altura}: letra grande, três próximos à vista e nada sobre o vídeo`, async ({ festa }) => {
  const tv = await abrir(festa, largura, altura); await encher(tv);
  const medir = () => tv.evaluate(() => {
    const pequenos = [], anda = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (anda.nextNode()) {
      const el = anda.currentNode.parentElement;
      if (!anda.currentNode.data.trim() || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
      const px = parseFloat(getComputedStyle(el).fontSize); if (px < innerHeight * .022) pequenos.push(el.id + ':' + anda.currentNode.data.trim().slice(0, 20) + ' ' + px);
    }
    return { pequenos, sobra: document.documentElement.scrollHeight - innerHeight };
  });
  expect(await medir()).toEqual({ pequenos: [], sobra: 0 });
  // parado: o player sai de vista em vez de ficar coberto
  await expect(tv.locator('#player')).toBeHidden(); await expect(tv.locator('#convite')).toBeVisible();
  await tv.click('#t-tocar'); await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Ana'); await expect(tv.locator('#contagem .depois')).toContainText('Depois: Bia');
  await tv.click('#pular'); await expect(tv.locator('#agora-quem')).toHaveText('Ana'); await expect(tv.locator('#player')).toBeVisible();
  expect(await medir()).toEqual({ pequenos: [], sobra: 0 });
  // o código mais largo possível cabe numa linha, também com fonte larga: cada TV tem a sua
  for (const fonte of ['', '"DejaVu Sans", Verdana, sans-serif']) expect(await tv.evaluate(fonte => { const e = document.getElementById('sala'); e.style.fontFamily = fonte; return e.scrollWidth <= e.clientWidth && e.clientHeight < 2 * parseFloat(getComputedStyle(e).fontSize); }, fonte), fonte).toBe(true);
  // os três próximos inteiros: dentro da tela e sem corte da coluna
  expect(await tv.evaluate(() => { const c = document.getElementById('proximos').getBoundingClientRect(); return [...document.querySelectorAll('#seguir li')].slice(0, 3).map(l => { const r = l.getBoundingClientRect(); return r.height > 0 && r.bottom <= c.bottom + 1 && r.bottom <= innerHeight; }); })).toEqual([true, true, true]);
  // nada por cima do player, em 81 pontos
  expect(await tv.evaluate(() => {
    const p = document.getElementById('player'), r = p.getBoundingClientRect(), cobre = new Set();
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const e = document.elementFromPoint(r.left + r.width * i / 10, r.top + r.height * j / 10); if (e !== p && !p.contains(e)) cobre.add(e?.id || e?.className); }
    return [...cobre];
  })).toEqual([]);
});

// anda com as setas a partir do foco atual e devolve os botões e campos que nunca são alcançados
const inalcancaveis = tv => tv.evaluate(() => {
  const area = document.getElementById('ajustes').hidden ? document.body : document.getElementById('ajustes');
  const todos = [...area.querySelectorAll('button,input,summary')].filter(e => e.getClientRects().length && !e.disabled && getComputedStyle(e).visibility !== 'hidden' && (e.tagName === 'SUMMARY' || !e.closest('details:not([open])')));
  const vistos = new Set([document.activeElement]), pilha = [document.activeElement];
  while (pilha.length) {
    const de = pilha.pop();
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      de.focus(); de.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      const para = document.activeElement; if (!vistos.has(para)) { vistos.add(para); pilha.push(para); }
    }
  }
  return todos.filter(e => !vistos.has(e)).map(e => e.id || e.getAttribute('aria-label') || e.textContent);
});

test('só com as setas dá para chegar a todos os botões e campos', async ({ festa }) => {
  const tv = await abrir(festa, 1920, 1080); await encher(tv);
  expect(await inalcancaveis(tv), 'palco parado').toEqual([]);
  await tv.evaluate(() => { proxima(); largar(); });
  expect(await inalcancaveis(tv), 'palco cantando').toEqual([]);
  await tv.click('#palco'); expect(await inalcancaveis(tv), 'painel de músicas').toEqual([]);
  await tv.click('summary'); expect(await inalcancaveis(tv), 'painel com a busca aberta').toEqual([]);
  await tv.click('#config'); expect(await inalcancaveis(tv), 'configurações').toEqual([]);
});

test('festa inteira pelo controle: começar, pausar, avançar e voltar', async ({ festa }) => {
  const tv = await abrir(festa, 1366, 768), estado = () => tv.evaluate(() => ytFalso.estado); await encher(tv);
  // tecla de TV que chega só pelo número
  const numero = n => tv.evaluate(k => { const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'keyCode', { value: k }); document.activeElement.dispatchEvent(e); }, n);
  for (let i = 0; i < 8 && await tv.evaluate(() => document.activeElement.id) !== 't-tocar'; i++) await tv.keyboard.press(i % 2 ? 'ArrowLeft' : 'ArrowDown');
  await tv.keyboard.press('Enter'); await expect(tv.locator('#contagem')).toBeVisible();
  await tv.keyboard.press('Enter'); await expect.poll(estado).toBe(1);
  // depois da contagem, OK pausa e continua
  await expect(tv.locator('#t-tocar')).toBeFocused(); await tv.keyboard.press('Enter'); expect(await estado()).toBe(2);
  await expect(tv.locator('#t-tocar')).toHaveText('▶ Continuar'); await tv.keyboard.press('Enter'); expect(await estado()).toBe(1);
  await numero(19); expect(await estado()).toBe(2); await numero(19); expect(await estado()).toBe(2); await numero(415); expect(await estado()).toBe(1);
  await numero(417); await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Bia'); await tv.keyboard.press('Enter');
  await tv.click('#config'); await numero(461); await expect(tv.locator('#ajustes')).toBeHidden(); await expect(tv.locator('#config')).toBeFocused();
  await tv.click('#palco'); await expect(tv.locator('aside')).toBeVisible(); await numero(10009); await expect(tv.locator('aside')).toBeHidden();
});

test('tirar música da fila pelo controle não perde o lugar do foco', async ({ festa }) => {
  const tv = await festa.tv(); await encher(tv);
  await tv.locator('#fila button[aria-label="Tirar da fila"]').nth(2).focus(); await tv.keyboard.press('Enter');
  await expect(tv.locator('#fila li')).toHaveCount(4); await tv.keyboard.press('ArrowUp');
  expect(await tv.evaluate(() => document.activeElement.closest('#fila') !== null)).toBe(true);
});

test('do catálogo à fila em poucos toques, com a lista curta e o Ver mais', async ({ festa }) => {
  const tv = await festa.tv(); await encher(tv);
  await expect(tv.locator('#catalogo li:visible')).toHaveCount(8);
  await tv.locator('#catalogo button').first().focus();
  let toques = 0; while (toques < 40 && !await tv.evaluate(() => document.activeElement.closest('#fila'))) { await tv.keyboard.press('ArrowDown'); toques++; }
  expect(toques).toBeLessThanOrEqual(9);
  // subindo, passa pelo filtro e pelo nome mesmo com a coluna rolada
  const vistos = []; for (let i = 0; i < 16; i++) { await tv.keyboard.press('ArrowUp'); vistos.push(await tv.evaluate(() => document.activeElement.id)); }
  expect(vistos).toEqual(expect.arrayContaining(['filtro', 'proximo']));
  await tv.click('#ver-mais'); await expect(tv.locator('#catalogo li:visible')).toHaveCount(await tv.evaluate(() => catalogo.Sertanejo.length));
  await expect(tv.locator('#catalogo button').nth(8)).toBeFocused();
});

test('a escolha entre palco e painel fica guardada', async ({ festa }) => {
  const tv = await abrir(festa, 1366, 768); await expect(tv.locator('aside')).toBeHidden();
  await tv.click('#palco'); await tv.reload(); await expect(tv.locator('aside')).toBeVisible();
});
