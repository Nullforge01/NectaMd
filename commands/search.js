import { C } from '../lib/define.js';
import { usage, getJson, clip, http } from '../lib/helpers.js';
import yts from 'yt-search';

const c = C('SEARCH');
const q = (x) => { if (!x.text) throw Object.assign(new Error('q'), { userMessage: `Usage: ${x.prefix}${x.name} <query>` }); return x.text; };

export default [
  c('wiki', 'Wikipedia summary', async (x) => {
    const d = await getJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(q(x))}`, { validateStatus: (s) => s < 500 });
    if (!d.extract) return x.reply('No article found.');
    return x.reply(`📖 *${d.title}*\n${clip(d.extract, 1500)}\n${d.content_urls?.desktop?.page || ''}`);
  }),
  c('anime', 'Anime info (MyAnimeList)', async (x) => {
    const a = (await getJson('https://api.jikan.moe/v4/anime', { params: { q: q(x), limit: 1 } })).data?.[0];
    if (!a) return x.reply('Not found.');
    const cap = `🎌 *${a.title}*\n⭐ ${a.score ?? 'n/a'} • ${a.type} • ${a.episodes ?? '?'} eps • ${a.status}\n\n${clip(a.synopsis || '', 700)}`;
    return a.images?.jpg?.image_url ? x.send({ image: { url: a.images.jpg.image_url }, caption: cap }) : x.reply(cap);
  }),
  c('manga', 'Manga info', async (x) => {
    const a = (await getJson('https://api.jikan.moe/v4/manga', { params: { q: q(x), limit: 1 } })).data?.[0];
    if (!a) return x.reply('Not found.');
    return x.reply(`📚 *${a.title}*\n⭐ ${a.score ?? 'n/a'} • ${a.type} • ${a.chapters ?? '?'} ch • ${a.status}\n\n${clip(a.synopsis || '', 700)}`);
  }),
  c('movie', 'Movie / TV info (OMDb with OMDB_KEY, otherwise TVmaze)', async (x) => {
    if (process.env.OMDB_KEY) {
      const m = await getJson('https://www.omdbapi.com/', { params: { apikey: process.env.OMDB_KEY, t: q(x) } }).catch(() => null);
      if (m?.Response === 'True') {
        const cap = `🎬 *${m.Title}* (${m.Year})\n⭐ IMDb ${m.imdbRating} • ${m.Runtime} • ${m.Genre}\n🎭 ${m.Actors}\n\n${clip(m.Plot || '', 600)}`;
        return m.Poster && m.Poster !== 'N/A' ? x.send({ image: { url: m.Poster }, caption: cap }) : x.reply(cap);
      }
    }
    const s = (await getJson('https://api.tvmaze.com/search/shows', { params: { q: q(x) } }))[0]?.show;
    if (!s) return x.reply('Not found.');
    const cap = `🎬 *${s.name}* (${(s.premiered || '').slice(0, 4)})\n⭐ ${s.rating?.average ?? 'n/a'} • ${(s.genres || []).join(', ')}\n\n${(s.summary || '').replace(/<[^>]+>/g, '').slice(0, 700)}`;
    return s.image?.medium ? x.send({ image: { url: s.image.medium }, caption: cap }) : x.reply(cap);
  }),
  c('lyrics', 'Song lyrics: lyrics <artist - title>', async (x) => {
    const r = (await getJson('https://lrclib.net/api/search', { params: { q: q(x) } }))[0];
    if (!r?.plainLyrics) return x.reply('Lyrics not found.');
    return x.reply(`🎵 *${r.trackName}* — ${r.artistName}\n\n${clip(r.plainLyrics, 3000)}`);
  }),
  c('github', 'GitHub user info', async (x) => {
    const u = await getJson(`https://api.github.com/users/${encodeURIComponent(q(x))}`, { validateStatus: (s) => s < 500 });
    if (!u.login) return x.reply('User not found.');
    return x.send({ image: { url: u.avatar_url }, caption: `🐙 *${u.login}* ${u.name ? `(${u.name})` : ''}\n${u.bio || ''}\nRepos: ${u.public_repos} • Followers: ${u.followers}\n${u.html_url}` });
  }),
  c('whois', 'Domain registration info (RDAP)', async (x) => {
    const d = await getJson(`https://rdap.org/domain/${encodeURIComponent(q(x))}`, { validateStatus: (s) => s < 500 });
    if (!d.ldhName) return x.reply('No record found.');
    const ev = (a) => d.events?.find((e) => e.eventAction === a)?.eventDate?.slice(0, 10) || 'n/a';
    return x.reply(`🌐 *${d.ldhName}*\nRegistered: ${ev('registration')}\nExpires: ${ev('expiration')}\nStatus: ${(d.status || []).join(', ')}\nNS: ${(d.nameservers || []).map((n) => n.ldhName).join(', ')}`);
  }),
  c('iplookup', 'IP / domain geolocation', async (x) => {
    const d = await getJson(`http://ip-api.com/json/${encodeURIComponent(q(x))}`);
    if (d.status !== 'success') return x.reply('Lookup failed.');
    return x.reply(`📍 ${d.query}\n${d.city}, ${d.regionName}, ${d.country}\nISP: ${d.isp}\nTZ: ${d.timezone}`);
  }, { aliases: ['ip-lookup'] }),
  c('npm', 'NPM package info', async (x) => {
    const d = await getJson(`https://registry.npmjs.org/${encodeURIComponent(q(x))}`, { validateStatus: (s) => s < 500 });
    if (!d['dist-tags']) return x.reply('Package not found.');
    return x.reply(`📦 *${d.name}* v${d['dist-tags'].latest}\n${d.description || ''}\nLicense: ${d.license || 'n/a'}\nhttps://npmjs.com/package/${d.name}`);
  }),
  c('country', 'Country facts', async (x) => {
    const d = (await getJson(`https://restcountries.com/v3.1/name/${encodeURIComponent(q(x))}`, { validateStatus: (s) => s < 500 }))[0];
    if (!d?.name) return x.reply('Country not found.');
    return x.reply(`${d.flag} *${d.name.common}*\nCapital: ${d.capital?.[0]}\nRegion: ${d.region}\nPopulation: ${d.population.toLocaleString()}\nCurrencies: ${Object.keys(d.currencies || {}).join(', ')}\nCalling code: ${d.idd?.root}${d.idd?.suffixes?.[0] || ''}`);
  }),
  c('pokemon', 'Pokémon info', async (x) => {
    const d = await getJson(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(q(x).toLowerCase())}`, { validateStatus: (s) => s < 500 });
    if (!d.name) return x.reply('Pokémon not found.');
    return x.send({ image: { url: d.sprites.other?.['official-artwork']?.front_default || d.sprites.front_default }, caption: `*${d.name}* #${d.id}\nTypes: ${d.types.map((t) => t.type.name).join(', ')}\nHeight ${d.height / 10}m • Weight ${d.weight / 10}kg\nHP ${d.stats[0].base_stat} • ATK ${d.stats[1].base_stat} • DEF ${d.stats[2].base_stat}` });
  }),
  c('urban', 'Urban Dictionary', async (x) => {
    const d = (await getJson('https://api.urbandictionary.com/v0/define', { params: { term: q(x) } })).list?.[0];
    if (!d) return x.reply('No definition.');
    return x.reply(`📘 *${d.word}*\n${clip(d.definition.replace(/[\[\]]/g, ''), 800)}\n\n_${clip(d.example.replace(/[\[\]]/g, ''), 300)}_`);
  }),
  c('bible', 'Bible verse: bible John 3:16', async (x) => {
    const d = await getJson(`https://bible-api.com/${encodeURIComponent(q(x))}`, { validateStatus: (s) => s < 500 });
    return x.reply(d.text ? `📖 *${d.reference}*\n${d.text.trim()}` : 'Verse not found.');
  }),
  c('ytsearch', 'Search YouTube', async (x) => {
    const r = (await yts(q(x))).videos.slice(0, 6);
    if (!r.length) return x.reply('No results.');
    return x.reply(r.map((v, i) => `${i + 1}. *${v.title}*\n   ${v.timestamp} • ${v.author.name}\n   ${v.url}`).join('\n\n'));
  }),
  c('dns', 'DNS lookup: dns <domain> [A|MX|TXT]', async (x) => {
    const [name, type = 'A'] = x.args;
    if (!name) return usage(x, '<domain> [A|AAAA|MX|TXT|NS]');
    const d = await getJson('https://cloudflare-dns.com/dns-query', { params: { name, type }, headers: { accept: 'application/dns-json' } });
    return x.reply(d.Answer?.length ? d.Answer.map((a) => a.data).join('\n') : 'No records.');
  }),
];
