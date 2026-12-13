import { C } from '../lib/define.js';
import { getJson, pick, rnd } from '../lib/helpers.js';

const c = C('DP');
const FAIL = 'Could not fetch a picture right now. Try again in a moment.';
// Try each source in turn; the first one that gives a link wins.
const first = async (...tries) => { for (const t of tries) { try { const u = await t(); if (u) return u; } catch { /* next source */ } } return null; };
const waifuPics = (cat) => async () => (await getJson(`https://api.waifu.pics/sfw/${cat}`)).url;
const nekosBest = (cat) => async () => (await getJson(`https://nekos.best/api/v2/${cat}`)).results?.[0]?.url;
const person = (gender) => async () => (await getJson('https://randomuser.me/api/', { params: { gender, inc: 'picture' } })).results[0].picture.large;
const avatar = (style) => async () => `https://api.dicebear.com/9.x/${style}/png?size=512&seed=${Math.random().toString(36).slice(2)}`;

const pic = (name, desc, ...sources) => c(name, desc, async (x) => {
  const url = await first(...sources);
  if (!url) throw Object.assign(new Error('no pic'), { userMessage: FAIL });
  return x.send({ image: { url }, caption: `🖼️ ${x.settings.botname}` });
}, { cooldown: 4000 });

export default [
  pic('boydp', 'Random boy profile picture', person('male'), avatar('adventurer')),
  pic('girldp', 'Random girl profile picture', person('female'), avatar('lorelei')),
  pic('animedp', 'Random anime profile picture', () => pick([nekosBest('waifu'), nekosBest('husbando'), waifuPics('waifu'), waifuPics('neko')])(), nekosBest('waifu'), waifuPics('waifu')),
  pic('waifu', 'Random waifu picture', waifuPics('waifu'), nekosBest('waifu')),
  pic('neko', 'Random neko picture', waifuPics('neko'), nekosBest('neko')),
  pic('husbando', 'Random husbando picture', nekosBest('husbando')),
  pic('kitsune', 'Random kitsune picture', nekosBest('kitsune')),
  pic('megumin', 'Random megumin picture', waifuPics('megumin')),
  pic('shinobu', 'Random shinobu picture', waifuPics('shinobu')),
  c('coupledp', 'Matching couple profile pictures', async (x) => {
    const [a, b] = await Promise.all([first(nekosBest('waifu'), waifuPics('waifu')), first(nekosBest('husbando'))]);
    if (!a || !b) throw Object.assign(new Error('no pic'), { userMessage: FAIL });
    await x.send({ image: { url: a }, caption: '💑 Her half' });
    await x.send({ image: { url: b }, caption: '💑 His half' });
  }, { cooldown: 8000 }),
];
