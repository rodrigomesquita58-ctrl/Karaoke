const { test, expect } = require('./base');
const encher = (tv, itens) => tv.evaluate(l => { fila = l.map(([titulo, cantor]) => ({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo, cantor })); desenhar(); }, itens);
const titulos = tv => tv.evaluate(() => fila.map(x => x.titulo));
const pedir = async (cel, nome, titulo) => { await cel.fill('#nome', nome); await cel.evaluate(t => { ultimo = 0; pedir(t, '', 'abcdefghijk'); }, titulo); await expect(cel.locator('#aviso')).toHaveText(`Na fila: ${titulo} 🎶`); };
async function virarDono(tv, cel) {
  await tv.click('#config'); await tv.click('#cfg-dono');
  const pin = await tv.locator('#cfg-pin b').textContent();
  await cel.click('#sou-dono'); await cel.fill('#pin', pin); await cel.click('#form-dono button');
  await expect(cel.locator('#controles')).toBeVisible(); await tv.click('#cfg-fechar');
}

test('mostra quem está na sala, na TV e no celular', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), ana = await festa.celular(sala, 'Ana'), bia = await festa.celular(sala, 'Bia');
  await ana.locator('#nome').blur(); await bia.locator('#nome').blur();
  await expect(tv.locator('#presentes')).toHaveText('Na sala (2): Ana, Bia');
  await expect(ana.locator('#na-sala')).toHaveText('Na sala (2): Ana, Bia');
});

test('cada um tira e reordena só os próprios pedidos', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), ana = await festa.celular(sala, 'Ana'), bia = await festa.celular(sala, 'Bia');
  await pedir(ana, 'Ana', 'A1'); await pedir(bia, 'Bia', 'B1'); await pedir(ana, 'Ana', 'A2');
  await expect(ana.locator('#fila li')).toHaveCount(3);
  await expect(bia.locator('#fila button')).toHaveCount(1);
  // A2 troca de lugar com A1, sem passar na frente da Bia
  await ana.getByRole('button', { name: 'Passar para a frente: A2' }).click();
  await expect.poll(() => titulos(tv)).toEqual(['A2', 'B1', 'A1']);
  await bia.getByRole('button', { name: 'Tirar da fila: B1' }).click();
  await expect.poll(() => titulos(tv)).toEqual(['A2', 'A1']);
  // quem não pediu não mexe, nem mandando a ordem direto
  const alvo = await tv.evaluate(() => fila[0].n);
  await bia.evaluate(n => { mandar('tirar', { item: n }); }, alvo);
  await expect(bia.locator('#aviso')).toHaveText('Só quem pediu ou o dono da sala pode mexer nesse pedido.');
  await bia.evaluate(() => { mandar('pular'); });
  await expect(bia.locator('#aviso')).toHaveText('Só o dono da sala pode fazer isso.');
  expect(await titulos(tv)).toEqual(['A2', 'A1']);
});

test('o celular continua dono do pedido depois de recarregar a página', async ({ festa }) => {
  const tv = await festa.tv(), ana = await festa.celular(await festa.sala(tv), 'Ana');
  await pedir(ana, 'Ana', 'A1'); await ana.reload();
  await ana.getByRole('button', { name: 'Tirar da fila: A1' }).click();
  await expect.poll(() => titulos(tv)).toEqual([]);
});

test('o dono controla a festa pelo celular', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Dono');
  await expect(cel.locator('#controles')).toBeHidden(); await virarDono(tv, cel);
  await encher(tv, [['M1', 'Ana'], ['M2', 'Bia'], ['M3', 'Caio']]);
  await cel.getByRole('button', { name: 'Passar para a frente: M3' }).click();
  await expect.poll(() => titulos(tv)).toEqual(['M1', 'M3', 'M2']);
  await cel.click('#c-tocar'); await expect(cel.locator('#cena')).toHaveText('Vai começarAnaM1');
  await cel.click('#c-tocar'); await expect(cel.locator('#cena-estado')).toHaveText('Cantando agora');
  await cel.click('#c-tocar'); await expect(cel.locator('#cena-estado')).toHaveText('Pausado');
  expect(await tv.evaluate(() => ytFalso.estado)).toBe(2);
  await cel.click('#c-tocar'); await expect(cel.locator('#cena-estado')).toHaveText('Cantando agora');
  await cel.locator('#volume').evaluate(e => { e.value = 35; e.dispatchEvent(new Event('change')); });
  await expect.poll(() => tv.evaluate(() => ytFalso.volume)).toBe(35);
  await cel.click('#c-pular'); await expect(cel.locator('#cena-quem')).toHaveText('Caio');
  await cel.click('#c-pular'); await expect(cel.locator('#cena-quem')).toHaveText('Bia');
  await cel.click('#c-pular'); await expect(cel.locator('#cena')).toBeHidden(); await expect(tv.locator('#contagem')).toBeHidden();
  // remover os donos na TV tira o controle na hora
  await tv.click('#config'); await tv.click('#cfg-sem-dono'); await expect(cel.locator('#controles')).toBeHidden();
});

test('PIN de dono: serve uma vez e cai depois de 5 erros', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), cel = await festa.celular(sala, 'X');
  const tentar = async pin => { await cel.evaluate(() => aviso('')); await cel.evaluate(p => { mandar('dono', { pin: p }); }, pin); };
  await tentar('1234'); await expect(cel.locator('#aviso')).toContainText('abra Configurações');
  await tv.click('#config'); await tv.click('#cfg-dono'); const pin = await tv.locator('#cfg-pin b').textContent();
  const errado = pin === '0000' ? '1111' : '0000';
  for (let i = 0; i < 5; i++) { await tentar(errado); await expect(cel.locator('#aviso')).toContainText('PIN errado'); }
  await tentar(pin); await expect(cel.locator('#aviso')).toContainText('abra Configurações');
  expect(await tv.evaluate(() => Object.keys(donos).length)).toBe(0);
  await tv.click('#cfg-fechar'); await virarDono(tv, cel);
  await expect(tv.locator('#cfg-pin b')).toHaveCount(0);
});

test('ordem copiada, alterada ou de outra sala não vale', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), cel = await festa.celular(sala, 'Dono');
  await virarDono(tv, cel); await encher(tv, [['M1', 'Ana'], ['M2', 'Bia'], ['M3', 'Caio'], ['M4', 'Davi']]);
  await cel.evaluate(() => { mandar('pular'); }); await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Ana');
  const canal = 'vmakaraoke-eb4a6e220b04a28b-' + sala, copia = festa.mensagens.findLast(m => m.topico === canal && m.texto.includes('pular')).texto;
  const mandar = texto => new Promise(r => festa.aedes.publish({ topic: canal, payload: texto, qos: 0, retain: false }, r));
  await tv.evaluate(() => store.set('pedidos', [])); // mesmo que a TV já tenha esquecido o número do pedido
  await mandar(copia);
  const e = JSON.parse(copia), dentro = JSON.parse(e.c);
  await mandar(JSON.stringify({ ...e, c: JSON.stringify({ ...dentro, i: 'novo', n: dentro.n + 1e6 }) }));
  await mandar(JSON.stringify({ i: 'x1', cmd: 'pular' })); await mandar('{"c":"{}","k":"AAAA","s":"AAAA"}');
  const outra = await cel.evaluate(async () => { const s = sala; sala = 'zzzzzz'; const id = await identidade, c = JSON.stringify({ i: 'x2', cmd: 'pular', n: Date.now() + 5e6, sala }); sala = s; return JSON.stringify({ c, k: id.k, s: texto64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, id.priv, new TextEncoder().encode(c))) }); });
  await mandar(outra);
  // um pedido comum depois de tudo prova que as mensagens acima já foram tratadas
  await mandar(JSON.stringify({ i: 'fim', nome: 'Z', musica: 'FIM', vid: 'abcdefghijk' }));
  await expect.poll(() => titulos(tv)).toEqual(['M2', 'M3', 'M4', 'FIM']);
  await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Ana');
});

test('revezamento: ninguém canta três seguidas se houver outra pessoa esperando', async ({ festa }) => {
  const tv = await festa.tv();
  await encher(tv, [['A1', 'Ana'], ['A2', 'ana '], ['A3', 'Ana'], ['A4', 'Ana'], ['B1', 'Bia']]);
  expect(await titulos(tv)).toEqual(['A1', 'A2', 'B1', 'A3', 'A4']);
  await encher(tv, [['A1', 'Ana'], ['A2', 'Ana'], ['A3', 'Ana']]);
  expect(await titulos(tv)).toEqual(['A1', 'A2', 'A3']);
  // quem já cantou duas espera, mesmo que a outra pessoa só chegue depois
  await tv.evaluate(() => { tocar(fila.shift()); largar(); tocar(fila.shift()); largar(); fila.push({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo: 'B1', cantor: 'Bia' }); desenhar(); });
  expect(await titulos(tv)).toEqual(['B1', 'A3']);
  await tv.click('#config'); await tv.click('#cfg-revezar'); await expect(tv.locator('#cfg-revezar')).toHaveText('Revezar cantores: desligado');
  await encher(tv, [['A1', 'Ana'], ['A2', 'Ana'], ['A3', 'Ana'], ['B1', 'Bia']]);
  expect(await titulos(tv)).toEqual(['A1', 'A2', 'A3', 'B1']);
});
