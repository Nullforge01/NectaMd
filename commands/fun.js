import { C } from '../lib/define.js';
import { usage, pick, rnd, getJson, getBuf, targets, tag, digits } from '../lib/helpers.js';
import { gifToMp4, hasFfmpeg } from '../services/media/audio.js';

const c = C('FUN');
const who = (x) => { const t = targets(x.msg, x.args); return t.length ? t[0] : null; };
const listCmd = (name, desc, items) => c(name, desc, (x) => x.reply(pick(items)));
const meter = (name, label, emoji) =>
  c(name, `${label} meter`, (x) => {
    const t = who(x), n = rnd(0, 100);
    return x.reply(`${emoji} ${t ? tag(t) : 'You'}: *${label}* ${n}%\n${'█'.repeat(Math.round(n / 10))}${'░'.repeat(10 - Math.round(n / 10))}`, { mentions: t ? [t] : [] });
  });
const react = (name, past) =>
  c(name, `${name} someone with an anime reaction`, async (x) => {
    const t = who(x), d = await getJson(`https://api.waifu.pics/sfw/${name}`);
    const cap = t ? `${tag(x.sender)} ${past} ${tag(t)}` : `${tag(x.sender)} ${past} everyone`;
    const opts = { caption: cap, mentions: [x.sender, ...(t ? [t] : [])] };
    if (hasFfmpeg() && d.url.endsWith('.gif')) {
      try { return await x.send({ video: await gifToMp4(await getBuf(d.url), 'gif'), gifPlayback: true, ...opts }); } catch { /* fall back to still */ }
    }
    return x.send({ image: { url: d.url }, ...opts });
  }, { cooldown: 5000 });

const FLIP = { a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z', '?': '¿', '!': '¡', '.': '˙', ',': "'" };
const txt = (name, desc, fn) => c(name, desc, (x) => (x.text ? x.reply(fn(x.text)) : usage(x, '<text>')));

export default [
  c('roast', 'Friendly roast (mention someone)', (x) => {
    const t = who(x);
    const r = pick(["You're the reason the shampoo bottle has instructions.", 'You bring everyone so much joy… when you leave the room.', "You're proof that evolution can go in reverse.", 'I would explain it to you, but I left my crayons at home.', 'Your WiFi password is probably password123.', "You're like a cloud: when you disappear, it's a beautiful day.", 'You have the energy of a phone at 1% with no charger.']);
    return x.reply(`🔥 ${t ? tag(t) + ', ' : ''}${r}\n_(all in good fun)_`, { mentions: t ? [t] : [] });
  }),
  c('ship', 'Love compatibility: ship @a @b', (x) => {
    const t = targets(x.msg, x.args), a = t[0] || x.sender, b = t[1] || (t[0] ? x.sender : null);
    if (!b) return usage(x, '@user [@user]');
    const n = rnd(1, 100);
    return x.reply(`💘 ${tag(a)} + ${tag(b)} = *${n}%*\n${n > 80 ? 'Soulmates! 💍' : n > 50 ? 'There is a spark ✨' : n > 25 ? 'Maybe as friends 🙂' : 'Not meant to be 💔'}`, { mentions: [a, b] });
  }),
  listCmd('rizz', 'Get some rizz', ['Are you a magician? Because whenever I look at you, everyone else disappears.', 'Do you have a map? I keep getting lost in your eyes.', 'Is your name Google? Because you have everything I have been searching for.', "I'm not a photographer, but I can picture us together.", 'Are you WiFi? Because I am feeling a connection.']),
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
  listCmd('pickup', 'Pickup line', ['Are you a parking ticket? Because you have FINE written all over you.', 'Do you believe in love at first sight, or should I walk by again?', 'If you were a vegetable you would be a cute-cumber.', 'Is it hot in here or is it just you?']),
  listCmd('compliment', 'Get a compliment', ['You light up every chat you join.', 'Your ideas are seriously impressive.', 'You make hard things look easy.', 'You are the kind of person people are glad to know.', 'Your kindness is contagious.']),
  listCmd('truth', 'Truth question', ['What is your most embarrassing moment?', 'What is a secret talent nobody knows?', 'What is the last lie you told?', 'Who was your first crush?', 'What is your biggest fear?', 'What is the worst gift you ever received?']),
  listCmd('dare', 'Dare', ['Send a voice note singing the chorus of your favourite song.', 'Change your status to "I love potatoes" for an hour.', 'Text the 5th contact "I miss you" (then explain).', 'Speak only in rhymes for the next 10 minutes.', 'Send your most recent photo.']),
  listCmd('wyr', 'Would you rather', ['Would you rather have unlimited data or unlimited airtime?', 'Would you rather fly or be invisible?', 'Would you rather never use WhatsApp again or never use Instagram again?', 'Would you rather always be 10 min late or 20 min early?', 'Would you rather talk to animals or speak every human language?']),
  meter('simp', 'simp', '💞'), meter('crush', 'crush', '😍'), meter('cute', 'cuteness', '🥰'), meter('iq', 'IQ (for fun)', '🧠'),
  meter('luck', 'luck', '🍀'), meter('vibecheck', 'vibe', '✨'),
  c('nickname', 'Random nickname generator', (x) => x.reply(`🏷️ ${pick(['Captain', 'Professor', 'Sir', 'Lord', 'Agent', 'Baron'])} ${pick(['Chaos', 'Pixel', 'Thunder', 'Waffle', 'Turbo', 'Shadow', 'Nugget'])}`)),
  listCmd('fortune', 'Fortune cookie', ['A pleasant surprise is waiting for you.', 'Your hard work will soon be rewarded.', 'A new door opens when you stop knocking on the old one.', 'Good things come to those who ship.']),
  c('rate', 'Rate anything out of 10', (x) => (x.text ? x.reply(`⭐ I rate *${x.text}* a ${rnd(1, 10)}/10`) : usage(x, '<thing>'))),
  txt('emojify', 'Add emojis between words', (t) => t.split(/\s+/).map((w) => `${w} ${pick(['😂', '🔥', '✨', '💀', '😎', '🙌', '👀'])}`).join(' ')),
  txt('mock', 'sPoNgEbOb CaSe', (t) => [...t].map((ch, i) => (i % 2 ? ch.toUpperCase() : ch.toLowerCase())).join('')),
  txt('uwu', 'UwU-ify text', (t) => t.replace(/[rl]/g, 'w').replace(/[RL]/g, 'W').replace(/n([aeiou])/g, 'ny$1') + ' uwu'),
  txt('clap', 'Add 👏 between 👏 words', (t) => t.split(/\s+/).join(' 👏 ')),
  react('smug', 'smirks at'), react('blush', 'blushes at'), react('wink', 'winks at'),
  txt('fliptext', 'Flip text upside down', (t) => [...t.toLowerCase()].map((ch) => FLIP[ch] || ch).reverse().join('')),
  txt('shout', 'S H O U T text', (t) => [...t.toUpperCase()].join(' ') + '!!!'),
  react('bite', 'bites'),
];
