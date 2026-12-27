// Cuida da base de músicas (catalogo.json).
//   npm run base -- montar    copia a base para dentro de karaoke.html
//   npm run base -- conferir  tira os vídeos que não existem mais ou não tocam fora do YouTube (sem chave)
//   npm run base -- buscar    procura vídeo para as músicas que não têm (usa a YouTube Data API)
//   npm run base -- robo      confere a base inteira e acrescenta músicas novas (usa a YouTube Data API)
//   npm run base -- sql       escreve banco/002_musicas.sql, a carga da base para o schema karaoke
// A chave vem da variável YOUTUBE_API_KEY e vai só no cabeçalho, nunca na URL nem no log.
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..'), JSON_ = path.join(RAIZ, 'catalogo.json'), TV = path.join(RAIZ, 'karaoke.html');
const MARCA = /\/\*base\*\/[\s\S]*?\/\*fim da base\*\//;
const API = 'https://www.googleapis.com/youtube/v3/';
const MAX_VIDEOS = 4;

const ler = () => JSON.parse(fs.readFileSync(JSON_, 'utf8')).musicas;
const gravar = musicas => fs.writeFileSync(JSON_, '{"musicas":[\n' + musicas.map(m => JSON.stringify(m)).join(',\n') + '\n]}\n');
const hoje = () => new Date().toISOString().slice(0, 10);

// formato que a página usa: { estilo: [[ 'id1 id2', música, artista ]] }
function embutida(musicas) {
  const c = {};
  for (const m of musicas) (c[m.estilo] ??= []).push([m.videos.join(' '), m.musica, m.artista]);
  return '/*base*/{\n' + Object.entries(c).map(([e, l]) => JSON.stringify(e) + ':[' + l.map(x => JSON.stringify(x)).join(',\n') + ']').join(',\n').replace(/</g, '\\u003c').replace(/\*\//g, '*\\/') + '\n}/*fim da base*/';
}
function montar() {
  const html = fs.readFileSync(TV, 'utf8');
  if (!MARCA.test(html)) throw new Error('marca da base não encontrada em karaoke.html');
  fs.writeFileSync(TV, html.replace(MARCA, () => embutida(ler())));
}

const simples = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, ' ').trim();
// o título precisa falar em karaokê e trazer o nome da música; o artista ajuda a ordenar
function combina(titulo, m) {
  const t = ' ' + simples(titulo) + ' ';
  if (!/ (karaoke|videoke|playback|instrumental) /.test(t) || !t.includes(' ' + simples(m.musica) + ' ')) return 0;
  const nomes = simples(m.artista).split(' ').filter(p => p.length > 2);
  const achou = nomes.filter(p => t.includes(' ' + p + ' ')).length;
  return 1 + (nomes.length ? achou / nomes.length : 0) + (/ (karaoke|videoke) /.test(t) ? 0.5 : 0);
}
const segundos = iso => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
// público, liberado em outros sites, liberado no Brasil e com duração de música
function serve(v) {
  const r = v.contentDetails?.regionRestriction, s = segundos(v.contentDetails?.duration);
  return v.status?.privacyStatus === 'public' && v.status.embeddable === true && !r?.blocked?.includes('BR') && (!r?.allowed || r.allowed.includes('BR')) && s >= 90 && s <= 720 && v.contentDetails.contentRating?.ytRating !== 'ytAgeRestricted';
}

// cota gasta nesta execução: busca custa 100 unidades, o resto custa 1
let gasto = 0;
async function api(recurso, params) {
  gasto += recurso === 'search' ? 100 : 1;
  const r = await fetch(API + recurso + '?' + new URLSearchParams(params), { headers: { 'X-Goog-Api-Key': process.env.YOUTUBE_API_KEY || 'fornecida-pelo-ambiente' }, signal: AbortSignal.timeout(15000) });
  const d = await r.json();
  if (d.error) throw Object.assign(new Error(d.error.message.replace(/<[^>]*>/g, '')), { motivo: d.error.errors?.[0]?.reason });
  return d;
}
async function emParalelo(itens, n, f) {
  const fila = [...itens]; await Promise.all(Array.from({ length: n }, async () => { while (fila.length) await f(fila.shift()); }));
}

// true toca, false não toca, null não deu para saber (nesse caso ninguém é removido)
async function toca(id) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { signal: AbortSignal.timeout(12000) });
      if (r.ok) return { ok: true, titulo: (await r.json()).title };
      if ([400, 401, 403, 404].includes(r.status)) { if (i) return { ok: false, codigo: r.status }; continue; }
    } catch {}
  }
  return { ok: null };
}
async function conferir() {
  const musicas = ler(), estado = {}; let duvida = 0;
  await emParalelo([...new Set(musicas.flatMap(m => m.videos))], 6, async id => { estado[id] = await toca(id); });
  for (const m of musicas) {
    const antes = m.videos;
    m.videos = antes.filter(id => estado[id].ok !== false);
    for (const id of antes) {
      if (estado[id].ok === false) console.log(`fora: ${m.musica} ${id} (${estado[id].codigo})`);
      if (estado[id].ok === null) duvida++;
      if (estado[id].ok && !combina(estado[id].titulo, m)) console.log(`olhar: ${m.musica} | ${m.artista} <- ${id} "${estado[id].titulo}"`);
    }
    if (m.videos.length && m.videos.every(id => estado[id].ok)) m.verificado = hoje();
    if (!m.videos.length) m.verificado = null;
  }
  gravar(musicas); montar();
  console.log(`${musicas.length} músicas, ${musicas.filter(m => m.videos.length).length} com vídeo; ${duvida} vídeos sem resposta`);
}
async function procurarVideos(m, usados) {
  const b = await api('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', regionCode: 'BR', maxResults: 15, q: `${m.musica} ${m.artista} karaoke` });
  const ids = b.items.map(v => v.id.videoId); if (!ids.length) return [];
  const d = await api('videos', { part: 'snippet,status,contentDetails', id: ids.join(',') });
  return d.items.filter(v => serve(v) && !usados.has(v.id)).map(v => [v.id, combina(v.snippet.title, m)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, MAX_VIDEOS).map(x => x[0]);
}
async function buscar(limite = 90) {
  const musicas = ler(), faltam = musicas.filter(m => !m.videos.length).slice(0, limite), usados = new Set(musicas.flatMap(m => m.videos)); let parou = '';
  await emParalelo(faltam, 4, async m => {
    if (parou) return;
    try {
      m.videos = await procurarVideos(m, usados);
      m.videos.forEach(id => usados.add(id));
      if (m.videos.length) m.verificado = hoje(); else console.log(`sem vídeo: ${m.musica} | ${m.artista}`);
    } catch (e) { if (e.motivo) parou = e.message; else console.log(`falhou: ${m.musica}: ${e.message}`); }
  });
  gravar(musicas); montar();
  if (parou) { console.log('parou: ' + parou); process.exitCode = 1; }
  console.log(`${musicas.filter(m => m.videos.length).length} de ${musicas.length} músicas com vídeo`);
}

// ---- robô: roda todo dia, lê os envios dos canais de karaokê e só busca o que faltar
const LIMITES = { cota: 3000, meta: 2000, porEstilo: 400, porArtista: 30, canais: 60, paginas: 1200, buscas: 10 };
const CANAIS = path.join(RAIZ, 'ferramentas/canais.json'), chave = (m, a) => simples(m) + '|' + simples(a);
const lerCanais = () => fs.existsSync(CANAIS) ? JSON.parse(fs.readFileSync(CANAIS, 'utf8')) : [];
const gravarCanais = c => fs.writeFileSync(CANAIS, '[\n' + c.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');

// { 'nome simples': { artista, estilo, idioma } }; só entra música de artista conhecido, que é o que dá o estilo certo
function artistas(musicas = []) {
  const m = new Map();
  for (const [estilo, idiomas] of Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, 'artistas.json'), 'utf8'))))
    for (const [idioma, nomes] of Object.entries(idiomas)) for (const n of nomes) for (const x of n.split('|')) m.set(simples(x), { artista: n.split('|')[0], estilo, idioma });
  for (const x of musicas) if (!m.has(simples(x.artista))) m.set(simples(x.artista), { artista: x.artista, estilo: x.estilo, idioma: x.idioma });
  return m;
}
const MIUDAS = new Set('a o e as os de da do das dos em no na nos nas com por pra pro para que um uma the of and in on to la el y'.split(' '));
// \b do JavaScript não entende acento: "karaokê" terminaria no "k"
const RUIDO = /(?<![\p{L}\p{N}])(karaok[eê]s?|videok[eê]s?|playback|instrumental|vers[aã]o|version|com letras?|letras?|lyrics?|legendado|oficial|official|full hd|hd|4k|hq|tom original|original|ao vivo|sing along|minus one)(?![\p{L}\p{N}])/giu;
const DESCARTE = /(?<![\p{L}\p{N}])(medley|pot[ -]?pourr?i|pout[ -]?pourr?i|mix|top \d+|as melhores|os melhores|sele[cç][aã]o|colet[aâ]nea|playlist|cover|aula|como cantar|tutorial|rea[cç][aã]o|react|teaser|shorts?|ac[uú]stic[oa]|acoustic|piano|viol[aã]o|remix|tom (feminin|masculin|baix|alt|mais|abaixo|acima)\w*|(meio|\d) tom|semiton\w*|\d tons|parte \d|sem segunda voz|dueto)(?![\p{L}\p{N}])/iu;
// título de vídeo -> { musica, artista, estilo, idioma }, ou null quando sobra qualquer dúvida
function interpretar(titulo, conhecidos) {
  if (!/\b(karaok|videok)/i.test(titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) || DESCARTE.test(titulo)) return null;
  const partes = titulo.replace(/#\S+/g, ' ')
    .replace(/[([{]?\s*\b(no estilo d[eoa]s?|in the style of|(as )?made famous by)\b([^)\]}]*)[)\]}]?/gi, ' | $3 | ')
    .replace(/[([{]([^)\]}]*)[)\]}]/g, (tudo, dentro) => { RUIDO.lastIndex = 0; return RUIDO.test(dentro) ? ' | ' + dentro.replace(RUIDO, ' ') + ' | ' : conhecidos.has(simples(dentro)) ? ' | ' + dentro + ' | ' : tudo; })
    .replace(RUIDO, ' | ').split(/\s+[-–—~]\s+|\s*[|•·★♪♫🎤🎵🎶:]\s*|\s*["“”]\s*/u)
    .map(p => p.replace(/^[\s\-–—,.]+|[\s\-–—,]+$/g, '').replace(/\s+/g, ' ')).filter(p => simples(p).split(' ').some(w => w && w !== 'e' && w !== 'com' && w !== 'and'));
  const semConvidado = p => p.replace(/\s*[([]?\b(feat|ft|part|participa[cç][aã]o)\b.*$/i, '');
  const eArtista = partes.map(p => conhecidos.get(simples(semConvidado(p))));
  if (partes.length !== 2 || eArtista.filter(Boolean).length !== 1) return null;
  const quem = eArtista.find(Boolean); let musica = semConvidado(partes[eArtista[0] ? 1 : 0]).trim();
  if (!simples(musica) || musica.length > 60) return null;
  // título todo em maiúsculas ou minúsculas vira nome normal
  if (musica === musica.toUpperCase() || musica === musica.toLowerCase())
    musica = musica.toLowerCase().split(' ').map((p, i) => i && MIUDAS.has(p) ? p : p.replace(/\p{L}/u, l => l.toUpperCase())).join(' ');
  return { musica, artista: quem.artista, estilo: quem.estilo, idioma: quem.idioma };
}
const lotes = (l, n = 50) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));
async function detalhes(ids) {
  const r = new Map();
  for (const l of lotes(ids)) for (const v of (await api('videos', { part: 'snippet,status,contentDetails,statistics', id: l.join(','), maxResults: 50 })).items) r.set(v.id, v);
  return r;
}
// recebe a base e os canais, devolve os dois atualizados e o resumo; não lê nem grava arquivo
async function robo(musicas, canais, opcoes = {}) {
  const L = { ...LIMITES, ...opcoes }, dia = hoje(), conhecidos = artistas(musicas); gasto = 0;
  musicas = musicas.map(m => ({ ...m, videos: [...m.videos] })); canais = canais.map(c => ({ ...c }));
  const resumo = { novas: 0, preenchidas: 0, reservas: 0, mortos: 0, parou: '' };
  // 1. todo vídeo guardado é conferido de novo; sem essa resposta completa, nada muda
  const ids = [...new Set(musicas.flatMap(m => m.videos))], vivos = await detalhes(ids), mortos = ids.filter(id => !vivos.has(id) || !serve(vivos.get(id)));
  if (mortos.length > 10 && mortos.length > ids.length * .3) throw new Error(`${mortos.length} de ${ids.length} vídeos vieram como mortos: resposta estranha, nada foi alterado`);
  const fora = new Set(mortos), usados = new Set(ids); resumo.mortos = mortos.length;
  for (const m of musicas) { m.videos = m.videos.filter(id => !fora.has(id)); m.verificado = m.videos.length ? dia : null; }

  const indice = new Map(musicas.map(m => [chave(m.musica, m.artista), m])), conta = (campo, x) => musicas.filter(m => m[campo] === x).length;
  const quer = i => {
    const m = indice.get(chave(i.musica, i.artista));
    if (m) return m.videos.length < MAX_VIDEOS;
    return musicas.length < L.meta && conta('estilo', i.estilo) < L.porEstilo && conta('artista', i.artista) < L.porArtista;
  };
  const guardar = (i, id) => {
    let m = indice.get(chave(i.musica, i.artista));
    if (usados.has(id) || !quer(i)) return;
    if (!m) { m = { musica: i.musica, artista: i.artista, estilo: i.estilo, idioma: i.idioma, videos: [], verificado: dia }; musicas.push(m); indice.set(chave(i.musica, i.artista), m); resumo.novas++; }
    else if (!m.videos.length) resumo.preenchidas++; else resumo.reservas++;
    m.videos.push(id); m.verificado = dia; usados.add(id);
  };
  try {
    // 2. canal com dois vídeos bons na base é canal de karaokê: os envios dele passam a ser lidos
    const porCanal = {};
    for (const [id, v] of vivos) if (!fora.has(id)) porCanal[v.snippet.channelId] = (porCanal[v.snippet.channelId] || 0) + 1;
    for (const [id] of Object.entries(porCanal).filter(([id, n]) => n > 1 && !canais.some(c => c.id === id)).sort((a, b) => b[1] - a[1]).slice(0, Math.max(0, L.canais - canais.length))) canais.push({ id, pagina: '', completo: false });
    const envios = {};
    for (const l of lotes(canais)) for (const c of (await api('channels', { part: 'contentDetails', id: l.map(c => c.id).join(','), maxResults: 50 })).items || []) envios[c.id] = c.contentDetails.relatedPlaylists.uploads;
    // 3. a página mais nova de cada canal e depois as antigas, um pouco de cada canal, continuando de onde parou ontem
    const achados = new Map();
    const lerPagina = async (c, pagina) => {
      const d = await api('playlistItems', { part: 'snippet,contentDetails', playlistId: envios[c.id], maxResults: 50, ...(pagina && { pageToken: pagina }) });
      for (const v of d.items) { const id = v.contentDetails.videoId; if (!usados.has(id) && interpretar(v.snippet.title, conhecidos)) achados.set(id, 1); }
      return d.nextPageToken || '';
    };
    // os que passam pelo título são conferidos em lote; entre os que servem, os mais vistos entram primeiro
    const aproveitar = async () => {
      const bons = [...(await detalhes([...achados.keys()])).values()].filter(serve).sort((a, b) => (+b.statistics?.viewCount || 0) - (+a.statistics?.viewCount || 0));
      achados.clear();
      for (const v of bons) { const i = interpretar(v.snippet.title, conhecidos); if (i) guardar(i, v.id); }
      lidos = canais.map(c => ({ ...c }));
    };
    // se a cota acabar com páginas lidas e ainda não aproveitadas, elas são lidas de novo na próxima vez
    let paginas = 0, lidos = canais.map(c => ({ ...c })); const cabe = n => gasto + n + achados.size / 50 + 1 < L.cota, ativos = canais.filter(c => envios[c.id]);
    const semQuebrar = async (c, f) => { try { await f(); } catch (e) { if (/quota|rateLimit/i.test(e.motivo || '')) throw e; if (!e.motivo) throw e; c.pagina = ''; c.completo = e.motivo === 'playlistNotFound'; } };
    try {
      for (const c of ativos) if (cabe(1)) await semQuebrar(c, async () => { paginas++; const seguinte = await lerPagina(c, ''); if (!c.pagina && !c.completo) { c.pagina = seguinte; c.completo = !seguinte; } });
      await aproveitar();
      let resta = true;
      while (resta && musicas.length < L.meta) {
        resta = false;
        for (const c of ativos) if (!c.completo && c.pagina && paginas < L.paginas && cabe(1)) { resta = true; paginas++; await semQuebrar(c, async () => { c.pagina = await lerPagina(c, c.pagina); c.completo = !c.pagina; }); }
        await aproveitar();
      }
    } catch (e) { canais = lidos; throw e; }
    // 4. o que ainda está sem vídeo vai para a busca, poucas por dia porque cada uma custa 100. A vez roda com a data
    const faltam = musicas.filter(m => !m.videos.length), inicio = faltam.length ? Math.floor(Date.now() / 864e5) * L.buscas % faltam.length : 0;
    for (const m of [...faltam.slice(inicio), ...faltam.slice(0, inicio)].slice(0, L.buscas)) {
      if (gasto + 101 > L.cota) break;
      const achou = await procurarVideos(m, usados);
      if (achou.length) { m.videos = achou; m.verificado = dia; achou.forEach(id => usados.add(id)); resumo.preenchidas++; }
    }
  } catch (e) { if (!e.motivo) throw e; resumo.parou = e.message; }
  return { musicas, canais, resumo: { ...resumo, gasto, total: musicas.length, comVideo: musicas.filter(m => m.videos.length).length } };
}
async function rodarRobo() {
  const { musicas, canais, resumo: r } = await robo(ler(), lerCanais());
  gravar(musicas); gravarCanais(canais); montar(); escreverSql();
  console.log(`${r.total} músicas, ${r.comVideo} com vídeo. Hoje: ${r.novas} novas, ${r.preenchidas} ganharam vídeo, ${r.reservas} vídeos de reserva, ${r.mortos} vídeos mortos retirados. ${canais.length} canais, cota gasta: ${r.gasto}.`);
  if (r.parou) console.log('Parou antes do fim, e continua na próxima vez: ' + r.parou);
}

const texto = t => "'" + t.replace(/'/g, "''") + "'";
// carga que pode ser repetida: atualiza o que já existe e não apaga nada
function sql(musicas) {
  const v = musicas.flatMap(m => m.videos.map((id, i) => `(${[id, m.musica, m.artista].map(texto).join(', ')}, ${i + 1}, date ${texto(m.verificado)})`));
  return `-- Gerado de catalogo.json por: npm run base -- sql. Rode depois de 001_schema.sql.
set client_encoding = 'UTF8';
begin;
insert into karaoke.musicas (musica, artista, estilo, idioma) values
${musicas.map(m => `(${[m.musica, m.artista, m.estilo, m.idioma].map(texto).join(', ')})`).join(',\n')}
on conflict (lower(musica), lower(artista)) do update set estilo = excluded.estilo, idioma = excluded.idioma;
insert into karaoke.videos (youtube_id, musica_id, ordem, verificado_em)
select n.youtube_id, m.id, n.ordem, n.verificado_em
from (values
${v.join(',\n')}
) as n (youtube_id, musica, artista, ordem, verificado_em)
join karaoke.musicas m on lower(m.musica) = lower(n.musica) and lower(m.artista) = lower(n.artista)
on conflict (youtube_id) do update set musica_id = excluded.musica_id, ordem = excluded.ordem, ativo = true, verificado_em = excluded.verificado_em;
commit;
`;
}
const escreverSql = () => fs.writeFileSync(path.join(RAIZ, 'banco/002_musicas.sql'), sql(ler()));

module.exports = { sql, ler, embutida, combina, serve, segundos, simples, artistas, interpretar, robo, MARCA };
if (require.main === module) {
  const f = { montar, conferir, buscar, robo: rodarRobo, sql: escreverSql }[process.argv[2]];
  if (!f) { console.log('use: npm run base -- montar | conferir | buscar | robo | sql'); process.exitCode = 1; } else Promise.resolve(f()).catch(e => { console.error(e.message); process.exitCode = 1; });
}
