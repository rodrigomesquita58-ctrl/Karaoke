const { test, expect } = require('./base');
// cantor simulado, em quadros de 0,1 s, passando pelo mesmo caminho da voz do microfone
const notas = (tv, casos, dupla) => tv.evaluate(([casos, dupla]) => {
  let sem; const rnd = () => (sem = (sem * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const cantar = ({ desvio = 0, erro = .15, ms = 600, cantando = .6, solo = 0, rms = .05, acaso, buracos = 0 }, semente) => {
    sem = semente; zerar(); limiar = .01;
    let nota = 60, resta = 0, frase = 0, canta = true;
    for (let i = 0; i < 2000; i++) {
      if (i < solo * 10) { medir(null, .004, dupla); continue; }
      if (--frase < 0) { canta = !canta; frase = canta ? 40 * cantando / .6 : 40 * (1 - cantando) / .4; }
      if (!canta) { medir(null, .004, dupla); continue; }
      if (--resta < 0) { resta = ms / 100; nota = 60 + Math.floor(rnd() * 12); }
      const n = acaso ? 55 + rnd() * 20 : nota + desvio + g() * erro;
      medir(rnd() < buracos ? null : 440 * 2 ** ((n - 69) / 12), rms, dupla);
    }
    return calcular().nota;
  };
  const r = Object.fromEntries(Object.entries(casos).map(([k, o]) => [k, Math.round([1, 2, 3, 4, 5].reduce((t, i) => t + cantar(o, i * 7919), 0) / 5)]));
  zerar(); return r;
}, [casos, dupla]);

test('nota justa: quem canta bem não perde por causa da base, do ritmo, do solo nem do microfone', async ({ festa }) => {
  const n = await notas(await festa.tv(), { bom: {}, baseAguda: { desvio: .4 }, rapida: { ms: 250 }, solo: { solo: 60 }, baixinho: { rms: .022 }, mediano: { erro: .24 }, fraco: { erro: .36 }, acaso: { acaso: true }, pouco: { cantando: .2 }, mudo: { cantando: .05 } });
  for (const k of ['bom', 'baseAguda', 'rapida', 'solo', 'baixinho']) expect(n[k], k).toBeGreaterThanOrEqual(90);
  // e quem canta pior tira menos, em ordem
  expect(n.mediano).toBeLessThan(n.bom - 8); expect(n.fraco).toBeLessThan(n.mediano - 8); expect(n.acaso).toBeLessThan(45);
  expect(n.pouco).toBeLessThan(60); expect(n.mudo).toBeLessThan(25);
});

test('na dupla, vozes misturadas sem nota clara não derrubam a participação', async ({ festa }) => {
  const tv = await festa.tv(), caso = { d: { buracos: .6 } };
  const juntos = (await notas(tv, caso, true)).d, sozinho = (await notas(tv, caso, false)).d;
  expect(juntos).toBeGreaterThan(80); expect(juntos).toBeGreaterThan(sozinho);
});

test('a voz é medida certo a partir do som, e o limiar se ajusta ao fundo da sala', async ({ festa }) => {
  const tv = await festa.tv();
  const r = await tv.evaluate(() => {
    const cents = f => { const x = Float32Array.from({ length: 2048 }, (_, i) => [1, .6, .4, .2].reduce((t, a, h) => t + .1 * a * Math.sin(2 * Math.PI * f * (h + 1) * i / 48000), 0)); return Math.abs(1200 * Math.log2(pitch(x, 48000) / f)); };
    const erro = Math.max(...[110, 165, 220, 331, 440, 587].map(cents));
    fundo = []; calibrado = false; for (let i = 0; i < 300; i++) ajustarLimiar(i % 3 ? .1 : .02); const barulho = limiar;
    fundo = []; for (let i = 0; i < 300; i++) ajustarLimiar(i % 3 ? .1 : .001); const silencio = limiar;
    calibrado = true; limiar = .033; for (let i = 0; i < 50; i++) ajustarLimiar(.5); return { erro, barulho, silencio, calibrado: limiar };
  });
  expect(r.erro).toBeLessThan(5); expect(r.barulho).toBeCloseTo(.05); expect(r.silencio).toBeCloseTo(.006); expect(r.calibrado).toBe(.033);
});

test('dupla: os dois nomes vão para a fila e para a TV, e valem só para aquele pedido', async ({ festa }) => {
  const tv = await festa.tv(), sala = await festa.sala(tv), bia = await festa.celular(sala, 'Bia'), cel = await festa.celular(sala, 'Ana');
  await bia.locator('#nome').blur(); await expect(cel.locator('#gente option')).toHaveCount(1);
  await cel.click('#em-dupla'); await cel.fill('#parceiro', 'Bia'); await cel.locator('#lista button').first().click();
  await expect(tv.locator('#fila li span')).toHaveText('Ana & Bia: Evidências (Chitãozinho & Xororó)');
  await expect(cel.locator('#parceiro')).toBeHidden();
  await tv.evaluate(() => proxima()); await expect(tv.locator('#vez')).toHaveText('🎤 Vez de: Ana & Bia');
  // o revezamento conta cada pessoa da dupla
  expect(await tv.evaluate(() => { cantaram = []; emCena = null; fila = [['1', ['Ana', 'Bia']], ['2', ['Ana']], ['3', ['Ana', 'Caio']], ['4', ['Bia']]].map(([titulo, d]) => ({ titulo, cantor: d.join(' & '), dupla: d[1] ? d : null })); desenhar(); return fila.map(f => f.titulo); })).toEqual(['1', '2', '4', '3']);
});

test('favoritas ficam no celular, aparecem em primeiro e servem para pedir', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana'); festa.videos.dddddddddd1 = 'Achado (Karaokê)';
  await cel.getByRole('button', { name: 'Guardar nas favoritas: É o Amor' }).click();
  await cel.fill('#filtro', 'https://youtu.be/dddddddddd1'); await cel.click('#video .estrela'); await cel.fill('#filtro', '');
  await cel.evaluate(() => localStorage.setItem('nome', 'Ana')); await cel.reload();
  await expect(cel.locator('#estilos button').first()).toHaveText('⭐ Favoritas'); await cel.locator('#estilos button').first().click();
  await expect(cel.locator('#lista li')).toHaveCount(2);
  await cel.locator('#lista button').first().click(); await expect(tv.locator('#fila li span')).toHaveText('Ana: Achado (Karaokê)');
  expect(await tv.evaluate(() => fila[0].id)).toBe('dddddddddd1');
  await cel.getByRole('button', { name: 'Tirar das favoritas: É o Amor' }).click(); await expect(cel.locator('#lista li')).toHaveCount(1);
  await cel.getByRole('button', { name: 'Tirar das favoritas: Achado' }).click(); await expect(cel.locator('#estilos button').first()).not.toHaveText('⭐ Favoritas');
});

test('favorita do YouTube é conferida de novo depois de 30 dias', async ({ festa }) => {
  const cel = await festa.celular(await festa.sala(await festa.tv()), 'Ana');
  festa.videos.dddddddddd1 = 'Título novo (Karaokê)'; festa.videos.dddddddddd2 = 404;
  await cel.evaluate(() => { const f = (vid, dias) => ({ m: 'Velho ' + vid.slice(-1), a: '', vid, em: Date.now() - dias * 864e5 }); localStorage.setItem('favoritas', JSON.stringify([f('dddddddddd1', 31), f('dddddddddd2', 31), f('dddddddddd3', 5)])); });
  await cel.reload(); await expect.poll(() => cel.evaluate(() => favoritas[1].fora)).toBe(true);
  await cel.locator('#estilos button').first().click();
  await expect(cel.locator('#lista li').nth(0)).toContainText('Título novo'); await expect(cel.locator('#lista li').nth(1)).toContainText('Não toca mais no app');
  await expect(cel.locator('#lista li').nth(1).locator('button').first()).toBeDisabled(); await expect(cel.locator('#lista li').nth(2)).toContainText('Velho 3');
  expect(festa.conferidos).toEqual(['dddddddddd1', 'dddddddddd2']);
});

test('ranking da noite: melhor nota de cada um, lugar na tela final e tudo no celular', async ({ festa }) => {
  const tv = await festa.tv(), cel = await festa.celular(await festa.sala(tv), 'Ana');
  const cantar = async (cantor, ax) => {
    await tv.evaluate(([cantor, ax]) => { tocar({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo: 'M de ' + cantor, cantor }); largar(); analyser ??= {}; ctx ??= new AudioContext(); Object.assign(s, { total: 300, voz: 200, claros: 200, ax, pares: 180, estavel: 180, energia: 200 }); ytFalso.acabar(); }, [cantor, ax]);
    await expect(tv.locator('#final')).toBeVisible(); const lugar = await tv.locator('#f-lugar').textContent(); await tv.click('#fechar'); return lugar;
  };
  expect(await cantar('Ana', 60)).toBe('🥇 1º lugar da noite'); expect(await cantar('Bia', 100)).toBe('🥇 1º lugar da noite');
  expect(await cantar('ana', 40)).toBe('🥈 2º lugar da noite');
  await expect(tv.locator('#ranking li')).toHaveCount(2); await expect(tv.locator('#ranking li').first()).toContainText('Bia');
  // música sem nota entra só no histórico
  await tv.evaluate(() => { tocar({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo: 'Sem nota', cantor: 'Caio' }); largar(); ytFalso.acabar(); });
  await expect(cel.locator('#ranking li')).toHaveText([/🥇 Bia/, /🥈 Ana/]);
  await cel.click('#noite summary'); await expect(cel.locator('#cantadas li')).toHaveCount(4); await expect(cel.locator('#cantadas li').first()).toHaveText('Caio: Sem nota');
  // pulada logo no começo não conta; pulada depois de um minuto conta
  await tv.evaluate(() => { tocar({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo: 'P1', cantor: 'Davi' }); largar(); pularMusica(); tocar({ id: 'aaaaaaaaaaa', outras: ['aaaaaaaaaaa'], titulo: 'P2', cantor: 'Davi' }); largar(); emCena.inicio = Date.now() - 61000; pularMusica(); });
  expect(await tv.evaluate(() => noite().map(h => h.titulo).slice(-2))).toEqual(['Sem nota', 'P2']);
  // recarregar mantém; seis horas depois começa outra noite; em 30 dias nada fica guardado
  await tv.reload(); await expect(tv.locator('#ranking li')).toHaveCount(2);
  const envelhecer = h => tv.evaluate(h => { historico.forEach(x => x.em -= h * 36e5); store.set('historico', historico); desenhar(); return noite().length; }, h);
  expect(await envelhecer(7)).toBe(0); await expect(cel.locator('#noite')).toBeHidden();
  await envelhecer(24 * 30); await tv.reload(); expect(await tv.evaluate(() => historico.length)).toBe(0);
});
