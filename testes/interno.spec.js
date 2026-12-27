const fs = require('fs'), path = require('path');
const { test, expect } = require('./base');
test.use({ testeInterno: true });

test('teste interno: sala padrão sem digitar código e PIN de dono 1234', async ({ festa }) => {
  const tv = await festa.tv({ guardado: { sala: 'bcdfgh' } });
  expect(await festa.sala(tv)).toBe('123456');
  // entra na sala padrão mesmo sem código ou com um código antigo
  const cel = await festa.celular('', 'Ana'), antigo = await festa.celular('bcdfgh', 'Bia');
  await expect(cel.locator('#porta')).toBeHidden(); await expect(antigo.locator('#qual')).toHaveText('Sala 123 456 (teste interno)');
  await cel.locator('#lista button').first().click(); await expect(tv.locator('#fila li')).toHaveCount(1);
  for (const [pin, ok] of [['0000', false], ['1234', true]]) {
    if (await cel.locator('#form-dono').isHidden()) await cel.click('#sou-dono');
    await cel.fill('#pin', pin); await cel.click('#form-dono button');
    if (ok) await expect(cel.locator('#controles')).toBeVisible(); else await expect(cel.locator('#aviso')).toContainText('PIN errado');
  }
  // vale sempre: outro celular também entra com o mesmo PIN
  await antigo.click('#sou-dono'); await antigo.fill('#pin', '1234'); await antigo.click('#form-dono button');
  await expect(antigo.locator('#controles')).toBeVisible();
  await tv.click('#config'); await expect(tv.locator('#cfg-pin')).toContainText('sempre 1234'); await expect(tv.locator('#cfg-sala')).toBeHidden();
});

test('as duas páginas estão no mesmo modo', () => {
  const modo = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').match(/const TESTE_INTERNO=(true|false);/)[1];
  expect(modo('karaoke.html')).toBe(modo('karaokefila.html'));
});
