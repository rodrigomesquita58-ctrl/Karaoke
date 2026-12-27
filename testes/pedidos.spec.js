const { test, expect } = require('./base');
const CHAVE = 'chave-secreta-de-teste';

test('pedido do celular entra na fila da TV e volta confirmado', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await cel.locator('#lista button').first().click();
  await expect(cel.locator('#aviso')).toHaveText('Na fila: Evidências 🎶');
  await expect(tv.locator('#fila li span')).toHaveText('Ana: Evidências (Chitãozinho & Xororó)');
  await expect(cel.locator('#fila li span')).toHaveText('Ana: Evidências (Chitãozinho & Xororó)');
});

test('sem nome não envia; dois pedidos seguidos precisam de intervalo', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv));
  await cel.locator('#lista button').first().click();
  await expect(cel.locator('#aviso')).toHaveText('Escreva o seu nome primeiro.');
  await cel.fill('#nome', 'Ana'); await cel.locator('#lista button').first().click();
  await expect(cel.locator('#aviso')).toContainText('Na fila');
  await cel.locator('#lista li:nth-child(2) button').first().click();
  await expect(cel.locator('#aviso')).toContainText('Calma!');
  await expect(tv.locator('#fila li')).toHaveCount(1);
});

test('TV sem chave recusa música sem vídeo fixo e a pessoa escolhe outra na hora', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  // música de teste sem vídeo, para não depender de quais músicas da base já têm vídeo
  await tv.evaluate(() => catalogo.Sertanejo.push(['', 'Música Sem Vídeo', 'Teste']));
  await cel.evaluate(() => { pedir('Música Sem Vídeo', 'Teste'); });
  await expect(cel.locator('#aviso')).toContainText('a TV está sem a chave');
  await expect(tv.locator('#fila li')).toHaveCount(0);
  await cel.locator('#lista button').first().click();
  await expect(cel.locator('#aviso')).toContainText('Na fila');
});

test('busca no YouTube pelo celular passa pela TV, e a chave não sai dela', async ({ festa }) => {
  const tv = await festa.tv({ guardado: { ytkey: CHAVE } }), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await cel.fill('#filtro', 'música achada'); await cel.click('#yt');
  await cel.locator('#achou button').first().click();
  await expect(tv.locator('#fila li span')).toHaveText('Ana: Música Achada & Cia (Karaokê)');
  expect(await tv.evaluate(() => fila[0].id)).toBe('busca000001');
  expect(new URL(festa.buscas[0]).searchParams.get('videoEmbeddable')).toBe('true');
  expect(festa.mensagens.length).toBeGreaterThan(0);
  expect(JSON.stringify(festa.mensagens)).not.toContain(CHAVE);
});

test('busca com a TV sem chave explica o motivo', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await cel.fill('#filtro', 'queen'); await cel.click('#yt');
  await expect(cel.locator('#achou')).toHaveText('A TV está sem a chave do YouTube.');
});

test('fila cheia recusa com o motivo', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  await tv.evaluate(() => { fila = Array.from({ length: 50 }, (_, i) => ({ id: 'x', outras: ['x'], titulo: 'T' + i, cantor: 'C' })); desenhar(); });
  await cel.locator('#lista button').first().click();
  await expect(cel.locator('#aviso')).toContainText('fila da TV está cheia');
  await expect(tv.locator('#fila li')).toHaveCount(50);
});

test('mensagem estranha não quebra a TV, e texto com HTML aparece como texto', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), cel = await festa.celular(sala);
  const mandar = payload => new Promise(r => festa.aedes.publish({ topic: 'vmakaraoke-eb4a6e220b04a28b-' + sala, payload, qos: 0, retain: false }, r));
  for (const x of ['não é json', 'null', '[]', '{"i":"a"}', '{"i":"b","musica":5}', '{"i":"c","musica":"   "}']) await mandar(x);
  await mandar(JSON.stringify({ i: 'd', nome: '<img src=x onerror=alert(1)>', musica: '<b>oi</b>', vid: 'abcdefghijk' }));
  await expect(tv.locator('#fila li span')).toHaveText('<img src=x onerror=alert(1)>: <b>oi</b>');
  await expect(cel.locator('#fila li')).toHaveText('<img src=x onerror=alert(1)>: <b>oi</b>');
  await expect(tv.locator('#fila img, #fila b')).toHaveCount(0);
});

test('o mesmo pedido entregue duas vezes entra uma vez só', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv);
  const mandar = i => new Promise(r => festa.aedes.publish({ topic: 'vmakaraoke-eb4a6e220b04a28b-' + sala, payload: JSON.stringify({ i, nome: 'Ana', musica: 'M ' + i, vid: 'abcdefghijk' }), qos: 0, retain: false }, r));
  await mandar('p1'); await mandar('p1'); await mandar('p2');
  await expect(tv.locator('#fila li span')).toHaveText(['Ana: M p1', 'Ana: M p2']);
});
