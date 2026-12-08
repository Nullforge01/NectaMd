import os from 'os';
import crypto from 'crypto';
import config from '../config.js';
import { C } from '../lib/define.js';
import { usage, fmtDur, rnd, clip, digits, sleep } from '../lib/helpers.js';
import { sendMenu, helpCategory, pageCount } from '../lib/menu.js';
import { list } from '../lib/loader.js';

const c = C('UTILITY');

const calc = (expr) => {
  if (!/^[\d\s+\-*/%().,^e]+$/i.test(expr)) throw Object.assign(new Error('bad'), { userMessage: 'Only numbers and + - * / % ^ ( ) are allowed.' });
  return Function(`"use strict";return (${expr.replace(/\^/g, '**')})`)();
};

export default [
  c('ping', 'Check bot latency', async (x) => {
    const t = Date.now();
    const m = await x.reply('🏓 Pinging...');
    await x.sock.sendMessage(x.jid, { text: `🏓 Pong! *${Date.now() - t}ms*`, edit: m.key });
  }, { aliases: ['p'] }),
  c('uptime', 'How long the bot has been running', (x) => x.reply(`⏱️ Uptime: ${fmtDur(process.uptime())}`)),
  c('menu', 'Show the command menu: menu | menu all | menu <number> | menu <category> | menu style <list|text> <group|dm|me>', async (x) => {
    const a = (x.args[0] || '').toLowerCase();
    if (a === 'style') {
      if (!x.isOwner) return x.reply('🔒 Only the owner can change the menu style.');
      const v = (x.args[1] || '').toLowerCase();
      const key = { group: 'menustyle', dm: 'menustyledm', me: 'menustyleme' }[(x.args[2] || 'group').toLowerCase()];
      const st = x.settings;
      if (!['list', 'text'].includes(v) || !key) {
        return x.reply(`Menu style now:\n• groups: *${st.menustyle}*\n• private chats: *${st.menustyledm}*\n• bot owner's own number: *${st.menustyleme}*\n\nChange: ${x.prefix}menu style <list|text> <group|dm|me>`);
      }
      st[key] = v; x.db.write();
      return x.reply(`✅ Menu style for *${x.args[2] || 'group'}* set to *${v}*.`);
    }
    if (a === 'text') return sendMenu(x, 1);
    if (/^\d+$/.test(a)) return sendMenu(x, Number(a));
    return sendMenu(x, a || undefined);
  }, { aliases: ['start'] }),
  c('help', 'Help: help <category> or help <command>', (x) => {
    const a = (x.args[0] || '').toLowerCase();
    if (!a) return x.reply(`Use ${x.prefix}menu (${pageCount()} pages) or ${x.prefix}help <category>\nCategories: ${config.categories.map((k) => k.toLowerCase()).join(', ')}`);
    const cmd = x.commands.get(a);
    if (cmd) return x.reply(`*${cmd.name}* [${cmd.category}]\n${cmd.description || ''}${cmd.aliases ? `\nAliases: ${cmd.aliases.join(', ')}` : ''}`);
    return x.reply(helpCategory(x, a));
  }),
  c('alive', 'Is the bot alive?', (x) => x.reply(`✅ *${x.settings.botname}* is alive.\n_${config.motto}_\nDeveloper: ${config.developer} • ${config.brand}`)),
  c('calc', 'Calculator', (x) => {
    if (!x.text) return usage(x, '2*(3+4)');
    return x.reply(`🧮 ${x.text} = *${calc(x.text)}*`);
  }, { aliases: ['math'] }),
  c('base64', 'Encode/decode base64: base64 enc|dec <text>', (x) => {
    const [m, ...r] = x.args, t = r.join(' ');
    if (!t) return usage(x, 'enc|dec <text>');
    return x.reply(m.startsWith('d') ? Buffer.from(t, 'base64').toString() : Buffer.from(t).toString('base64'));
  }),
  c('hash', 'Hash text: hash <md5|sha1|sha256|sha512> <text>', (x) => {
    const [alg, ...r] = x.args;
    if (!r.length || !['md5', 'sha1', 'sha256', 'sha512'].includes(alg)) return usage(x, 'md5|sha1|sha256|sha512 <text>');
    return x.reply(crypto.createHash(alg).update(r.join(' ')).digest('hex'));
  }),
  c('time', 'Time in a timezone: time Africa/Harare', (x) => {
    const tz = x.text || 'UTC';
    try { return x.reply(`🕒 ${tz}: ${new Date().toLocaleString('en-GB', { timeZone: tz })}`); }
    catch { return x.reply('Unknown timezone. Use a name like Africa/Harare or Europe/Moscow.'); }
  }),
  c('owner', 'Show the owner contacts', async (x) => {
    const vcard = (n, i) => `BEGIN:VCARD\nVERSION:3.0\nFN:${config.developer} (${i})\nTEL;type=CELL;waid=${n}:+${n}\nEND:VCARD`;
    const first = '79243079195'; // +7 924 307-91-95 is the primary owner contact
    const all = [first, ...config.owners.filter((n) => n !== first)];
    await x.send({ contacts: { displayName: config.developer, contacts: all.map((n, i) => ({ vcard: vcard(n, i ? 'secondary owner' : 'primary owner') })) } });
  }),
  c('repo', 'About this bot', (x) => x.reply(`🤖 *${config.name}* v${config.version}\nBy ${config.developer} • ${config.brand}\n_${config.tagline}_`)),
  c('sysinfo', 'Server stats', (x) => x.reply([
    `🖥️ ${os.type()} ${os.arch()} • Node ${process.version}`,
    `RAM: ${((os.totalmem() - os.freemem()) / 1048576).toFixed(0)} / ${(os.totalmem() / 1048576).toFixed(0)} MB`,
    `Process: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB • CPUs: ${os.cpus().length}`,
  ].join('\n'))),
  c('whoami', 'Show who you are to the bot', (x) => x.reply(`You: @${x.num}\nId: ${x.sender}\nRole: ${x.isOwner ? 'owner' : x.isSudo ? 'sudo' : 'user'}\nCommands used: ${x.db.user(x.num).cmds}`, { mentions: [x.sender] })),
  c('uuid', 'Generate a UUID', (x) => x.reply(crypto.randomUUID())),
  c('rng', 'Random number: rng [min] [max]', (x) => {
    const [a = 1, b = 100] = x.args.map(Number);
    return x.reply(`🎲 ${rnd(Math.min(a, b), Math.max(a, b))}`);
  }),
  c('color', 'Random or given hex colour info', (x) => {
    const hex = (x.args[0] || '#' + crypto.randomBytes(3).toString('hex')).replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(hex)) return usage(x, '[#rrggbb]');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return x.reply(`🎨 #${hex}\nRGB(${r}, ${g}, ${b})`);
  }),
  c('urlencode', 'URL encode/decode', (x) => {
    if (!x.text) return usage(x, '<text>');
    return x.reply(/%[0-9a-f]{2}/i.test(x.text) ? decodeURIComponent(x.text) : encodeURIComponent(x.text));
  }),
  c('jsonfmt', 'Pretty-print JSON', (x) => {
    try { return x.reply('```' + clip(JSON.stringify(JSON.parse(x.text), null, 2)) + '```'); }
    catch { return x.reply('That is not valid JSON.'); }
  }),
  c('reminder', 'Remind me: reminder 10m <text> (s/m/h)', async (x) => {
    const m = (x.args[0] || '').match(/^(\d+)([smh])$/);
    const note = x.args.slice(1).join(' ');
    if (!m || !note) return usage(x, '10m <text>');
    const ms = Number(m[1]) * { s: 1000, m: 60000, h: 3600000 }[m[2]];
    if (ms > 6 * 3600000) return x.reply('Max 6 hours (reminders live in memory).');
    await x.reply(`⏰ I will remind you in ${x.args[0]}.`);
    setTimeout(() => x.sock.sendMessage(x.jid, { text: `⏰ Reminder for @${x.num}: ${note}`, mentions: [x.sender] }).catch(() => {}), ms);
  }),
  c('cmdcount', 'How many commands are loaded', (x) => x.reply(`📦 ${list.length} commands loaded.`)),
];
