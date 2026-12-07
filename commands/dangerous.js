// "Dangerous" pack = harmless pranks + bot self-control. Every command is audit-logged.
// Hard limits: no crash/bug payloads, no spam loops, no malware, no attacks on accounts.
import fs from 'fs';
import config from '../config.js';
import { C } from '../lib/define.js';
import { animate, sleep, pick, rnd, targets, tag, digits, usage, dropMeta } from '../lib/helpers.js';

const c = C('DANGEROUS');
const D = { dangerous: true };
const own = { dangerous: true, ownerOnly: true, cooldown: 2000 };
const sudo = { dangerous: true, sudoOnly: true };
const adm = { dangerous: true, adminOnly: true, botAdmin: true };
const who = (x) => { const t = targets(x.msg, x.args)[0]; return t ? tag(t) : 'you'; };
const prank = (name, desc, frames, ms = 1300) =>
  c(name, `[prank] ${desc}`, async (x) => {
    const w = who(x), t = targets(x.msg, x.args);
    await animate(x, frames(w, x), ms);
    await x.reply('😂 Just a prank — nothing was touched!', { mentions: t });
  }, { ...D, cooldown: 15000 });
const spooky = (name, desc, frames, ms = 1500) =>
  c(name, `[creepy] ${desc}`, async (x) => { await animate(x, frames(who(x), x), ms); }, { ...D, cooldown: 15000 });
const bar = (n) => `[${'█'.repeat(n)}${'░'.repeat(10 - n)}] ${n * 10}%`;
const confirm = (x) => x.args[0] === 'confirm';
const needConfirm = (x, what) => x.reply(`⚠️ This will ${what}.\nRun *${x.prefix}${x.name} confirm* to proceed.`);

export default [
  // ---------------- PRANKS (15) ----------------
  prank('fake-hack', 'Fake hacking animation', (w) => [`💻 Hacking ${w}...`, `${bar(2)} bypassing firewall`, `${bar(5)} downloading memes`, `${bar(8)} stealing snack preferences`, `${bar(10)} ✅ Done: ${w} likes pizza 🍕`]),
  prank('fake-virus', 'Fake virus alert', () => ['⚠️ WARNING: virus detected!', '🦠 Installing: TrojanBanana.exe', '🍌 Banana virus spreading... 47%', '🍌 Banana virus spreading... 100%', '✅ All your files are now banana shaped.']),
  prank('fake-ban', 'Fake ban notice', (w) => [`🚨 Account review for ${w}`, '📋 Reason: too much awesomeness', '🔒 Status: PERMANENTLY AWESOME (not banned)']),
  c('troll', '[prank] Random harmless troll message', (x) => x.reply(pick(['Your phone will explode in 3... just kidding 😂', 'Look behind you. Nothing there. Or is there? 👀', 'Roses are red, violets are blue, I forgot the rest, so did you.', 'Plot twist: you are the NPC.']) , { }), { ...D, cooldown: 5000 }),
  prank('spook', 'Mild spooky prank', () => ['🎃 Did you hear that?', '👻 Boo!', '🕸️ ...it was just me, the bot.']),
  prank('scare', 'Jump-scare text', () => ['😶 ...', '😶 ...', '👹 BOO!!! 😱', '😂 got you']),
  prank('fake-call', 'Fake incoming call', (w) => [`📞 Incoming call for ${w}...`, '📞 Ringing... 📳', '📞 Caller: Your Future Self', '❌ Missed call (it never existed)']),
  prank('fake-location', 'Fake location tracker', (w) => [`📍 Locating ${w}...`, '🛰️ Satellite connected', `📍 ${w} is at: ${pick(['the fridge 🧊', 'the couch 🛋️', 'the moon 🌙', 'Narnia 🦁'])}`]),
  prank('fake-battery', 'Fake battery warning', () => ['🔋 Battery 3%...', '🪫 Battery 1%...', '⚡ Battery 100% (surprise!)']),
  prank('fake-update', 'Fake system update', () => ['⬇️ Updating WhatsApp Pro Max Ultra...', `${bar(4)}`, `${bar(8)}`, '✅ Update installed: now with 0% new features']),
  prank('fake-scan', 'Fake security scan', (w) => [`🔍 Scanning ${w}...`, `${bar(5)} checking vibes`, `${bar(10)} Result: ${rnd(90, 100)}% legend`]),
  prank('fake-leak', 'Fake "leak" of silly secrets', (w) => [`🕵️ Leaking secrets of ${w}...`, `📂 Secret #1: loves ${pick(['pineapple pizza', 'cat videos', 'sleeping in'])}`, '📂 Secret #2: has 47 unread chats', '😂 (all invented, relax)']),
  prank('fake-crash', 'Fake bot crash (text only)', () => ['❌ ERROR 0xDEADBEEF', '❌ Segmentation fault (core dumped)', '♻️ Rebooting...', '✅ Just kidding, I am fine.']),
  prank('fake-delete', 'Fake "deleting everything"', () => ['🗑️ Deleting all chats...', `${bar(3)}`, `${bar(7)}`, '↩️ Undo! Nothing was deleted.']),
  c('fake-typing', '[prank] Show "typing..." for a few seconds', async (x) => {
    await x.sock.sendPresenceUpdate('composing', x.jid); await sleep(8000); await x.sock.sendPresenceUpdate('paused', x.jid);
    return x.reply('✍️ …nothing, I forgot what I wanted to say 😂');
  }, { ...D, cooldown: 20000 }),

  // ---------------- OWNER NUKE (10) ----------------
  c('nuke-bot', 'Wipe ALL bot data and stop: nuke-bot confirm', async (x) => {
    if (!confirm(x)) return needConfirm(x, 'delete the whole database and stop the bot (session is kept)');
    await x.reply('☢️ Wiping database...'); x.db.reset(); await x.db.flush(); setTimeout(() => process.exit(0), 800);
  }, own),
  c('self-destruct', 'Log out, delete session, exit: self-destruct confirm', async (x) => {
    if (!confirm(x)) return needConfirm(x, 'log the bot out, delete the saved session and stop');
    await animate(x, ['💣 Self-destruct in 3...', '💣 2...', '💣 1...', '💥 Goodbye.'], 1000);
    await x.sock.logout().catch(() => {}); fs.rmSync(config.session.dir, { recursive: true, force: true }); setTimeout(() => process.exit(0), 800);
  }, own),
  c('panic', 'Kill switch: stops the bot immediately', async (x) => { await x.reply('🚨 PANIC: shutting down now.'); process.exit(1); }, own),
  c('lockdown', 'Bot ignores everyone except owner/sudo', (x) => { x.settings.lockdown = true; x.db.write(); return x.reply('🔒 Lockdown ON. Only owner/sudo can use the bot. Use unlock to lift.'); }, own),
  c('wipe-chat', 'Delete this chat on the bot account: wipe-chat confirm', async (x) => {
    if (!confirm(x)) return needConfirm(x, 'delete this chat from the bot\'s own account (others are not affected)');
    await x.sock.chatModify({ delete: true, lastMessages: [{ key: x.msg.key, messageTimestamp: x.msg.messageTimestamp }] }, x.jid);
  }, own),
  c('kill-session', 'Log out of WhatsApp: kill-session confirm', async (x) => {
    if (!confirm(x)) return needConfirm(x, 'log the bot out of WhatsApp (re-pairing needed)');
    await x.reply('🔌 Logging out...'); await x.sock.logout();
  }, own),
  c('wipe-db', 'Reset the database (keeps session): wipe-db confirm', async (x) => {
    if (!confirm(x)) return needConfirm(x, 'reset users, groups, sudo list and settings');
    x.db.reset(); await x.db.flush(); return x.reply('🧹 Database reset.');
  }, own),
  c('reset-all', 'Reset settings and clear audit log: reset-all confirm', async (x) => {
    if (!confirm(x)) return needConfirm(x, 'reset settings, flags and the audit log');
    x.db.data.audit = []; x.db.data.banned = []; x.db.data.silenced = []; x.db.data.ghosted = []; x.db.data.mutedIn = {};
    Object.assign(x.settings, { prefix: config.defaultPrefix, mode: config.defaultMode, multi: false, noprefix: false, lockdown: false }); x.db.write();
    return x.reply('♻️ Everything reset.');
  }, own),
  c('unlock', 'Lift lockdown', (x) => { x.settings.lockdown = false; x.db.write(); return x.reply('🔓 Lockdown lifted.'); }, own),
  c('shutdown', 'Graceful shutdown', async (x) => { await x.reply('🔌 Shutting down...'); await x.db.flush(); setTimeout(() => process.exit(0), 800); }, own),

  // ---------------- USER CONTROL (10) ----------------
  c('ban', 'Ban a user from the bot', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    const n = digits(t); if (config.owners.includes(n)) return x.reply('Owners cannot be banned.');
    if (!x.db.data.banned.includes(n)) x.db.data.banned.push(n); x.db.write(); return x.reply(`🚫 Banned ${tag(t)}`, { mentions: [t] });
  }, sudo),
  c('unban', 'Unban a user', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    x.db.data.banned = x.db.data.banned.filter((n) => n !== digits(t)); x.db.write(); return x.reply('✅ Unbanned.');
  }, sudo),
  c('banlist', 'List banned users', (x) => x.reply(x.db.data.banned.length ? '🚫 Banned:\n' + x.db.data.banned.map((n) => '+' + n).join('\n') : 'Nobody is banned.'), sudo),
  c('mute-user', 'Bot ignores a user in this chat', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    const l = (x.db.data.mutedIn[x.jid] ||= []); if (!l.includes(digits(t))) l.push(digits(t)); x.db.write(); return x.reply(`🔇 Muted ${tag(t)} here.`, { mentions: [t] });
  }, sudo),
  c('unmute-user', 'Undo mute-user in this chat', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    x.db.data.mutedIn[x.jid] = (x.db.data.mutedIn[x.jid] || []).filter((n) => n !== digits(t)); x.db.write(); return x.reply('🔊 Unmuted.');
  }, sudo),
  c('silence', 'Bot silently ignores a user everywhere', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    const n = digits(t); if (config.owners.includes(n)) return x.reply('Owners cannot be silenced.');
    if (!x.db.data.silenced.includes(n)) x.db.data.silenced.push(n); x.db.write(); return x.reply('🤫 Done.');
  }, sudo),
  c('unsilence', 'Undo silence', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    x.db.data.silenced = x.db.data.silenced.filter((n) => n !== digits(t)); x.db.write(); return x.reply('✅ Done.');
  }, sudo),
  c('ghost', 'Shadow mode: commands run but the bot never replies to that user', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    const n = digits(t); if (config.owners.includes(n)) return x.reply('Owners cannot be ghosted.');
    if (!x.db.data.ghosted.includes(n)) x.db.data.ghosted.push(n); x.db.write(); return x.reply('👻 Done.');
  }, sudo),
  c('unghost', 'Undo ghost', (x) => {
    const t = targets(x.msg, x.args)[0]; if (!t) return usage(x, '@user');
    x.db.data.ghosted = x.db.data.ghosted.filter((n) => n !== digits(t)); x.db.write(); return x.reply('✅ Done.');
  }, sudo),
  c('userflags', 'Show a user\'s bot restrictions', (x) => {
    const t = targets(x.msg, x.args)[0] || x.sender, n = digits(t), d = x.db.data;
    return x.reply(`👤 +${n}\nbanned: ${d.banned.includes(n)}\nsilenced: ${d.silenced.includes(n)}\nghosted: ${d.ghosted.includes(n)}\nmuted here: ${(d.mutedIn[x.jid] || []).includes(n)}\nsudo: ${d.sudo.includes(n)}`);
  }, sudo),

  // ---------------- GROUP CHAOS (5) ----------------
  c('nuke-group', '[prank] Fake nuke countdown, then mutes the group (undo with unmute)', async (x) => {
    await animate(x, ['☢️ Launching nuke in 5...', '☢️ 4...', '☢️ 3...', '☢️ 2...', '☢️ 1...', '💥 BOOM! The group is now quiet.'], 1000);
    await x.sock.groupSettingUpdate(x.jid, 'announcement');
    return x.reply('🔇 Only admins can talk. Admins: use *unmute* to bring everyone back.');
  }, { ...adm, cooldown: 30000 }),
  c('raid-guard', 'Auto-delete flooding (6+ messages in 5s) from non-admins (on/off)', (x) => {
    const g = x.db.group(x.jid), v = (x.args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(v)) return x.reply(`raid-guard is ${g.raidguard ? 'on' : 'off'}`);
    g.raidguard = v === 'on'; x.db.write(); return x.reply(`🛡️ raid-guard ${v}`);
  }, adm),
  c('locks', 'Lock the group: only admins talk and edit info', async (x) => {
    await x.sock.groupSettingUpdate(x.jid, 'announcement'); await x.sock.groupSettingUpdate(x.jid, 'locked');
    return x.reply('🔒 Group locked (unmute + unlockinfo to reopen).');
  }, adm),
  c('anon-mode', 'Bot reposts members\' messages anonymously (on/off)', (x) => {
    const g = x.db.group(x.jid), v = (x.args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(v)) return x.reply(`anon-mode is ${g.anon ? 'on' : 'off'}`);
    g.anon = v === 'on'; x.db.write(); return x.reply(`🕶️ anon-mode ${v}`);
  }, adm),
  c('chaos-roll', 'Harmless random group event', async (x) => {
    const { meta } = await x.group(), p = pick(meta.participants).id;
    return x.reply(`🎲 Chaos roll: ${tag(p)} ${pick(['must reply only in emojis for 10 minutes', 'is today\'s official meme lord', 'owes the group a song', 'has been crowned snack minister 🍪'])}`, { mentions: [p] });
  }, { dangerous: true, adminOnly: true, cooldown: 20000 }),

  // ---------------- CREEPY (5) ----------------
  spooky('creepy', 'Creepy message', () => ['🕯️ Do you hear that?', '🕯️ It is coming from inside the chat...', '🕯️ 👁️']),
  spooky('stalker', 'Playful "I am watching" message', (w) => [`👀 I see you, ${w}...`, '👀 ...reading your last 3 messages...', '👀 (relax, I am a bot, I can only see commands)']),
  c('ouija', '[creepy] Ask the spirits', async (x) => {
    if (!x.text) return usage(x, '<question>');
    await animate(x, ['🔮 The planchette moves...', `🔮 ${pick(['Y', 'N', 'M'])} ...`, `🔮 The spirits say: *${pick(['YES', 'NO', 'MAYBE', 'ASK LATER', 'GOODBYE'])}*`], 1500);
  }, { ...D, cooldown: 10000 }),
  spooky('curse', 'Cast a (very fake) curse', (w) => [`🧙 Casting curse on ${w}...`, '🧙 Ingredients: 2 socks, 1 spoon', `🧙 Curse: ${pick(['your phone will always be at 99%', 'every toast lands butter-side down', 'you will always get the slow checkout line'])} 😈`]),
  spooky('haunt', 'Haunt the chat for a moment', () => ['👻', '👻 👻', '👻 👻 👻', '🏚️ The chat is haunted...', '☀️ ...morning came, ghosts gone.']),

  // ---------------- FUN WEAPONS (5) ----------------
  spooky('bomb', 'Launch a (fake) bomb', () => ['💣 Bomb armed...', '💣 3...', '💣 2...', '💣 1...', '💥 BOOM! 🎉 confetti everywhere'], 1000),
  spooky('smoke', 'Smoke bomb', () => ['💨', '💨💨', '💨💨💨', '💨💨💨💨', '🌫️ ...cough... everyone vanished!'], 800),
  spooky('disappear', 'Disappearing act', () => ['🧙 Abra...', '🧙 Cada...', '✨ Poof!', '​'], 900),
  spooky('shock', 'Static shock', (w) => [`⚡ Charging up...`, '⚡⚡ Zzzzt!', `⚡⚡⚡ ${w} got a (fake) shock!`], 900),
  spooky('glitch', 'Glitch effect text', () => ['Ｇ𝓵ΙτＣ𝔥…', 'G̷l̸i̶t̴c̷h̵ ̸e̸f̴f̶e̷c̸t̷', '▓▒░ SIGNAL LOST ░▒▓', '✅ Signal restored.'], 900),
];
