const fs = require('fs'), path = require('path');
const { test, expect } = require('@playwright/test');
const b = require('../ferramentas/base');
const musicas = b.ler(), html = fs.readFileSync(path.join(__dirname, '../karaoke.html'), 'utf8');

test('catalogo.json está completo e sem repetição', () => {
  expect(musicas.length).toBeGreaterThanOrEqual(92);
  for (const m of musicas) {
    expect(Object.keys(m), m.musica).toEqual(['musica', 'artista', 'estilo', 'idioma', 'videos', 'verificado']);
    for (const c of ['musica', 'artista', 'estilo']) expect(m[c].trim(), m.musica).toBeTruthy();
    expect(m.idioma, m.musica).toMatch(/^[a-z]{2}$/);
    for (const id of m.videos) expect(id, m.musica).toMatch(/^[\w-]{11}$/);
    // só tem vídeo quem foi verificado
    if (m.videos.length) expect(m.verificado, m.musica).toMatch(/^\d{4}-\d\d-\d\d$/); else expect(m.verificado, m.musica).toBeNull();
  }
  const nomes = musicas.map(m => b.simples(m.musica + ' ' + m.artista)), videos = musicas.flatMap(m => m.videos);
  expect(nomes.filter((x, i) => nomes.indexOf(x) !== i)).toEqual([]);
  expect(videos.filter((x, i) => videos.indexOf(x) !== i)).toEqual([]);
});

test('a página da TV leva a mesma base (se falhar: npm run base -- montar)', () => {
  expect(html.match(b.MARCA)[0]).toBe(b.embutida(musicas));
});

test('texto estranho na base não escapa do script da página', () => {
  const m = { musica: '</script><b>*/', artista: "D'Ávila \"X\"", estilo: 'E', videos: ['abcdefghijk'] }, s = b.embutida([m]);
  expect(s).not.toContain('</script'); expect(s.match(/\*\//g)).toHaveLength(2);
  expect(new Function('return ' + s)()).toEqual({ E: [['abcdefghijk', m.musica, m.artista]] });
});

test('só escolhe vídeo de karaokê da música certa', () => {
  const m = { musica: 'É o Amor', artista: 'Zezé Di Camargo & Luciano' };
  expect(b.combina('Zezé Di Camargo e Luciano - É O Amor (Versão Karaokê)', m)).toBeGreaterThan(b.combina('É o Amor karaokê', m));
  for (const t of ['Zezé Di Camargo & Luciano - É o Amor (Ao Vivo)', 'Karaokê Evidências', 'É o Amorzinho karaokê']) expect(b.combina(t, m), t).toBe(0);
  expect(b.combina('10% - Maiara e Maraisa KARAOKE', { musica: '10%', artista: 'Maiara & Maraisa' })).toBeGreaterThan(1);
});

test('só aceita vídeo público, liberado fora do YouTube e no Brasil', () => {
  const v = (status, contentDetails) => b.serve({ status: { privacyStatus: 'public', embeddable: true, ...status }, contentDetails: { duration: 'PT4M10S', ...contentDetails } });
  expect(v()).toBe(true);
  expect(v({}, { regionRestriction: { allowed: ['BR', 'PT'] } })).toBe(true); expect(v({}, { regionRestriction: { blocked: ['US'] } })).toBe(true);
  expect(v({ embeddable: false })).toBe(false); expect(v({ privacyStatus: 'unlisted' })).toBe(false);
  expect(v({}, { regionRestriction: { blocked: ['BR'] } })).toBe(false); expect(v({}, { regionRestriction: { allowed: ['US'] } })).toBe(false);
  expect(v({}, { duration: 'PT45S' })).toBe(false); expect(v({}, { duration: 'PT1H2M' })).toBe(false);
});

test('a carga do banco é a da base atual (se falhar: npm run base -- sql)', () => {
  expect(fs.readFileSync(path.join(__dirname, '../banco/002_musicas.sql'), 'utf8')).toBe(b.sql(musicas));
  expect(b.sql([{ musica: "Livin' on", artista: 'B', estilo: 'E', idioma: 'en', videos: ['abcdefghijk'], verificado: '2026-01-01' }])).toContain("'Livin'' on'");
});
