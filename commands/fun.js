import { C } from '../lib/define.js';
import { usage, pick, rnd, getJson, getBuf, targets, tag, digits } from '../lib/helpers.js';
import { gifToMp4, hasFfmpeg } from '../services/media-audio.js';
import { sharp } from '../services/media-image.js';
import * as D from '../lib/fundata.js';
import { bag } from '../lib/fundata.js';

const c = C('FUN');
const who = (x) => { const t = targets(x.msg, x.args); return t.length ? t[0] : null; };
const ICON = { pickup: '💘', rizz: '😎', compliment: '🌸', truth: '🤔', dare: '🔥', wyr: '🤷', fortune: '🥠', joke: '😂', fact: '🧠', quote: '💬' };
const listCmd = (name, desc, items) => {
  const next = bag(items); // shuffled: no repeats until every line has been used
  return c(name, desc, (x) => x.reply(`${ICON[name] ? ICON[name] + ' ' : ''}${next()}`));
};
const meter = (name, label, emoji) =>
  c(name, `${label} meter`, (x) => {
    const t = who(x), n = rnd(0, 100);
    return x.reply(`${emoji} ${t ? tag(t) : 'You'}: *${label}* ${n}%\n${'█'.repeat(Math.round(n / 10))}${'░'.repeat(10 - Math.round(n / 10))}`, { mentions: t ? [t] : [] });
  });
// Reaction GIF: waifu.pics first, nekos.best as backup.
async function reactionUrl(name) {
  try { const d = await getJson(`https://api.waifu.pics/sfw/${name}`); if (d?.url) return d.url; } catch { /* try the backup */ }
  try { const d = await getJson(`https://nekos.best/api/v2/${name}`); if (d?.results?.[0]?.url) return d.results[0].url; } catch { /* none left */ }
  return null;
}
const react = (name, past) =>
  c(name, `${name} someone with an anime reaction`, async (x) => {
    const t = who(x);
    const url = await reactionUrl(name);
    if (!url) throw Object.assign(new Error('no gif'), { userMessage: 'Could not fetch a reaction right now. Try again in a moment.' });
    const buf = await getBuf(url);
    const caption = t ? `${tag(x.sender)} ${past} ${tag(t)}` : `${tag(x.sender)} ${past} everyone`;
    const opts = { caption, mentions: [x.sender, ...(t ? [t] : [])] };
    // 1) moving clip (WhatsApp plays an mp4 as a GIF)  2) still frame  3) the raw file
    if (hasFfmpeg()) {
      try { return await x.send({ video: await gifToMp4(buf), gifPlayback: true, ...opts }); } catch { /* fall through */ }
    }
    try { return await x.send({ image: await sharp(buf).png().toBuffer(), ...opts }); } catch { /* fall through */ }
    return x.send({ image: buf, ...opts });
  }, { cooldown: 5000 });

const FLIP = { a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z', '?': '¿', '!': '¡', '.': '˙', ',': "'" };
const txt = (name, desc, fn) => c(name, desc, (x) => (x.text ? x.reply(fn(x.text)) : usage(x, '<text>')));

const nextRoast = bag(D.roasts);

export default [
  c('roast', 'Friendly roast (mention someone)', (x) => {
    const t = who(x);
    const r = nextRoast();
    return x.reply(`🔥 ${t ? tag(t) + ', ' : ''}${r}\n_(all in good fun)_`, { mentions: t ? [t] : [] });
  }),
  c('ship', 'Love compatibility: ship @a @b', (x) => {
    const t = targets(x.msg, x.args), a = t[0] || x.sender, b = t[1] || (t[0] ? x.sender : null);
    if (!b) return usage(x, '@user [@user]');
    const n = rnd(1, 100);
    return x.reply(`💘 ${tag(a)} + ${tag(b)} = *${n}%*\n${n > 80 ? 'Soulmates! 💍' : n > 50 ? 'There is a spark ✨' : n > 25 ? 'Maybe as friends 🙂' : 'Not meant to be 💔'}`, { mentions: [a, b] });
  }),
  listCmd('rizz', 'Get some rizz', D.rizz),
  c('8ball', 'Ask the magic 8-ball', (x) => (x.text ? x.reply(`🎱 ${pick(['Yes, definitely.', 'It is certain.', 'Most likely.', 'Ask again later.', 'Cannot predict now.', "Don't count on it.", 'My sources say no.', 'Very doubtful.', 'Outlook good.'])}`) : usage(x, '<question>'))),
  c('horoscope', 'Daily horoscope: horoscope <sign>', (x) => {
    const s = (x.args[0] || '').toLowerCase();
    const signs = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
    if (!signs.includes(s)) return x.reply(`Signs: ${signs.join(', ')}`);
    return x.reply(`🔮 *${s[0].toUpperCase() + s.slice(1)}*\nLucky number: ${rnd(1, 99)}\nMood: ${pick(['bold', 'calm', 'curious', 'restless', 'inspired'])}\n${pick(['A small risk pays off today.', 'Listen more than you speak.', 'Someone from your past reaches out.', 'Finish what you started.', 'Treat yourself, you earned it.'])}\n_(for entertainment only)_`);
  }),
  react('hug', 'hugs'), react('kiss', 'kisses'), react('pat', 'pats'), react('slap', 'slaps'),
  react('cuddle', 'cuddles'), react('cry', 'is crying with'), react('dance', 'dances with'), react('wave', 'waves at'),
  react('bonk', 'bonks'), react('poke', 'pokes'), react('highfive', 'high-fives'),
  listCmd('pickup', 'Pickup line', D.pickups),
  listCmd('compliment', 'Get a compliment', D.compliments),
  listCmd('truth', 'Truth question', D.truths),
  listCmd('dare', 'Dare', D.dares),
  listCmd('wyr', 'Would you rather', D.wyrs),
  meter('simp', 'simp', '💞'), meter('crush', 'crush', '😍'), meter('cute', 'cuteness', '🥰'), meter('iq', 'IQ (for fun)', '🧠'),
  meter('luck', 'luck', '🍀'), meter('vibecheck', 'vibe', '✨'),
  c('nickname', 'Random nickname generator', (x) => x.reply(`🏷️ ${pick(['Captain', 'Professor', 'Sir', 'Lord', 'Agent', 'Baron'])} ${pick(['Chaos', 'Pixel', 'Thunder', 'Waffle', 'Turbo', 'Shadow', 'Nugget'])}`)),
  listCmd('fortune', 'Fortune cookie', D.fortunes),
  c('rate', 'Rate anything out of 10', (x) => (x.text ? x.reply(`⭐ I rate *${x.text}* a ${rnd(1, 10)}/10`) : usage(x, '<thing>'))),
  txt('emojify', 'Add emojis between words', (t) => t.split(/\s+/).map((w) => `${w} ${pick(['😂', '🔥', '✨', '💀', '😎', '🙌', '👀'])}`).join(' ')),
  txt('mock', 'sPoNgEbOb CaSe', (t) => [...t].map((ch, i) => (i % 2 ? ch.toUpperCase() : ch.toLowerCase())).join('')),
  txt('uwu', 'UwU-ify text', (t) => t.replace(/[rl]/g, 'w').replace(/[RL]/g, 'W').replace(/n([aeiou])/g, 'ny$1') + ' uwu'),
  txt('clap', 'Add 👏 between 👏 words', (t) => t.split(/\s+/).join(' 👏 ')),
  react('smug', 'smirks at'), react('blush', 'blushes at'), react('wink', 'winks at'),
  txt('fliptext', 'Flip text upside down', (t) => [...t.toLowerCase()].map((ch) => FLIP[ch] || ch).reverse().join('')),
  txt('shout', 'S H O U T text', (t) => [...t.toUpperCase()].join(' ') + '!!!'),
  react('bite', 'bites'), react('yeet', 'yeets'), react('smile', 'smiles at'), react('happy', 'is happy with'),
  react('handhold', 'holds hands with'), react('nom', 'nibbles'), react('lick', 'licks'),
];
