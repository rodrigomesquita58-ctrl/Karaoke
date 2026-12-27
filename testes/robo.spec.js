const { test, expect } = require('@playwright/test');
const b = require('../ferramentas/base');
const conhecidos = b.artistas(b.ler()), le = t => { const i = b.interpretar(t, conhecidos); return i && `${i.musica} | ${i.artista} | ${i.estilo}`; };

test('entende os títulos que os canais de karaokê usam', () => {
  const E = 'Evidências | Chitãozinho & Xororó | Sertanejo';
  for (const t of ['Evidências - Chitãozinho & Xororó (Karaokê)', 'KARAOKÊ | EVIDÊNCIAS | CHITÃOZINHO E XORORÓ', 'Chitaozinho e Xororo - Evidências - Karaoke HD com letra', 'Karaokê Evidências (no estilo de Chitãozinho & Xororó)', 'Evidências (Versão Karaokê) Chitãozinho & Xororó', '🎤 Evidências - Chitãozinho & Xororó - Videokê #karaoke']) expect(le(t), t).toBe(E);
  expect(le('Karaoke I Will Survive (In The Style Of Gloria Gaynor)')).toBe('I Will Survive | Gloria Gaynor | Internacional');
  expect(le('Hey Jude - The Beatles | Karaoke Version | Lyrics')).toBe('Hey Jude | The Beatles | Internacional');
  expect(le('Vai Malandra (feat. MC Zaac) - Anitta KARAOKÊ')).toBe('Vai Malandra | Anitta | Pop');
  expect(le('Paralamas - Meu Erro (Karaokê)')).toBe('Meu Erro | Os Paralamas do Sucesso | Rock');
  expect(le('Aline Barros - Ressuscita-me [Playback e Karaokê]')).toBe('Ressuscita-me | Aline Barros | Gospel');
  expect(le('A NOITE DO MEU BEM - MAYSA - KARAOKÊ')).toBe('A Noite do Meu Bem | Maysa | MPB');
});

test('na dúvida, o título fica de fora', () => {
  for (const t of ['Evidências - Chitãozinho & Xororó (Ao Vivo)', 'Karaokê Evidências', 'Evidências - Cantor Que Ninguém Conhece - Karaokê', 'Legião Urbana - Medley Karaokê', 'Simone - Daniel - Karaokê', 'Tempo Perdido - Legião Urbana - Karaokê - Tom Feminino', 'Tempo Perdido - Legião Urbana (Karaokê Acústico)', 'Tempo Perdido - Legião Urbana - Karaokê 2 tons abaixo', 'Karaokê - Legião Urbana', 'Top 10 Karaokê - Legião Urbana', 'Tempo Perdido - Legião Urbana - Meu Canal - Karaokê', '']) expect(le(t), t).toBeNull();
});

test('artistas.json: cada nome tem um estilo só, e cobre os nove estilos', () => {
  const l = require('../ferramentas/artistas.json');
  expect(Object.keys(l)).toEqual(['Sertanejo', 'Pagode', 'Forró', 'MPB', 'Rock', 'Pop', 'Gospel', 'Infantil', 'Internacional']);
  const nomes = Object.values(l).flatMap(i => Object.values(i).flat()).flatMap(n => n.split('|')).map(b.simples);
  expect(nomes.filter((n, i) => !n || nomes.indexOf(n) !== i)).toEqual([]);
  for (const m of b.ler()) expect(Object.keys(l), m.musica).toContain(m.estilo);
});

// YouTube simulado: responde como a API oficial e conta o que foi pedido
const V = n => 'video' + String(n).padStart(6, '0');
function youtube({ videos, canais = {}, busca = {}, cota = Infinity, tokenVelho }) {
  const y = { pedidos: [], chaves: new Set() }; let gasto = 0;
  const erro = (reason, message) => ({ error: { message, errors: [{ reason }] } });
  const responde = (recurso, p) => {
    gasto += recurso === 'search' ? 100 : 1; if (gasto > cota) return erro('quotaExceeded', 'cota acabou');
    if (recurso === 'videos') { const ids = p.id.split(','); expect(ids.length).toBeLessThanOrEqual(50); return { items: ids.filter(i => videos[i]).map(i => ({ id: i, snippet: { title: videos[i].t, channelId: videos[i].c || 'C1' }, status: { privacyStatus: 'public', embeddable: videos[i].embed !== false }, contentDetails: { duration: 'PT4M', ...videos[i].d }, statistics: { viewCount: String(videos[i].n || 0) } })) }; }
    if (recurso === 'channels') return { items: p.id.split(',').filter(c => canais[c]).map(c => ({ id: c, contentDetails: { relatedPlaylists: { uploads: 'envios-' + c } } })) };
    if (recurso === 'playlistItems') {
      if (tokenVelho && p.pageToken === tokenVelho) return erro('invalidPageToken', 'página inválida');
      const paginas = canais[p.playlistId.slice(7)], i = +(p.pageToken || 0);
      return { items: paginas[i].map(id => ({ snippet: { title: videos[id].t }, contentDetails: { videoId: id } })), ...(paginas[i + 1] && { nextPageToken: String(i + 1) }) };
    }
    if (recurso === 'search') return { items: (busca[p.q] || []).map(videoId => ({ id: { videoId } })) };
  };
  y.fetch = async (url, o) => {
    const u = new URL(url), recurso = u.pathname.split('/').pop(), p = Object.fromEntries(u.searchParams);
    expect(url).not.toContain('key='); y.chaves.add(o.headers['X-Goog-Api-Key']); y.pedidos.push([recurso, p]);
    return { json: async () => responde(recurso, p) };
  };
  return y;
}
const comYoutube = async (y, f) => { const antes = global.fetch; global.fetch = y.fetch; try { return await f(); } finally { global.fetch = antes; } };
const M = (musica, artista, estilo, videos) => ({ musica, artista, estilo, idioma: 'pt', videos, verificado: videos.length ? '2026-01-01' : null });
const base = () => [M('Evidências', 'Chitãozinho & Xororó', 'Sertanejo', [V(1), V(2)]), M('Infiel', 'Marília Mendonça', 'Sertanejo', [V(3)]), M('Pais e Filhos', 'Legião Urbana', 'Rock', [])];
const videos = () => ({
  [V(1)]: { t: 'Evidências - Chitãozinho & Xororó - Karaokê' }, [V(2)]: { t: 'x', embed: false }, [V(3)]: { t: 'Infiel - Marília Mendonça - Karaokê' },
  [V(4)]: { t: 'Pais e Filhos - Legião Urbana - Karaokê' }, [V(5)]: { t: 'Oceano - Djavan - Karaokê', n: 10 }, [V(6)]: { t: 'OCEANO - DJAVAN (KARAOKÊ)', n: 90 },
  [V(7)]: { t: 'Asa Branca - Luiz Gonzaga - Karaokê', d: { regionRestriction: { blocked: ['BR'] } } }, [V(8)]: { t: 'Evidencias - Chitaozinho e Xororo - Karaokê' },
  [V(9)]: { t: 'Vlog do canal' }, [V(10)]: { t: 'Sozinho - Caetano Veloso - Karaokê' }, [V(11)]: { t: 'Garçom - Reginaldo Rossi - Karaokê', d: { contentRating: { ytRating: 'ytAgeRestricted' } } },
});
const canais = () => ({ C1: [[V(4), V(5), V(6), V(9)], [V(7), V(8), V(11)], [V(10)]] });

test('robô: tira morto, preenche quem falta, acrescenta novas e não repete', async () => {
  const y = youtube({ videos: videos(), canais: canais() }), original = base();
  const r = await comYoutube(y, () => b.robo(original, []));
  const de = n => r.musicas.find(m => m.musica === n);
  expect(de('Evidências').videos).toEqual([V(1), V(8)]); expect(de('Pais e Filhos').videos).toEqual([V(4)]);
  // a mesma música em dois vídeos vira uma só, com o mais visto na frente
  expect(de('Oceano')).toEqual({ musica: 'Oceano', artista: 'Djavan', estilo: 'MPB', idioma: 'pt', videos: [V(6), V(5)], verificado: new Date().toISOString().slice(0, 10) });
  expect(r.musicas.map(m => m.musica)).toEqual(['Evidências', 'Infiel', 'Pais e Filhos', 'Oceano', 'Sozinho']);
  expect(r.resumo).toMatchObject({ novas: 2, preenchidas: 1, reservas: 2, mortos: 1, parou: '', total: 5, comVideo: 5 });
  expect(r.canais).toEqual([{ id: 'C1', pagina: '', completo: true }]);
  // nenhuma busca, que custa 100, e a base recebida não é mexida
  expect(y.pedidos.filter(p => p[0] === 'search')).toEqual([]); expect(r.resumo.gasto).toBeLessThan(10); expect(original).toEqual(base());
  // no dia seguinte, sem novidade, só lê a página mais nova
  const y2 = youtube({ videos: videos(), canais: canais() }), r2 = await comYoutube(y2, () => b.robo(r.musicas, r.canais));
  expect(r2.musicas).toEqual(r.musicas); expect(y2.pedidos.filter(p => p[0] === 'playlistItems')).toHaveLength(1);
});

test('robô: para na cota, guarda o que conferiu e continua depois', async () => {
  const y = youtube({ videos: videos(), canais: canais(), cota: 4 }), r = await comYoutube(y, () => b.robo(base(), []));
  expect(r.resumo.parou).toBe('cota acabou'); expect(r.musicas.map(m => m.musica)).toContain('Oceano'); expect(r.musicas.map(m => m.musica)).not.toContain('Sozinho');
  const depois = await comYoutube(youtube({ videos: videos(), canais: canais() }), () => b.robo(r.musicas, r.canais));
  expect(depois.musicas.map(m => m.musica)).toContain('Sozinho');
  // cota que acaba em qualquer ponto não perde música: no dia seguinte tudo entra
  for (let cota = 1; cota < 9; cota++) {
    const um = await comYoutube(youtube({ videos: videos(), canais: canais(), cota }), () => b.robo(base(), []));
    const dois = await comYoutube(youtube({ videos: videos(), canais: canais() }), () => b.robo(um.musicas, um.canais));
    expect(dois.musicas.map(m => m.musica).sort(), 'cota ' + cota).toEqual(['Evidências', 'Infiel', 'Oceano', 'Pais e Filhos', 'Sozinho']);
  }
  // o teto próprio também vale: sobra cota para as buscas das TVs
  const baixo = await comYoutube(youtube({ videos: videos(), canais: canais() }), () => b.robo(base(), [], { cota: 5 }));
  expect(baixo.resumo.gasto).toBeLessThanOrEqual(5);
});

test('robô: só busca o que as listas não trouxeram, dentro do limite do dia', async () => {
  const v = { ...videos(), [V(20)]: { t: 'Epitáfio - Titãs - Karaokê' }, [V(21)]: { t: 'Epitáfio ao vivo' } };
  const y = youtube({ videos: v, canais: { C1: [[V(9)]] }, busca: { 'Epitáfio Titãs karaoke': [V(21), V(20)] } });
  const r = await comYoutube(y, () => b.robo([M('Epitáfio', 'Titãs', 'Rock', []), M('Evidências', 'Chitãozinho & Xororó', 'Sertanejo', [V(1), V(3)])], []));
  expect(r.musicas[0].videos).toEqual([V(20)]); expect(y.pedidos.filter(p => p[0] === 'search')).toHaveLength(1);
  const muitas = youtube({ videos: v }), sem = Array.from({ length: 30 }, (_, i) => M('Falta ' + i, 'Titãs', 'Rock', []));
  await comYoutube(muitas, () => b.robo(sem, [])); expect(muitas.pedidos.filter(p => p[0] === 'search')).toHaveLength(10);
});

test('robô: resposta estranha ou chave errada não apaga a base', async () => {
  const muitos = Array.from({ length: 40 }, (_, i) => M('M ' + i, 'Titãs', 'Rock', [V(100 + i)]));
  await expect(comYoutube(youtube({ videos: {} }), () => b.robo(muitos, []))).rejects.toThrow('nada foi alterado');
  await expect(comYoutube(youtube({ videos: videos(), cota: 0 }), () => b.robo(base(), []))).rejects.toThrow('cota acabou');
});

test('robô: respeita os tetos e se recupera de página vencida', async () => {
  const nomes = r => r.musicas.slice(3).map(m => m.musica);
  expect(nomes(await comYoutube(youtube({ videos: videos(), canais: canais() }), () => b.robo(base(), [], { meta: 4 })))).toEqual(['Oceano']);
  expect(nomes(await comYoutube(youtube({ videos: videos(), canais: canais() }), () => b.robo(base(), [], { porEstilo: 1 })))).toEqual(['Oceano']);
  const r = await comYoutube(youtube({ videos: videos(), canais: canais(), tokenVelho: 'velho' }), () => b.robo(base(), [{ id: 'C1', pagina: 'velho', completo: false }]));
  expect(r.resumo.parou).toBe(''); expect(nomes(r)).toContain('Oceano'); expect(r.canais[0].pagina).not.toBe('velho');
});
