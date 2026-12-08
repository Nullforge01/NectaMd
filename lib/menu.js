import fs from 'fs';
import config from '../config.js';
import { list } from './loader.js';
import { fmtDur } from './helpers.js';
import { proto, generateWAMessageFromContent, prepareWAMessageMedia } from './baileys.js';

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
  return `${body}\n\n_Page ${page}/${pages} • ${p}menu ${Math.min(page + 1, pages)} for next • ${p}menu all for everything • ${p}help <category>_`;
}

const prefixOf = (ctx) => (ctx.settings.multi ? '.' : ctx.settings.noprefix ? '' : ctx.settings.prefix);

async function sendTextMenu(ctx, page = 1) {
  const text = renderPage(ctx, page);
  const img = config.menu.image;
  if (page === 1 && fs.existsSync(img)) {
    await ctx.send({ image: fs.readFileSync(img), caption: header(ctx) });
  } else if (page === 1) await ctx.reply(header(ctx));
  await ctx.reply(text);
}

// WhatsApp "Select Menu Category" dropdown. Each row's id is a command, so tapping a row runs it.
async function sendListMenu(ctx) {
  const p = prefixOf(ctx);
  const rows = byCat().map(([k, cmds]) => ({
    title: `${config.icons[k] || '•'} ${k}`.slice(0, 24),
    description: `${cmds.length} commands`,
    id: `${p}menu ${k.toLowerCase()}`,
  }));
  const dev = [
    { title: '👤 Owner contact', description: 'Message the developer', id: `${p}owner` },
    { title: 'ℹ️ Bot info', description: 'Version, uptime, memory', id: `${p}sysinfo` },
    { title: '🏓 Ping', description: 'Check the bot is fast', id: `${p}ping` },
  ];
  let imageMessage;
  if (fs.existsSync(config.menu.image)) {
    try {
      ({ imageMessage } = await prepareWAMessageMedia({ image: fs.readFileSync(config.menu.image) }, { upload: ctx.sock.waUploadToServer }));
    } catch { /* send without the picture */ }
  }
  const buttons = [
    { name: 'single_select', buttonParamsJson: JSON.stringify({ title: 'Select Menu Category', sections: [{ title: 'Command categories', rows }] }) },
    { name: 'single_select', buttonParamsJson: JSON.stringify({ title: 'Developer', sections: [{ title: config.developer, rows: dev }] }) },
    { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: 'All Menu', id: `${p}menu all` }) },
  ];
  const interactiveMessage = proto.Message.InteractiveMessage.create({
    header: imageMessage ? { hasMediaAttachment: true, imageMessage } : { title: ctx.settings.botname, hasMediaAttachment: false },
    body: { text: header(ctx) },
    footer: { text: `${config.motto} • ${config.brand}` },
    nativeFlowMessage: { buttons, messageParamsJson: '' },
  });
  const msg = generateWAMessageFromContent(ctx.jid, {
    viewOnceMessage: { message: { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 }, interactiveMessage } },
  }, { quoted: ctx.msg, userJid: ctx.sock.user?.id });
  const additionalNodes = [{
    tag: 'biz', attrs: {},
    content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }],
  }];
  if (!ctx.isGroup) additionalNodes.push({ tag: 'bot', attrs: { biz_bot: '1' } });
  await ctx.sock.relayMessage(ctx.jid, msg.message, { messageId: msg.key.id, additionalNodes });
}

// Every command in every category, split into messages that stay well under WhatsApp's length limit.
async function sendAllMenu(ctx) {
  const p = prefixOf(ctx);
  const blocks = byCat().map(([k, cmds]) =>
    `╭┈───〔 ${config.icons[k] || '•'} ${k} (${cmds.length}) 〕┈───⊷\n${cmds.map((c) => `│ ⁕ ${p}${c.name}`).join('\n')}\n╰┈───────────────⊷`);
  const chunks = [];
  let cur = '';
  for (const b of blocks) {
    if (cur && cur.length + b.length > 3500) { chunks.push(cur); cur = ''; }
    cur += (cur ? '\n\n' : '') + b;
  }
  if (cur) chunks.push(cur);
  const img = config.menu.image;
  if (fs.existsSync(img)) await ctx.send({ image: fs.readFileSync(img), caption: header(ctx) });
  else await ctx.reply(header(ctx));
  for (let i = 0; i < chunks.length; i++) {
    await ctx.reply(`${chunks[i]}${i === chunks.length - 1 ? `\n\n_${list.length} commands • ${p}help <command> for details_` : ''}`);
  }
}

// Which style to use: groups, private chats, and the bot's own number can each be set separately.
function styleFor(ctx) {
  const s = ctx.settings;
  if (ctx.msg.key.fromMe) return s.menustyleme || 'text';
  return ctx.isGroup ? (s.menustyle || 'list') : (s.menustyledm || 'text');
}

// arg: undefined -> default style, number -> text page, category name -> that category's commands
export async function sendMenu(ctx, arg) {
  const cat = typeof arg === 'string' && config.categories.includes(arg.toUpperCase()) ? arg.toUpperCase() : null;
  if (arg === 'all') return sendAllMenu(ctx);
  if (cat) return ctx.reply(helpCategory(ctx, cat));
  if (typeof arg === 'number') return sendTextMenu(ctx, arg);
  if (styleFor(ctx) === 'list') {
    try { return await sendListMenu(ctx); } catch (e) { /* fall back to the plain text menu */ }
  }
  return sendTextMenu(ctx, 1);
}

export function helpCategory(ctx, cat) {
  const k = String(cat || '').toUpperCase();
  const cmds = list.filter((c) => c.category === k);
  if (!cmds.length) return `Unknown category. Try: ${config.categories.map((c) => c.toLowerCase()).join(', ')}`;
  return `╭┈───〔 ${config.icons[k] || ''} ${k} 〕┈───⊷\n${cmds.map((c) => `│ ⁕ ${c.name}${c.description ? ' — ' + c.description : ''}`).join('\n')}\n╰┈───────────────⊷`;
}
