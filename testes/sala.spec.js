const { test, expect } = require('./base');
const jsQR = require('jsqr'), { PNG } = require('pngjs');
const comEspaco = s => s.toUpperCase().replace(/^(...)/, '$1 ');
const FECHADA = /A TV desta sala está fechada/;

test('o QR code da TV leva ao endereço certo, com o código da sala', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv);
  expect(sala).toMatch(/^[bcdfghjkmnpqrstvwxyz2-9]{6}$/);
  await expect(tv.locator('#sala')).toHaveText('Sala ' + comEspaco(sala));
  // sempre um QR code à vista, e só um: painel ou palco, com ou sem música
  for (const palco of [false, true]) for (const cantando of [false, true]) {
    await tv.evaluate(([p, c]) => { modoPalco(p); emCena = c ? { titulo: 'M', cantor: 'Ana' } : null; publicar(); }, [palco, cantando]);
    const qr = tv.locator('.qr:visible'); await expect(qr).toHaveCount(1); await expect(qr).toBeInViewport({ ratio: 1 });
    const img = PNG.sync.read(await qr.screenshot());
    expect(jsQR(new Uint8ClampedArray(img.data), img.width, img.height)?.data).toBe('https://vmalab.com.br/karaokefila#' + sala);
  }
});

test('quem entra pelo QR code recebe da TV o catálogo inteiro', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv));
  await expect(cel.locator('#lista li').first()).toBeVisible();
  await expect(cel.locator('#porta')).toBeHidden();
  const daTV = await tv.evaluate(() => Object.entries(catalogo).map(([e, l]) => [e, l.map(x => [x[1], x[2]])]));
  expect(await cel.evaluate(() => cat)).toEqual(daTV);
  expect(daTV.flatMap(x => x[1]).length).toBeGreaterThanOrEqual(92);
});

test('sem código, o celular pede o que aparece na TV e aceita maiúsculas e espaço', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), cel = await festa.celular();
  await expect(cel.locator('#porta')).toBeVisible();
  await expect(cel.locator('#app')).toBeHidden();
  await cel.fill('#codigo', 'xx'); await cel.click('#porta button');
  await expect(cel.locator('#aviso')).toContainText('6 letras e números');
  await cel.fill('#codigo', comEspaco(sala)); await cel.click('#porta button');
  await expect(cel.locator('#lista li').first()).toBeVisible();
  expect(new URL(cel.url()).hash).toBe('#' + sala);
});

test('código errado avisa em poucos segundos', async ({ festa }) => {
  const cel = await festa.celular('zzzzzz');
  await expect(cel.locator('#aviso')).toHaveText(FECHADA);
});

test('duas TVs têm salas separadas', async ({ festa }) => {
  const tv1 = await festa.tv(), tv2 = await festa.tv(), sala = await festa.sala(tv1);
  expect(await festa.sala(tv2)).not.toBe(sala);
  const cel = await festa.celular(sala, 'Ana');
  await cel.locator('#lista button').first().click();
  await expect(tv1.locator('#fila li')).toHaveCount(1);
  await expect(tv2.locator('#fila li')).toHaveCount(0);
  await tv2.context().close();
  await expect(cel.locator('#aviso')).toContainText('Na fila');
});

test('TV fechada: o celular avisa e esconde a fila; ao reabrir, sala e fila continuam', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), cel = await festa.celular(sala, 'Ana');
  await cel.locator('#lista button').first().click();
  await expect(cel.locator('#fila li')).toHaveCount(1);
  const ctx = tv.context(); await tv.close();
  await expect(cel.locator('#fila')).toBeHidden();
  const outro = await festa.celular(sala);
  await expect(outro.locator('#aviso')).toHaveText(FECHADA);
  await expect(outro.locator('#fila')).toBeHidden();
  const volta = await festa.tv({ ctx });
  expect(await festa.sala(volta)).toBe(sala);
  await expect(volta.locator('#fila li')).toHaveCount(1);
  await expect(outro.locator('#aviso')).toHaveText('');
  await expect(outro.locator('#fila li')).toHaveCount(1);
});

test('trocar a sala desliga os celulares antigos', async ({ festa }) => {
  const tv = await festa.tv(), antiga = await festa.sala(tv), cel = await festa.celular(antiga, 'Ana');
  await tv.click('#config'); await tv.click('#cfg-sala');
  expect(await festa.sala(tv)).toBe(antiga);
  await tv.click('#cfg-sala');
  await expect(tv.locator('#sala')).not.toHaveText('Sala ' + comEspaco(antiga));
  await expect(tv.locator('#ligacao')).toHaveText('Recebendo pedidos ✓');
  await expect(cel.locator('#aviso')).toHaveText(FECHADA);
  await cel.click('#qual a');
  await cel.fill('#codigo', await festa.sala(tv)); await cel.click('#porta button');
  await expect(cel.locator('#lista li').first()).toBeVisible();
});

test('a TV só abre com a senha', async ({ festa }) => {
  const pg = await festa.pagina(await festa.contexto(), '/karaoke');
  await pg.fill('#pin', '0000'); await pg.click('#senha button');
  await expect(pg.locator('#erro')).toHaveText('Senha errada.');
  await expect(pg.locator('main')).toBeHidden();
});
