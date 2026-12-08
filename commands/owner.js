import fs from 'fs';
import { exec } from 'child_process';
import { C, box } from '../lib/define.js';
import { usage, targets, digits, sleep, clip, mediaOf, download, toJid, tag } from '../lib/helpers.js';
import { ring } from '../lib/logger.js';
import { list } from '../lib/loader.js';
import config from '../config.js';
import { startSub, stopSub, listSubs, isOpen, MAX } from '../lib/subsessions.js';

const c = C('OWNER');
const own = { ownerOnly: true };
let cwd = process.cwd();
const sh = (cmd) => new Promise((res) => exec(cmd, { cwd, timeout: 20000, maxBuffer: 1 << 20 }, (e, o, er) => res(clip((o || '') + (er || '') + (e && !o && !er ? e.message : '') || '(no output)', 3000))));
const AsyncFn = Object.getPrototypeOf(async () => {}).constructor;

export default [
  c('block', 'Block a user', async (x) => {
    const t = targets(x.msg, x.args)[0] || (!x.isGroup && x.jid);
    if (!t) return usage(x, '@user');
    await x.sock.updateBlockStatus(t, 'block'); return x.reply(`🚫 Blocked ${tag(t)}`, { mentions: [t] });
  }, own),
  c('unblock', 'Unblock a user', async (x) => {
    const t = targets(x.msg, x.args)[0] || (!x.isGroup && x.jid);
    if (!t) return usage(x, '@user');
    await x.sock.updateBlockStatus(t, 'unblock'); return x.reply('✅ Unblocked.');
  }, own),
  c('blocklist', 'List blocked accounts', async (x) => {
    const l = await x.sock.fetchBlocklist();
    return x.reply(l.length ? box('BLOCKED', l.map((j) => '+' + digits(j))) : 'Nobody is blocked.');
  }, own),
  c('broadcast', 'Message all groups: broadcast confirm <text> (slow, capped at 30)', async (x) => {
    const groups = Object.keys(await x.sock.groupFetchAllParticipating()).slice(0, 30);
    if (x.args[0] !== 'confirm' || x.args.length < 2) return x.reply(`📢 Would send to ${groups.length} groups.\nUse: ${x.prefix}broadcast confirm <text>`);
    const text = `📢 *Broadcast from ${x.settings.ownername}*\n\n${x.args.slice(1).join(' ')}`;
    let n = 0;
    for (const g of groups) { await x.sock.sendMessage(g, { text }).then(() => n++).catch(() => {}); await sleep(4000); }
    return x.reply(`✅ Sent to ${n}/${groups.length} groups.`);
  }, own),
  c('eval', 'Run JavaScript (owner only)', async (x) => {
    if (!x.text) return usage(x, '<code>');
    try {
      const r = await new AsyncFn('x', 'sock', 'db', 'process', `return (${x.text})`)(x, x.sock, x.db, process).catch(() => new AsyncFn('x', 'sock', 'db', x.text)(x, x.sock, x.db));
      return x.reply(clip(typeof r === 'string' ? r : JSON.stringify(r, null, 2) ?? String(r), 3000));
    } catch (e) { return x.reply(`⚠️ ${e.message}`); }
  }, own),
  c('exec', 'Run a shell command (owner only)', async (x) => (x.text ? x.reply('```' + await sh(x.text) + '```') : usage(x, '<command>')), own),
  c('shell', 'Shell with persistent cwd: shell cd <dir> | <cmd>', async (x) => {
    if (!x.text) return x.reply(`cwd: ${cwd}`);
    if (x.text.startsWith('cd ')) {
      const d = x.text.slice(3).trim();
      const n = d.startsWith('/') ? d : `${cwd}/${d}`;
      if (!fs.existsSync(n)) return x.reply('No such directory.');
      cwd = fs.realpathSync(n); return x.reply(`cwd: ${cwd}`);
    }
    return x.reply('```' + await sh(x.text) + '```');
  }, own),
  c('restart', 'Restart the bot process', async (x) => { await x.reply('♻️ Restarting...'); await x.db.flush(); setTimeout(() => process.exit(0), 800); }, own),
  c('logs', 'Last log lines', (x) => x.reply('```' + clip(ring.slice(-Math.min(Number(x.args[0]) || 20, 40)).map((l) => l.replace(/"time":\d+,?/, '')).join('\n'), 3500) + '```'), own),
  c('clearlogs', 'Clear the audit log', (x) => { const n = x.db.data.audit.length; x.db.data.audit = []; x.db.write(); return x.reply(`🧹 Cleared ${n} audit entries.`); }, own),
  c('pair', 'Link your own WhatsApp number: pair <number> | pair stop <number> | pair list', async (x) => {
    const a = (x.args[0] || '').toLowerCase();
    if (a === 'list') {
      if (!x.isSudo) return x.reply('🔒 Owner/sudo only.');
      const l = listSubs();
      return x.reply(l.length ? `🔗 Linked sessions (${l.length}/${MAX}):\n` + l.map((s) => `• +${s.number} ${s.connected ? '🟢' : '🟡'}`).join('\n') : `No extra sessions (0/${MAX}).`);
    }
    if (a === 'stop') {
      const n = digits(x.args[1]) || x.num;
      if (!(x.isSudo || n === x.num)) return x.reply('🔒 You can only unlink your own number.');
      return x.reply((await stopSub(n)) ? `✅ +${n} was unlinked.` : `No linked session found for +${n}.`);
    }
    if (x.sub) return x.reply('ℹ️ Pairing is only available from the main bot.');
    if (!isOpen() && !x.isSudo) return x.reply('🔒 Pairing is closed right now.');
    const n = digits(x.args[0]);
    if (n.length < 8 || n.length > 15) return usage(x, '<your number with country code, digits only>   e.g. .pair 263712345678');
    if (config.owners.includes(n)) return x.reply('ℹ️ That number is already the main bot.');
    await x.reply('⏳ Getting your pairing code…');
    try {
      await startSub(n, (code) => x.reply(
        `🔑 Pairing code for +${n}:\n\n*${code}*\n\nOn that phone: WhatsApp → Settings → Linked devices → Link a device → *Link with phone number instead*, then enter the code. It expires in about 3 minutes.\n\n⚠️ While linked, this bot server can read and send messages on that account. Unlink any time in Linked devices or with *${x.prefix}pair stop ${n}*.`,
      ));
    } catch (e) { return x.reply(`❌ ${e.userMessage || 'Could not start pairing.'}`); }
  }, { cooldown: 20000 }),
  c('join', 'Join a group by invite link', async (x) => {
    const code = x.text.match(/chat\.whatsapp\.com\/([\w-]+)/)?.[1];
    if (!code) return usage(x, 'https://chat.whatsapp.com/...');
    await x.sock.groupAcceptInvite(code); return x.reply('✅ Joined.');
  }, own),
  c('setbio', 'Set the bot WhatsApp bio', async (x) => { if (!x.text) return usage(x, '<text>'); await x.sock.updateProfileStatus(x.text.slice(0, 139)); return x.reply('✅ Bio updated.'); }, own),
  c('setwaname', 'Set the bot WhatsApp display name', async (x) => { if (!x.text) return usage(x, '<name>'); await x.sock.updateProfileName(x.text.slice(0, 25)); return x.reply('✅ Name updated.'); }, own),
  c('setwapp', 'Set the bot WhatsApp picture (reply to an image)', async (x) => {
    const m = mediaOf(x.msg);
    if (m?.type !== 'image') return x.reply('Reply to an image.');
    await x.sock.updateProfilePicture(x.sock.user.id, await download(x.sock, m.msg)); return x.reply('✅ Picture updated.');
  }, own),
  c('groups', 'List groups the bot is in', async (x) => {
    const g = Object.values(await x.sock.groupFetchAllParticipating());
    return x.reply(g.length ? g.slice(0, 40).map((v, i) => `${i + 1}. ${v.subject} (${v.participants.length})\n   ${v.id}`).join('\n') : 'No groups.');
  }, own),
  c('chats', 'Count known users/groups in the database', (x) => x.reply(`👤 Users: ${Object.keys(x.db.data.users).length}\n👥 Groups with settings: ${Object.keys(x.db.data.groups).length}`), own),
  c('stats', 'Bot statistics', (x) => {
    const top = Object.entries(x.db.data.users).sort((a, b) => b[1].cmds - a[1].cmds).slice(0, 5);
    return x.reply(box('STATS', [`Commands: ${list.length}`, `Users: ${Object.keys(x.db.data.users).length}`, `Banned: ${x.db.data.banned.length}`, `Sudo: ${x.db.data.sudo.length}`, `Audit entries: ${x.db.data.audit.length}`, 'Top users:', ...top.map(([n, u]) => `  +${n}: ${u.cmds}`)]));
  }, own),
  c('sendto', 'Send a message to a number: sendto <number> <text>', async (x) => {
    const n = digits(x.args[0]), t = x.args.slice(1).join(' ');
    if (n.length < 7 || !t) return usage(x, '<number> <text>');
    await x.sock.sendMessage(toJid(n), { text: t }); return x.reply('✅ Sent.');
  }, own),
  c('getid', 'Show chat / user / quoted IDs', (x) => x.reply(`Chat: ${x.jid}\nYou: ${x.sender}${x.quoted?.sender ? `\nQuoted: ${x.quoted.sender}` : ''}`), own),
];
