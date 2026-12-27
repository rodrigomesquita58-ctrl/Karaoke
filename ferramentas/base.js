// Cuida da base de músicas (catalogo.json).
//   npm run base -- montar    copia a base para dentro de karaoke.html
//   npm run base -- conferir  tira os vídeos que não existem mais ou não tocam fora do YouTube (sem chave)
//   npm run base -- buscar    procura vídeo para as músicas que não têm (usa a YouTube Data API)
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
  return v.status?.privacyStatus === 'public' && v.status.embeddable === true && !r?.blocked?.includes('BR') && (!r?.allowed || r.allowed.includes('BR')) && s >= 90 && s <= 720;
}

async function api(recurso, params) {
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
async function buscar(limite = 90) {
  const musicas = ler(), faltam = musicas.filter(m => !m.videos.length).slice(0, limite), usados = new Set(musicas.flatMap(m => m.videos)); let parou = '';
  await emParalelo(faltam, 4, async m => {
    if (parou) return;
    try {
      const b = await api('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', regionCode: 'BR', maxResults: 15, q: `${m.musica} ${m.artista} karaoke` });
      const ids = b.items.map(v => v.id.videoId); if (!ids.length) return;
      const d = await api('videos', { part: 'snippet,status,contentDetails', id: ids.join(',') });
      m.videos = d.items.filter(v => serve(v) && !usados.has(v.id)).map(v => [v.id, combina(v.snippet.title, m)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, MAX_VIDEOS).map(x => x[0]);
      m.videos.forEach(id => usados.add(id));
      if (m.videos.length) m.verificado = hoje(); else console.log(`sem vídeo: ${m.musica} | ${m.artista}`);
    } catch (e) { if (e.motivo) parou = e.message; else console.log(`falhou: ${m.musica}: ${e.message}`); }
  });
  gravar(musicas); montar();
  if (parou) { console.log('parou: ' + parou); process.exitCode = 1; }
  console.log(`${musicas.filter(m => m.videos.length).length} de ${musicas.length} músicas com vídeo`);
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

module.exports = { sql,  ler, embutida, combina, serve, segundos, simples, MARCA };
if (require.main === module) {
  const f = { montar, conferir, buscar, sql: escreverSql }[process.argv[2]];
  if (!f) { console.log('use: npm run base -- montar | conferir | buscar | sql'); process.exitCode = 1; } else Promise.resolve(f()).catch(e => { console.error(e.message); process.exitCode = 1; });
}
