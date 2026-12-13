import crypto from 'crypto';
import { C, box } from '../lib/define.js';
import * as D from '../lib/fundata.js';
import { bag } from '../lib/fundata.js';
import { usage, pick, rnd, getJson, getBuf, clip, quotedText, digits, fmtDur } from '../lib/helpers.js';
import { bannerSvg, fakeChatImage } from '../services/media-logo.js';

const c = C('MISC');
const need = (x, u) => { if (!x.text) throw Object.assign(new Error('u'), { userMessage: `Usage: ${x.prefix}${x.name} ${u}` }); return x.text; };
const meme = (s) => encodeURIComponent(s.trim().replace(/_/g, '__').replace(/-/g, '--').replace(/ /g, '_').replace(/\?/g, '~q').replace(/%/g, '~p').replace(/#/g, '~h').replace(/\//g, '~s').replace(/"/g, "''")) || '_';
const MORSE = { a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....', i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.', q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-', y: '-.--', z: '--..', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', 0: '-----' };
const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris'.split(' ');
const ZODIAC = [['Capricorn', 1, 19], ['Aquarius', 2, 18], ['Pisces', 3, 20], ['Aries', 4, 19], ['Taurus', 5, 20], ['Gemini', 6, 20], ['Cancer', 7, 22], ['Leo', 8, 22], ['Virgo', 9, 22], ['Libra', 10, 22], ['Scorpio', 11, 21], ['Sagittarius', 12, 21], ['Capricorn', 12, 31]];

// Online sources go down sometimes: use the offline fallback if there is one, otherwise a friendly message.
const nextQuote = bag(D.quotes), nextJoke = bag(D.jokes), nextFact = bag(D.facts), nextAdvice = bag(D.fortunes);
const online = (fn, fallback) => async (x) => {
  try { return await fn(x); } catch (e) {
    if (fallback) return fallback(x);
    throw Object.assign(e, { userMessage: 'That service is not responding right now. Try again in a minute.' });
  }
};

export default [
  c('memegen', 'Make a meme: memegen <template> <top> | <bottom> (e.g. drake)', async (x) => {
    const [tpl, ...r] = x.args;
    if (!tpl) return x.reply(`Usage: ${x.prefix}memegen <template> <top> | <bottom>\nTemplates: drake, doge, buzz, fry, rollsafe, success, fine, disastergirl, cmm, spiderman`);
    const [t, b = ''] = r.join(' ').split('|');
    await x.send({ image: await getBuf(`https://api.memegen.link/images/${encodeURIComponent(tpl)}/${meme(t || '_')}/${meme(b || '_')}.png`) });
  }, { cooldown: 6000 }),
  c('fakechat', 'Fake chat screenshot (for fun): fakechat Name | msg1 | msg2', async (x) => {
    const [name, ...lines] = need(x, '<name> | <msg> | <msg>').split('|').map((s) => s.trim());
    if (!lines.length) return usage(x, '<name> | <msg> | <msg>');
    await x.send({ image: await fakeChatImage(name, lines), caption: '🎭 Fake chat (made with NECTA MD)' });
  }),
  c('banner', 'Make a banner: banner <title> | <subtitle>', async (x) => {
    const [t, s] = need(x, '<title> | <subtitle>').split('|').map((v) => v.trim());
    await x.send({ image: await bannerSvg(t, s) });
  }),
  c('password', 'Generate a strong password: password [length]', (x) => {
    const n = Math.min(64, Math.max(8, Number(x.args[0]) || 16));
    const set = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?';
    return x.reply(`🔐 \`${Array.from(crypto.randomBytes(n), (b) => set[b % set.length]).join('')}\``);
  }),
  c('todo', 'Personal todo list: todo add|list|done <n>|clear', (x) => {
    const l = (x.db.data.todos[x.num] ||= []), [a, ...r] = x.args;
    if (a === 'add' && r.length) { l.push({ t: r.join(' '), d: false }); x.db.write(); return x.reply('✅ Added.'); }
    if (a === 'done') { const i = Number(r[0]) - 1; if (!l[i]) return x.reply('No such item.'); l[i].d = true; x.db.write(); return x.reply('✅ Done.'); }
    if (a === 'clear') { x.db.data.todos[x.num] = []; x.db.write(); return x.reply('🧹 Cleared.'); }
    return x.reply(l.length ? box('TODO', l.map((v, i) => `${i + 1}. ${v.d ? '✅' : '⬜'} ${v.t}`)) : `Empty. ${x.prefix}todo add <task>`);
  }),
  c('poll', 'Create a poll: poll Question | opt1 | opt2 ...', async (x) => {
    const [q, ...o] = need(x, 'Question | a | b').split('|').map((s) => s.trim()).filter(Boolean);
    if (o.length < 2) return usage(x, 'Question | a | b');
    await x.sock.sendMessage(x.jid, { poll: { name: q, values: o.slice(0, 12), selectableCount: 1 } });
  }),
  c('afk', 'Set yourself AFK', (x) => { x.db.data.afk[x.num] = { reason: x.text || 'away', since: Date.now() }; x.db.write(); return x.reply(`💤 AFK: ${x.text || 'away'}`); }),
  c('note', 'Save notes: note save <name> <text> | get <name> | list | del <name>', (x) => {
    const n = (x.db.data.notes[x.num] ||= {}), [a, k, ...r] = x.args;
    if (a === 'save' && k && r.length) { n[k] = r.join(' '); x.db.write(); return x.reply('✅ Saved.'); }
    if (a === 'get') return x.reply(n[k] ?? 'No such note.');
    if (a === 'del') { delete n[k]; x.db.write(); return x.reply('🗑️ Deleted.'); }
    return x.reply(Object.keys(n).length ? `📝 ${Object.keys(n).join(', ')}` : 'No notes yet.');
  }),
  c('quote', 'Random quote', online(async (x) => { const q = (await getJson('https://zenquotes.io/api/random'))[0]; return x.reply(`💬 “${q.q}”\n— ${q.a}`); }, (x) => x.reply(`💬 ${nextQuote()}`))),
  c('joke', 'Random joke', online(async (x) => {
    const d = await getJson('https://v2.jokeapi.dev/joke/Any?safe-mode');
    if (!d.joke && !d.setup) throw new Error('empty');
    return x.reply(`😂 ${d.joke || `${d.setup}\n\n${d.delivery}`}`);
  }, (x) => x.reply(`😂 ${nextJoke()}`))),
  c('fact', 'Random fact', online(async (x) => x.reply(`🧠 ${(await getJson('https://uselessfacts.jsph.pl/api/v2/facts/random')).text}`), (x) => x.reply(`🧠 ${nextFact()}`))),
  c('advice', 'Random advice', online(async (x) => x.reply(`💡 ${(await getJson('https://api.adviceslip.com/advice')).slip.advice}`), (x) => x.reply(`💡 ${nextAdvice()}`))),
  c('cat', 'Random cat picture', online(async (x) => x.send({ image: { url: (await getJson('https://api.thecatapi.com/v1/images/search'))[0].url }, caption: '🐱' }))),
  c('dog', 'Random dog picture', online(async (x) => x.send({ image: { url: (await getJson('https://dog.ceo/api/breeds/image/random')).message }, caption: '🐶' }))),
  c('meme', 'Random meme', online(async (x) => {
    for (let i = 0; i < 3; i++) { const d = await getJson('https://meme-api.com/gimme'); if (!d.nsfw) return x.send({ image: { url: d.url }, caption: d.title }); }
    return x.reply('Could not find a safe meme, try again.');
  })),
  c('weather', 'Weather: weather <city>', async (x) => {
    const city = need(x, '<city>');
    try {
      const d = await getJson(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, { timeout: 12000 });
      const n = d.current_condition[0], a = d.nearest_area[0];
      return x.reply(`🌤️ *${a.areaName[0].value}, ${a.country[0].value}*\n${n.weatherDesc[0].value}\n🌡️ ${n.temp_C}°C (feels ${n.FeelsLikeC}°C)\n💧 ${n.humidity}% • 💨 ${n.windspeedKmph} km/h`);
    } catch { /* backup source below */ }
    const g = (await getJson('https://geocoding-api.open-meteo.com/v1/search', { params: { name: city, count: 1 } })).results?.[0];
    if (!g) return x.reply('City not found. Try the city name only, e.g. weather Harare');
    const w = (await getJson('https://api.open-meteo.com/v1/forecast', { params: { latitude: g.latitude, longitude: g.longitude, current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code' } })).current;
    const WMO = { 0: 'Clear sky', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Rain showers', 81: 'Rain showers', 82: 'Violent showers', 95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Thunderstorm with hail' };
    return x.reply(`🌤️ *${g.name}, ${g.country}*\n${WMO[w.weather_code] || 'Unknown'}\n🌡️ ${w.temperature_2m}°C (feels ${w.apparent_temperature}°C)\n💧 ${w.relative_humidity_2m}% • 💨 ${w.wind_speed_10m} km/h`);
  }),
  c('currency', 'Convert: currency 100 USD ZWL', async (x) => {
    const [amt, from, to] = x.args;
    if (!amt || !from || !to) return usage(x, '<amount> <FROM> <TO>');
    const d = await getJson(`https://open.er-api.com/v6/latest/${from.toUpperCase()}`);
    const r = d.rates?.[to.toUpperCase()];
    return x.reply(r ? `💱 ${amt} ${from.toUpperCase()} = *${(Number(amt) * r).toFixed(2)} ${to.toUpperCase()}*` : 'Unknown currency code.');
  }),
  c('crypto', 'Crypto price: crypto btc | ethereum | sol', async (x) => {
    const SYM = { btc: 'bitcoin', eth: 'ethereum', usdt: 'tether', bnb: 'binancecoin', sol: 'solana', xrp: 'ripple', doge: 'dogecoin', ada: 'cardano', ton: 'the-open-network', trx: 'tron', ltc: 'litecoin', dot: 'polkadot', matic: 'matic-network', shib: 'shiba-inu' };
    const raw = (x.args[0] || 'bitcoin').toLowerCase(), id = SYM[raw] || raw;
    const d = (await getJson('https://api.coingecko.com/api/v3/simple/price', { params: { ids: id, vs_currencies: 'usd', include_24hr_change: true } }))[id];
    const ch = d?.usd_24h_change;
    return x.reply(d ? `🪙 ${id}: *$${d.usd.toLocaleString()}*${typeof ch === 'number' ? ` (${ch >= 0 ? '▲' : '▼'} ${Math.abs(ch).toFixed(2)}% in 24h)` : ''}` : 'Unknown coin. Try btc, eth, sol, doge or a full name like bitcoin.');
  }),
  c('dictionary', 'Define a word', async (x) => {
    const d = await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(need(x, '<word>'))}`, { validateStatus: (s) => s < 500 });
    if (!Array.isArray(d)) return x.reply('Word not found.');
    return x.reply(`📚 *${d[0].word}* ${d[0].phonetic || ''}\n${d[0].meanings.slice(0, 2).map((m) => `_${m.partOfSpeech}_: ${m.definitions[0].definition}`).join('\n')}`);
  }),
  c('translate', 'Translate: translate <lang code> <text> (or reply to a message)', async (x) => {
    const [l, ...r] = x.args, t = r.join(' ') || quotedText(x.msg);
    if (!l || !t) return usage(x, '<lang code, e.g. sn, zu, fr, es> <text>');
    try {
      const d = await getJson('https://translate.googleapis.com/translate_a/single', { params: { client: 'gtx', sl: 'auto', tl: l, dt: 't', q: t } });
      const out = d[0].map((p) => p[0]).join('');
      if (out) return x.reply(`🌍 ${out}${d[2] ? `\n_(from ${d[2]})_` : ''}`);
    } catch { /* backup below */ }
    const d = await getJson('https://api.mymemory.translated.net/get', { params: { q: t, langpair: `Autodetect|${l}` } });
    return x.reply(`🌍 ${d.responseData.translatedText}`);
  }),
  c('age', 'Age from birthdate: age 2001-05-17', (x) => {
    const b = new Date(x.args[0]);
    if (isNaN(b)) return usage(x, 'YYYY-MM-DD');
    const d = Date.now() - b, y = Math.floor(d / 31557600000);
    return x.reply(`🎂 ${y} years, ${Math.floor((d / 2629800000) % 12)} months (${Math.floor(d / 86400000).toLocaleString()} days)`);
  }),
  c('bmi', 'BMI: bmi <kg> <cm>', (x) => {
    const [w, h] = x.args.map(Number);
    if (!w || !h) return usage(x, '<kg> <cm>');
    const v = w / (h / 100) ** 2;
    return x.reply(`⚖️ BMI: *${v.toFixed(1)}* — ${v < 18.5 ? 'underweight' : v < 25 ? 'healthy range' : v < 30 ? 'overweight' : 'obese range'}\n_General guide only, not medical advice._`);
  }),
  c('zodiac', 'Zodiac sign: zodiac MM-DD', (x) => {
    const [m, d] = (x.args[0] || '').split(/[-/]/).map(Number);
    if (!m || !d) return usage(x, 'MM-DD');
    return x.reply(`♈ ${ZODIAC.find(([, mm, dd]) => m < mm || (m === mm && d <= dd))?.[0] || 'Capricorn'}`);
  }),
  c('lorem', 'Lorem ipsum: lorem [words]', (x) => x.reply(Array.from({ length: Math.min(200, Number(x.args[0]) || 40) }, () => pick(LOREM)).join(' ') + '.')),
  c('reversetext', 'Reverse text', (x) => x.reply([...need(x, '<text>')].reverse().join(''))),
  c('coinflip', 'Flip a coin', (x) => x.reply(`🪙 ${pick(['Heads', 'Tails'])}`)),
  c('dice', 'Roll dice: dice [sides]', (x) => x.reply(`🎲 ${rnd(1, Math.min(1000, Number(x.args[0]) || 6))}`)),
  c('choose', 'Pick one: choose a | b | c', (x) => { const o = need(x, 'a | b | c').split('|').map((s) => s.trim()).filter(Boolean); return x.reply(o.length > 1 ? `🎯 ${pick(o)}` : 'Give me at least two options separated by |'); }),
  c('countdown', 'Days until a date: countdown 2027-01-01', (x) => {
    const t = new Date(x.args[0]);
    if (isNaN(t)) return usage(x, 'YYYY-MM-DD');
    const s = (t - Date.now()) / 1000;
    return x.reply(s > 0 ? `⏳ ${fmtDur(s)} to go` : `That date was ${fmtDur(-s)} ago.`);
  }),
  c('timestamp', 'Unix time ↔ date', (x) => {
    const v = x.args[0];
    if (!v) return x.reply(`🕒 ${Math.floor(Date.now() / 1000)}`);
    return x.reply(/^\d+$/.test(v) ? new Date(Number(v) * (v.length > 11 ? 1 : 1000)).toISOString() : String(Math.floor(new Date(x.text) / 1000)));
  }),
  c('morse', 'Text → morse', (x) => x.reply([...need(x, '<text>').toLowerCase()].map((ch) => (ch === ' ' ? '/' : MORSE[ch] || '')).join(' '))),
  c('binary', 'Text ↔ binary', (x) => {
    const t = need(x, '<text|binary>');
    return x.reply(/^[01\s]+$/.test(t) ? t.trim().split(/\s+/).map((b) => String.fromCharCode(parseInt(b, 2))).join('') : [...t].map((ch) => ch.charCodeAt(0).toString(2).padStart(8, '0')).join(' '));
  }),
  c('leet', '1337 speak', (x) => x.reply(need(x, '<text>').replace(/[aeiost]/gi, (m) => ({ a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' }[m.toLowerCase()])))),
  c('tip', 'Tip calculator: tip <bill> [percent]', (x) => {
    const b = Number(x.args[0]), p = Number(x.args[1]) || 10;
    if (!b) return usage(x, '<bill> [percent]');
    return x.reply(`💵 Tip ${p}%: ${(b * p / 100).toFixed(2)}\nTotal: ${(b * (1 + p / 100)).toFixed(2)}`);
  }),
  c('wordcount', 'Count words/characters', (x) => {
    const t = x.text || quotedText(x.msg);
    return t ? x.reply(`📝 ${t.trim().split(/\s+/).length} words • ${t.length} characters`) : usage(x, '<text>');
  }),
];
