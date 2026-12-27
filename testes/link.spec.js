const { test, expect } = require('./base');
const ID = 'abc-DEF_123', KARA = 'Evidências (Karaokê)';

test('reconhece os formatos de link do YouTube e recusa o resto', async ({ festa }) => {
  const cel = await festa.celular('zzzzzz');
  const ler = t => cel.evaluate(x => linkYT(x), t);
  for (const t of [
    `https://www.youtube.com/watch?v=${ID}`, `youtube.com/watch?v=${ID}&t=30s`, `https://m.youtube.com/watch?app=desktop&v=${ID}`,
    `https://youtu.be/${ID}?si=xYz123`, `youtu.be/${ID}`, `https://youtube.com/shorts/${ID}?feature=share`, `https://www.youtube.com/live/${ID}`,
    `https://music.youtube.com/watch?v=${ID}&list=RD${ID}`, `Olha esse vídeo! https://youtu.be/${ID}?si=a kkk`, `HTTPS://WWW.YOUTUBE.COM/watch?v=${ID}`,
  ]) expect(await ler(t), t).toEqual({ id: ID });
  for (const t of ['https://www.youtube.com/@canal', 'https://youtube.com/playlist?list=PL123', 'https://open.spotify.com/track/1', `https://youtu.be/${ID}demais`]) expect(await ler(t), t).toEqual({});
  for (const t of ['Evidências', 'youtube', '10%', '']) expect(await ler(t), t).toBeNull();
});

test('colar o link mostra título e capa, e o pedido toca aquele vídeo', async ({ festa }) => {
  festa.videos[ID] = KARA;
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await cel.fill('#filtro', `Olha: https://youtu.be/${ID}?si=1`);
  await expect(cel.locator('#video p')).toHaveText(KARA);
  await expect(cel.locator('#video img')).toHaveAttribute('src', `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
  await expect(cel.locator('#video small')).toHaveCount(0);
  for (const s of ['#lista', '#estilos', '#yt', '#livre']) await expect(cel.locator(s)).toBeHidden();
  await cel.getByRole('button', { name: 'Pedir esta música' }).click();
  await expect(cel.locator('#aviso')).toHaveText(`Na fila: ${KARA} 🎶`);
  await expect(tv.locator('#fila li span')).toHaveText('Ana: ' + KARA);
  // campo limpo e lista de volta para o próximo pedido
  await expect(cel.locator('#filtro')).toHaveValue(''); await expect(cel.locator('#video')).toBeHidden(); await expect(cel.locator('#lista')).toBeVisible();
  await tv.locator('#fila button').first().click(); await tv.click('#pular');
  await expect.poll(() => tv.evaluate(() => ytFalso.tocados)).toEqual([ID]);
});

test('vídeo que não pode tocar é avisado antes de pedir', async ({ festa }) => {
  Object.assign(festa.videos, { aaaaaaaaaaa: 401, bbbbbbbbbbb: 404 });
  const cel = await festa.celular(await festa.sala(await festa.tv()), 'Ana'), caixa = cel.locator('#video');
  for (const [link, texto] of [['youtu.be/aaaaaaaaaaa', 'não deixa tocar fora do YouTube'], ['youtu.be/bbbbbbbbbbb', 'não existe mais'], ['https://youtube.com/@canal', 'não é de um vídeo do YouTube']]) {
    await cel.fill('#filtro', link);
    await expect(caixa).toContainText(texto); await expect(caixa.locator('button')).toHaveCount(0);
  }
  await cel.fill('#filtro', ''); await expect(caixa).toBeHidden(); await expect(cel.locator('#lista')).toBeVisible();
});

test('avisa quando o título não parece karaokê e quando não deu para conferir', async ({ festa }) => {
  Object.assign(festa.videos, { aaaaaaaaaaa: 'Clipe Oficial <b>HD</b>', bbbbbbbbbbb: 'fora do ar' });
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await cel.fill('#filtro', 'youtu.be/aaaaaaaaaaa');
  await expect(cel.locator('#video p')).toHaveText('Clipe Oficial <b>HD</b>'); await expect(cel.locator('#video small')).toContainText('voz do cantor');
  await cel.fill('#filtro', 'youtu.be/bbbbbbbbbbb');
  await expect(cel.locator('#video small')).toContainText('Não consegui conferir');
  await cel.press('#filtro', 'Enter');
  await expect(tv.locator('#fila li span')).toHaveText('Ana: Vídeo do YouTube');
  // o mesmo vídeo não é consultado de novo a cada tecla
  await cel.fill('#filtro', 'youtu.be/aaaaaaaaaaa'); await expect(cel.locator('#video p')).toHaveText(/Clipe/);
  expect(festa.conferidos.filter(x => x === 'aaaaaaaaaaa')).toHaveLength(1);
});
