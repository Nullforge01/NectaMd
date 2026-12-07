import { C } from '../lib/define.js';
import { getJson } from '../lib/helpers.js';

const c = C('DP');
const send = (x, url, cap) => x.send({ image: { url }, caption: cap || `🖼️ ${x.settings.botname}` });
const person = (gender) => async (x) => send(x, (await getJson(`https://randomuser.me/api/?gender=${gender}&inc=picture`)).results[0].picture.large, '🖼️ Random portrait (AI-free stock profile)');
const waifu = (name, cat) => c(name, `Random ${name} picture`, async (x) => send(x, (await getJson(`https://api.waifu.pics/sfw/${cat}`)).url), { cooldown: 4000 });
const best = (name, cat) => c(name, `Random ${name} picture`, async (x) => send(x, (await getJson(`https://nekos.best/api/v2/${cat}`)).results[0].url), { cooldown: 4000 });

export default [
  c('boydp', 'Random boy profile picture', person('male')),
  c('girldp', 'Random girl profile picture', person('female')),
  best('animedp', 'husbando'),
  waifu('waifu', 'waifu'),
  waifu('neko', 'neko'),
  best('husbando', 'husbando'),
  best('kitsune', 'kitsune'),
  waifu('megumin', 'megumin'),
  waifu('shinobu', 'shinobu'),
  c('coupledp', 'Matching couple profile pictures', async (x) => {
    const [a, b] = await Promise.all([getJson('https://nekos.best/api/v2/waifu'), getJson('https://nekos.best/api/v2/husbando')]);
    await send(x, a.results[0].url, '💑 Her half');
    await send(x, b.results[0].url, '💑 His half');
  }, { cooldown: 8000 }),
];
