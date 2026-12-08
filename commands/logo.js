import { C } from '../lib/define.js';
import { usage } from '../lib/helpers.js';
import { renderLogo, STYLES } from '../services/media-logo.js';

const c = C('LOGO');
export default Object.keys(STYLES).map((s) =>
  c(['neon', 'galaxy', 'typography'].includes(s) ? s : s === '3d' ? '3dlogo' : s === 'flag' ? '3dflag' : `${s}logo`,
    `Generate a ${s} text logo`, async (x) => {
      if (!x.text) return usage(x, '<text>');
      await x.send({ image: await renderLogo(s, x.text), caption: `🎨 ${s} • ${x.settings.botname}` });
    }, { cooldown: 6000 }));
