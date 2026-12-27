const { test, expect } = require('./base');
const nova = async festa => { const tv = await festa.tv(); return [tv, await festa.celular(await festa.sala(tv), 'Ana')]; };

test('acha na base com acento, ordem e digitação errados', async ({ festa }) => {
  const [, cel] = await nova(festa);
  const primeira = t => cel.evaluate(x => { const r = procurar(x); return [r.itens[0]?.[0], r.parecidas]; }, t);
  for (const [digitado, musica] of [
    ['evidencias', 'Evidências'], ['EVIDÊNCIAS', 'Evidências'], ['xororo evidencias', 'Evidências'], ['evid', 'Evidências'], ['e o amor', 'É o Amor'],
    ['10%', '10%'], ['aijaera', 'Aí Já Era'], ['dont stop believin', "Don't Stop Believin'"], ['queen bohemian', 'Bohemian Rhapsody'], ['garota de ipanema', 'Garota de Ipanema'], ['imagine', 'Imagine'],
  ]) expect(await primeira(digitado), digitado).toEqual([musica, false]);
  for (const [digitado, musica] of [
    ['evidensias', 'Evidências'], ['evidnecias', 'Evidências'], ['bohemia rapsody', 'Bohemian Rhapsody'], ['xalana', 'Chalana'], ['mulher de fazes', 'Mulher de Fases'],
    ['trem das onse', 'Trem das Onze'], ['faroeste cabloco', 'Faroeste Caboclo'], ['evidens', 'Evidências'], ['i will survaive', 'I Will Survive'], ['marilia mendonssa infiel', 'Infiel'], ['kamaro amarelo', 'Camaro Amarelo'],
  ]) expect(await primeira(digitado), digitado).toEqual([musica, true]);
  for (const digitado of ['zzzzqqq', 'parabéns pra você', '???', 'xyz']) expect((await primeira(digitado))[0], digitado).toBeUndefined();
});

test('mostra a base primeiro e o YouTube depois, e limpa o campo quando o pedido entra', async ({ festa }) => {
  const [tv, cel] = await nova(festa);
  await cel.fill('#filtro', 'evidensias');
  await expect(cel.locator('#dica')).toHaveText('Não achei igual. Você quis dizer:');
  await expect(cel.locator('#estilos')).toBeHidden();
  const y = async s => (await cel.locator(s).boundingBox()).y;
  expect(await y('#lista li:first-child')).toBeLessThan(await y('#yt'));
  await cel.locator('#lista button').first().click();
  await expect(tv.locator('#fila li span')).toHaveText('Ana: Evidências (Chitãozinho & Xororó)');
  await expect(cel.locator('#filtro')).toHaveValue(''); await expect(cel.locator('#estilos')).toBeVisible(); await expect(cel.locator('#dica')).toBeHidden();
});

test('fora da base, leva ao YouTube e mostra as capas; digitar sozinho não gasta a cota', async ({ festa }) => {
  const [tv, cel] = await nova(festa); await tv.evaluate(() => store.set('ytkey', 'chave'));
  await cel.fill('#filtro', ''); await cel.locator('#filtro').pressSequentially('zzz música nova', { delay: 10 });
  await expect(cel.locator('#dica')).toContainText('não está na nossa lista');
  expect(festa.buscas).toHaveLength(0);
  await cel.press('#filtro', 'Enter');
  await expect(cel.locator('#achou img')).toHaveAttribute('src', 'https://i.ytimg.com/vi/busca000001/mqdefault.jpg');
  expect(festa.buscas).toHaveLength(1);
  await cel.locator('#achou button').first().click();
  await expect(tv.locator('#fila li')).toHaveCount(1); await expect(cel.locator('#achou li')).toHaveCount(0);
});

test('o que a pessoa digita enquanto o pedido vai não se perde', async ({ festa }) => {
  const [, cel] = await nova(festa);
  await cel.fill('#filtro', 'evidencias');
  await cel.evaluate(() => { document.querySelector('#lista button').click(); document.getElementById('filtro').value = 'outra'; });
  await expect(cel.locator('#aviso')).toContainText('Na fila'); await expect(cel.locator('#filtro')).toHaveValue('outra');
});

test('continua rápida com 2.000 músicas', async ({ festa }) => {
  const [, cel] = await nova(festa);
  const ms = await cel.evaluate(() => {
    const base = cat; cat = [['X', Array.from({ length: 2000 }, (_, i) => { const l = base.flatMap(c => c[1]), a = l[i % l.length], b = l[(i * 7 + 3) % l.length]; return [a[0] + ' ' + i, b[1]]; })]]; indexar();
    const t = performance.now(); for (const q of ['evidensias xororo', 'bohemia rapsody', 'zzzzqqqq wwwww', 'marilia mendonsa', 'a']) procurar(q); return (performance.now() - t) / 5;
  });
  expect(ms).toBeLessThan(100);
  console.log('busca em 2.000 músicas: ' + ms.toFixed(1) + ' ms');
});

test('a lista de um estilo começa curta e abre inteira no Ver mais', async ({ festa }) => {
  const [, cel] = await nova(festa); const total = await cel.evaluate(() => cat[0][1].length);
  await expect(cel.locator('#lista li')).toHaveCount(8);
  await cel.click('#mais'); await expect(cel.locator('#lista li')).toHaveCount(total); await expect(cel.locator('#mais')).toBeHidden();
});
