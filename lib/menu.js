import fs from 'fs';
import config from '../config.js';
import { list } from './loader.js';
import { fmtDur } from './helpers.js';

const byCat = () => {
  const m = {};
  for (const c of list) (m[c.category] ||= []).push(c);
  return config.categories.filter((k) => m[k]).map((k) => [k, m[k]]);
};

export const pageCount = () => 1; // one long menu, no pages

const prefixOf = (ctx) => (ctx.settings.multi ? '.' : ctx.settings.noprefix ? '' : ctx.settings.prefix);
// "Show the command menu: menu | menu all ..." -> "Show the command menu"
const short = (d = '') => {
  const t = String(d).split(/[:(|]/)[0].replace(/\s+/g, ' ').trim();
  return t.length <= 34 ? t : `${t.slice(0, 33).replace(/\s+\S*$/, '')}…`;
};

function catBlock(p, k, cmds) {
  const rows = cmds.map((c) => `│   𖤐  ${p}${c.name}${short(c.description) ? `  ·  ${short(c.description)}` : ''}`);
  return [`╭─▸ ${config.icons[k] || '✦'}  ${k}`, '│', ...rows, '│', '╰──────────────────────────────'].join('\n');
}

const top = () => [
  '╔══════════════════════════════╗',
  '║  🌌  N E C T A   W O R L D  🌌  ║',
  '╚══════════════════════════════╝',
  '',
  `      ✦  ${config.name}  ✦`,
  '  「 The Ultimate Bot Experience 」',
  '  ━━━━━━━━━━━━━━━━━━━━━━━━━━',
].join('\n');

const bottom = () => [
  '╔══════════════════════════════╗',
  `║   ⚡ ${config.motto.toUpperCase()} ⚡   ║`,
  `║    ${config.developer.toUpperCase()} × ${config.brand.split(' ').slice(0, 2).join(' ').toUpperCase()}     ║`,
  '╚══════════════════════════════╝',
].join('\n');

export function header(ctx) {
  const s = ctx.settings;
  return [
    `╭┈───〔 👑 ${s.botname.toUpperCase()} INFO 〕───┈⊷`,
    '│',
    `│  ✦ Developer : ${config.developer}`,
    `│  ✦ Brand     : ${config.brand}`,
    `│  ✦ Prefix    : ${s.multi ? 'multi' : s.noprefix ? 'none' : s.prefix}`,
    `│  ✦ Mode      : ${s.mode}`,
    `│  ✦ Commands  : ${list.length}`,
    `│  ✦ Uptime    : ${fmtDur(process.uptime())}`,
    `│  ✦ Version   : ${config.version}`,
    '│',
    '╰┈──────────────────────⊷',
  ].join('\n');
}

// The whole menu: every command in every category, as ONE message.
export function renderMenu(ctx) {
  const p = prefixOf(ctx);
  return [top(), '', header(ctx), '', ...byCat().flatMap(([k, cmds]) => [catBlock(p, k, cmds), '']), bottom(),
    `_${p}help <command> for details • ${p}menu <category> for one section_`].join('\n');
}

export function helpCategory(ctx, cat) {
  const k = String(cat || '').toUpperCase();
  const cmds = list.filter((c) => c.category === k);
  if (!cmds.length) return `Unknown category. Try: ${config.categories.map((c) => c.toLowerCase()).join(', ')}`;
  return catBlock(prefixOf(ctx), k, cmds);
}

// arg: undefined or "all" -> the full menu; a category name -> just that section
export async function sendMenu(ctx, arg) {
  const k = String(arg || '').toUpperCase();
  if (k && k !== 'ALL' && config.categories.includes(k)) return ctx.reply(helpCategory(ctx, k));
  const img = config.menu.image;
  if (fs.existsSync(img)) await ctx.send({ image: fs.readFileSync(img), caption: `*${ctx.settings.botname}*\n_${config.motto}_` });
  await ctx.reply(renderMenu(ctx));
}
