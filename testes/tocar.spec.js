const { test, expect } = require('./base');
const encher = (tv, itens) => tv.evaluate(l => { fila = l.map(([titulo, cantor, outras]) => ({ id: outras[0], outras, titulo, cantor })); desenhar(); }, itens);
const tocarPrimeira = async tv => { await tv.locator('#fila button[aria-label="Tocar agora"]').first().click(); await tv.click('#pular'); };
const tocados = tv => tv.evaluate(() => ytFalso.tocados);
const DUAS = [['Primeira', 'Ana', ['aaaaaaaaaaa']], ['Segunda', 'Bia', ['bbbbbbbbbbb']]];

test('sem microfone, a próxima da fila começa sozinha quando o vídeo acaba', async ({ festa }) => {
  const tv = await festa.tv(); await encher(tv, DUAS); await tocarPrimeira(tv);
  await expect.poll(() => tocados(tv)).toEqual(['aaaaaaaaaaa']);
  await tv.evaluate(() => ytFalso.acabar());
  await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Bia'); await tv.click('#pular');
  await expect.poll(() => tocados(tv)).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb']);
  await tv.evaluate(() => ytFalso.acabar());
  await expect(tv.locator('#contagem')).toBeHidden();
});

test('com nota, mostra o resultado, guarda no ranking e espera o Próximo', async ({ festa }) => {
  const tv = await festa.tv(); await encher(tv, DUAS); await tv.click('#mic');
  await expect(tv.locator('#mic')).toHaveText('Microfone ligado ✓');
  await tocarPrimeira(tv); await expect.poll(() => tocados(tv)).toHaveLength(1);
  await tv.evaluate(() => { Object.assign(s, { total: 300, voz: 200, claros: 200, ax: 150, pares: 180, estavel: 150, energia: 120 }); ytFalso.acabar(); });
  await expect(tv.locator('#final')).toBeVisible(); await expect(tv.locator('#f-nome')).toHaveText('Ana');
  await expect(tv.locator('#ranking li')).toContainText(['Ana']);
  await expect(tv.locator('#fila li')).toHaveCount(1);
  await tv.click('#fechar');
  await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Bia');
});

test('vídeo recusado passa para a próxima versão, vence em 3 dias e pode ser liberado', async ({ festa }) => {
  const tv = await festa.tv(); await encher(tv, [['Uma', 'Ana', ['aaaaaaaaaaa', 'ccccccccccc']]]); await tocarPrimeira(tv);
  await expect.poll(() => tocados(tv)).toEqual(['aaaaaaaaaaa']);
  await tv.evaluate(() => ytFalso.falhar(150));
  await expect.poll(() => tocados(tv)).toEqual(['aaaaaaaaaaa', 'ccccccccccc']);
  const recusado = dias => tv.evaluate(d => { const a = recusados.aaaaaaaaaaa; recusados.aaaaaaaaaaa = a - d * 864e5; const r = bloqueado('aaaaaaaaaaa'); recusados.aaaaaaaaaaa = a; return r; }, dias);
  expect(await recusado(2)).toBe(true); expect(await recusado(4)).toBe(false);
  await tv.click('#config'); await expect(tv.locator('#cfg-recusados')).toContainText('3 dias: 1.');
  await tv.click('#cfg-liberar'); await expect(tv.locator('#cfg-recusados')).toHaveText('Nenhum vídeo recusado no momento.');
});

test('a lista antiga de vídeos bloqueados é aproveitada com validade', async ({ festa }) => {
  const tv = await festa.tv({ guardado: { limpo1: 1, bloqueados: ['aaaaaaaaaaa'] } });
  expect(await tv.evaluate(() => [bloqueado('aaaaaaaaaaa'), bloqueado('bbbbbbbbbbb')])).toEqual([true, false]);
});

test('link colado na TV vai para a fila; link inválido avisa', async ({ festa }) => {
  const tv = await festa.tv();
  await tv.fill('#link', 'isso não é link'); await tv.click('#fila-add');
  await expect(tv.locator('#status')).toContainText('Link inválido');
  await tv.fill('#link', 'https://youtu.be/dddddddddd1?si=abc'); await tv.click('#fila-add');
  await expect(tv.locator('#fila li')).toHaveCount(1);
  expect(await tv.evaluate(() => fila[0].id)).toBe('dddddddddd1');
});
