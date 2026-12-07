import fs from 'fs';
import config from '../config.js';
import { list } from './loader.js';
import { fmtDur } from './helpers.js';

const byCat = () => {
  const m = {};
  for (const c of list) (m[c.category] ||= []).push(c);
  return config.categories.filter((k) => m[k]).map((k) => [k, m[k]]);
};

export const pageCount = () => Math.ceil(byCat().length / config.menu.perPage);

export function header(ctx) {
  const s = ctx.settings;
  return [
    `╭┈───〔 ${s.botname} 〕┈───⊷`,
    `│ ✦ Developer : ${config.developer}`,
    `│ ✦ Brand     : ${config.brand}`,
    `│ ✦ Prefix    : ${s.multi ? 'multi' : s.noprefix ? 'none' : s.prefix}`,
    `│ ✦ Mode      : ${s.mode}`,
    `│ ✦ Commands  : ${list.length}`,
    `│ ✦ Uptime    : ${fmtDur(process.uptime())}`,
    `│ ✦ Version   : ${config.version}`,
    `╰┈───────────────⊷`,
    `_${config.motto}_`,
  ].join('\n');
}

export function renderPage(ctx, page = 1) {
  const cats = byCat(), pages = pageCount();
  page = Math.min(Math.max(1, page), pages);
  const slice = cats.slice((page - 1) * config.menu.perPage, page * config.menu.perPage);
  const p = ctx.settings.multi ? '.' : ctx.settings.noprefix ? '' : ctx.settings.prefix;
  const body = slice.map(([k, cmds]) =>
    `╭┈───〔 ${config.icons[k] || '•'} ${k} (${cmds.length}) 〕┈───⊷\n${cmds.map((c) => `│ ⁕ ${p}${c.name}`).join('\n')}\n╰┈───────────────⊷`).join('\n\n');
  return `${body}\n\n_Page ${page}/${pages} • ${p}menu ${Math.min(page + 1, pages)} for next • ${p}help <category>_`;
}

export async function sendMenu(ctx, page = 1) {
  const text = renderPage(ctx, page);
  const img = config.menu.image;
  if (page === 1 && fs.existsSync(img)) {
    await ctx.send({ image: fs.readFileSync(img), caption: header(ctx) });
  } else if (page === 1) await ctx.reply(header(ctx));
  await ctx.reply(text);
}

export function helpCategory(ctx, cat) {
  const k = String(cat || '').toUpperCase();
  const cmds = list.filter((c) => c.category === k);
  if (!cmds.length) return `Unknown category. Try: ${config.categories.map((c) => c.toLowerCase()).join(', ')}`;
  return `╭┈───〔 ${config.icons[k] || ''} ${k} 〕┈───⊷\n${cmds.map((c) => `│ ⁕ ${c.name}${c.description ? ' — ' + c.description : ''}`).join('\n')}\n╰┈───────────────⊷`;
}
