const { test, expect } = require('./base');
const primeira = cel => cel.locator('#lista button').first().click();

test('pedido feito sem rede fica guardado e entra uma vez só quando ela volta', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  festa.queda(true);
  await expect(cel.locator('#rede')).toBeVisible();
  await primeira(cel);
  await cel.waitForTimeout(500);
  await expect(tv.locator('#fila li')).toHaveCount(0);
  festa.queda(false);
  await expect(cel.locator('#aviso')).toHaveText('Na fila: Evidências 🎶', { timeout: 12000 });
  await expect(cel.locator('#rede')).toBeHidden();
  await expect(cel.locator('#desistir')).toBeHidden();
  await cel.evaluate(() => insistir());
  await expect(tv.locator('#fila li')).toHaveCount(1);
});

test('se só a confirmação se perde, o celular insiste e a música não entra duas vezes', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  festa.aedes.authorizeForward = (cliente, p) => p.topic.endsWith('/res') ? null : p;
  await primeira(cel);
  await expect(tv.locator('#fila li')).toHaveCount(1);
  await expect(cel.locator('#aviso')).toHaveText('Enviando...');
  festa.aedes.authorizeForward = (cliente, p) => p;
  await cel.evaluate(() => insistir());
  await expect(cel.locator('#aviso')).toHaveText('Na fila: Evidências 🎶');
  await expect(tv.locator('#fila li')).toHaveCount(1);
  expect(await cel.evaluate(() => localStorage.getItem('pendente'))).toBeNull();
});

test('pedido com a TV fechada espera, sobrevive ao recarregar do celular e entra quando ela abre', async ({ festa }) => {
  const ctx = await festa.contexto({ viewport: { width: 1366, height: 768 } });
  const tv = await festa.tv({ ctx }), sala = await festa.sala(tv), cel = await festa.celular(sala, 'Ana');
  await tv.close();
  await cel.evaluate(() => { pedir('Chalana', 'Almir Sater', 'abcdefghijk'); });
  await cel.reload();
  await expect(cel.locator('#aviso')).toContainText('Chalana');
  const outra = await festa.tv({ ctx });
  await expect(cel.locator('#aviso')).toHaveText('Na fila: Chalana 🎶', { timeout: 8000 });
  await expect(outra.locator('#fila li span')).toHaveText('Ana: Chalana (Almir Sater)');
});

test('sem resposta, a pessoa é avisada e pode desistir', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await tv.close();
  await primeira(cel);
  await expect(cel.locator('#aviso')).toContainText('Seu pedido está guardado', { timeout: 11000 });
  await cel.click('#desistir');
  await expect(cel.locator('#aviso')).toHaveText('Pedido cancelado.');
  await expect(cel.locator('#desistir')).toBeHidden();
  expect(await cel.evaluate(() => localStorage.getItem('pendente'))).toBeNull();
});

test('a TV recarrega no meio da música: ela volta em primeiro, com a fila atrás', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await cel.locator('#nome').blur();
  await tv.evaluate(() => {
    fila = [['M1', 'Ana'], ['M2', 'Bia']].map(([titulo, cantor]) => ({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo, cantor }));
    desenhar(); proxima(); largar();
  });
  await expect.poll(() => tv.evaluate(() => ytFalso.tocados.length)).toBe(1);
  await tv.reload();
  await expect(tv.locator('#fila li span')).toHaveText(['Ana: M1', 'Bia: M2']);
  await expect(tv.locator('#status')).toContainText('A festa foi recuperada');
  // quem está na sala volta a aparecer sem ninguém mexer no celular
  await expect(tv.locator('#presentes')).toHaveText('Na sala (1): Ana');
  await tv.keyboard.press('Enter');
  await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Ana');
  await expect(tv.locator('#fila li')).toHaveCount(1);
});

test('música que já acabou não volta quando a TV recarrega', async ({ festa }) => {
  const tv = await festa.tv();
  await tv.evaluate(() => { tocar({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo: 'M1', cantor: 'Ana' }); largar(); });
  await expect.poll(() => tv.evaluate(() => ytFalso.tocados.length)).toBe(1);
  await tv.evaluate(() => ytFalso.acabar());
  await tv.reload();
  await expect(tv.locator('#fila li')).toHaveCount(0);
});

test('TV e celular reconectam na hora quando a rede volta', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  for (const pg of [tv, cel]) {
    // conexão morta que o aparelho ainda acha que está viva: a volta da rede refaz do zero
    await pg.evaluate(() => { window.voltas = 0; mq.on('connect', () => voltas++); dispatchEvent(new Event('online')); dispatchEvent(new Event('online')); });
    await expect.poll(() => pg.evaluate(() => mq.connected && voltas)).toBe(1);
  }
  await primeira(cel);
  await expect(cel.locator('#aviso')).toHaveText('Na fila: Evidências 🎶');
  await expect(tv.locator('#ligacao')).toHaveText('Recebendo pedidos ✓');
});

test('queda curta da TV não some com a fila no celular', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await primeira(cel); await expect(cel.locator('#fila li')).toHaveCount(1);
  await cel.evaluate(() => { window.sumiu = false; new MutationObserver(() => { if (document.getElementById('fila').hidden) window.sumiu = true; }).observe(document.body, { subtree: true, attributes: true }); });
  await tv.evaluate(() => renovar());
  await cel.waitForTimeout(3500);
  expect(await cel.evaluate(() => window.sumiu)).toBe(false);
  await expect(cel.locator('#fila li')).toHaveCount(1);
});
