import NodeCache from 'node-cache';
import { jidNormalizedUser } from './baileys.js';
import config from '../config.js';
import db from './database.js';
import { commands } from './loader.js';
import { content, getText, getQuoted, groupInfo, digits, sleep, ctxInfo } from './helpers.js';
import { allow } from './ratelimit.js';
import { checkCooldown } from './cooldown.js';
import { friendlyError } from './helpers.js';
import { isOwnerMsg, isSudo } from './sudo.js';
import { plainHandlers } from './hooks.js';
import { audit } from './audit-log.js';
import { log } from './logger.js';

const seen = new NodeCache({ stdTTL: 3600, maxKeys: 3000, useClones: false });
const flood = new Map();
const LINK = /(https?:\/\/|chat\.whatsapp\.com\/|wa\.me\/)\S+/i;

function parse(text, s) {
  const t = text.trim();
  if (!t) return null;
  let prefix = null;
  if (s.multi) prefix = config.prefixes.find((p) => t.startsWith(p)) ?? null;
  else if (t.startsWith(s.prefix)) prefix = s.prefix;
  if (prefix === null && s.noprefix && s.mode === 'private') prefix = '';
  if (prefix === null) return null;
  const body = t.slice(prefix.length).trim();
  const m = body.match(/^(\S+)\s*([\s\S]*)$/);
  if (!m) return null;
  const rest = m[2].trim();
  return { prefix, name: m[1].toLowerCase(), text: rest, args: rest ? rest.split(/\s+/) : [] };
}

export async function handleUpsert(sock, upsert, opts = {}) {
  // Menu taps can arrive as non-'notify' events when you tap from the bot's own number, so let them through.
  const tap = (m) => !!m.message?.interactiveResponseMessage;
  if (upsert.type !== 'notify' && !upsert.messages.some(tap)) return;
  for (const msg of upsert.messages) {
    try { await handleOne(sock, msg, opts); } catch (e) { log.error(e, 'router error'); }
  }
}

async function handleOne(sock, msg, opts = {}) {
  if (!msg.message) return;
  // In private chats WhatsApp may identify the chat by a hidden @lid id; reply to the phone-number id when we have it.
  const jid = msg.key.remoteJid?.endsWith('@lid') && msg.key.remoteJidAlt ? msg.key.remoteJidAlt : msg.key.remoteJid;
  const s = db.data.settings;

  if (jid === 'status@broadcast') {
    if (s.autoviewstatus && !opts.sub) await sock.readMessages([msg.key]).catch(() => {});
    return;
  }

  // antidelete: remember messages, restore on revoke
  const c = content(msg);
  if (c.interactiveResponseMessage) log.info({ reply: c.interactiveResponseMessage.nativeFlowResponseMessage }, 'menu tap received');
  if (c.protocolMessage?.type === 0) {
    const old = seen.get(c.protocolMessage.key?.id);
    const g = jid.endsWith('@g.us') ? db.group(jid) : null;
    if (old && (g?.antidelete || (!g && s.antidelete))) {
      await sock.sendMessage(jid, { text: `🕵️ Deleted message from @${digits(old.key.participant || old.key.remoteJid)}:`, mentions: [old.key.participant || old.key.remoteJid] });
      await sock.sendMessage(jid, { forward: old }).catch(() => {});
    }
    return;
  }
  seen.set(msg.key.id, msg);

  const isGroup = jid.endsWith('@g.us');
  const sender = jidNormalizedUser(msg.key.fromMe ? sock.user.id : isGroup ? msg.key.participant : jid);
  const num = digits(sender);
  const text = getText(msg);
  // extra (paired) sessions never get owner powers, even for their own account
  const owner = !opts.sub && isOwnerMsg(msg, sock);
  const sudo = owner || isSudo(sender);

  if (msg.key.fromMe && !parse(text, s)) return; // never react to the bot's own chatter

  // silent / banned handling
  if (!owner) {
    if (db.data.silenced.includes(num)) return;
    if (db.data.mutedIn[jid]?.includes(num)) return;
  }

  if (s.autoread && !opts.sub) await sock.readMessages([msg.key]).catch(() => {});
  if (s.alwaysonline && !opts.sub) sock.sendPresenceUpdate('available').catch(() => {});

  if (isGroup) {
    const g = db.group(jid);
    // afk notices
    const mentioned = ctxInfo(msg).mentionedJid || [];
    for (const m of mentioned) {
      const a = db.data.afk[digits(m)];
      if (a) await sock.sendMessage(jid, { text: `💤 @${digits(m)} is AFK: ${a.reason} (since ${new Date(a.since).toLocaleTimeString()})`, mentions: [m] }, { quoted: msg });
    }
    if (db.data.afk[num]) { delete db.data.afk[num]; db.write(); await sock.sendMessage(jid, { text: `👋 Welcome back @${num}, AFK removed.`, mentions: [sender] }); }

    if (!owner && (g.antilink || g.raidguard || g.anon)) {
      const info = await groupInfo(sock, jid, sender, [msg.key.participant, msg.key.participantAlt, msg.key.participantPn]).catch(() => null);
      if (info?.isBotAdmin && !info.isAdmin) {
        if (g.antilink && LINK.test(text)) {
          await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});
          await sock.sendMessage(jid, { text: `🔗 @${num} links are not allowed here.`, mentions: [sender] });
          return;
        }
        if (g.raidguard) {
          const k = jid + num, now = Date.now();
          const arr = (flood.get(k) || []).filter((t) => now - t < 5000);
          arr.push(now); flood.set(k, arr);
          if (arr.length > 6) { await sock.sendMessage(jid, { delete: msg.key }).catch(() => {}); return; }
        }
        if (g.anon && text && !parse(text, s)) {
          await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});
          await sock.sendMessage(jid, { text: `🕶️ Anonymous: ${text}` });
          return;
        }
      }
    }
  }

  const viaTap = !!c.interactiveResponseMessage;
  const p = parse(text, s);
  if (!p) {
    // not a command: let a running game (or similar) use the message
    const blocked = s.lockdown || db.data.banned.includes(num) || (!sudo && (s.mode === 'private' || (s.mode === 'groups' && !isGroup) || (s.mode === 'inbox' && isGroup)));
    if (text && !blocked && !msg.key.fromMe && plainHandlers.length) {
      const lite = {
        sock, msg, jid, sender, num, isGroup, db, settings: s, text, args: text.split(/\s+/), isOwner: owner, isSudo: sudo,
        prefix: s.multi ? '.' : s.noprefix ? '' : s.prefix,
        reply: (t, o = {}) => sock.sendMessage(jid, { text: String(t), ...o }, { quoted: msg }),
      };
      for (const h of plainHandlers) {
        try { if (await h(lite)) return; } catch (e) { log.error(e, 'plain handler failed'); }
      }
    }
    return;
  }
  const cmd = commands.get(p.name);
  if (!cmd) return;
  log.info(`cmd ${p.prefix}${cmd.name} in ${isGroup ? 'group' : 'chat'}${msg.key.fromMe ? ' (own account)' : ''}${opts.sub ? ' [extra session]' : ''}`);

  // mode gate (a paired account can always use the bot from its own number)
  if (!sudo && !(opts.sub && msg.key.fromMe)) {
    if (s.lockdown) return;
    if (s.mode === 'private') return;
    if (s.mode === 'groups' && !isGroup) return;
    if (s.mode === 'inbox' && isGroup) return;
    if (db.data.banned.includes(num)) return sock.sendMessage(jid, { text: '🚫 You are banned from using this bot.' }, { quoted: msg });
  }

  const ctx = {
    sock, msg, jid, sender, num, isGroup, config, db, commands, settings: s,
    prefix: p.prefix, name: p.name, args: p.args, text: p.text,
    isOwner: owner, isSudo: sudo, quoted: getQuoted(msg), sub: !!opts.sub, viaTap,
    ghost: db.data.ghosted.includes(num),
    // a menu tap is a button reply, so answer it without quoting it
    reply: (t, o = {}) => sock.sendMessage(jid, { text: String(t), ...o }, viaTap ? {} : { quoted: msg }),
    send: (cnt, o = {}) => sock.sendMessage(jid, cnt, viaTap ? { ...o } : { quoted: msg, ...o }),
    react: (e) => sock.sendMessage(jid, { react: { text: e, key: msg.key } }),
    group: () => groupInfo(sock, jid, sender, [msg.key.participant, msg.key.participantAlt, msg.key.participantPn]),
  };

  if (!owner && !allow(num)) return ctx.reply('⏳ Slow down — max 10 commands per minute.');
  const cd = cmd.cooldown ?? (cmd.category === 'AI' ? config.limits.aiCooldown : config.limits.cooldown);
  if (!owner && !viaTap) {
    const wait = checkCooldown(num, cmd.name, cd);
    if (wait) return ctx.reply(`⏳ Wait ${wait}s before using *${cmd.name}* again.`);
  }
  if (cmd.ownerOnly && !owner) return ctx.reply('🔒 Owner only.');
  if (cmd.sudoOnly && !sudo) return ctx.reply('🔒 Sudo/owner only.');
  if ((cmd.groupOnly || cmd.adminOnly || cmd.botAdmin) && !isGroup) return ctx.reply('👥 Groups only.');
  if (cmd.adminOnly || cmd.botAdmin) {
    const info = await groupInfo(sock, jid, sender, [msg.key.participant, msg.key.participantAlt, msg.key.participantPn]);
    ctx.info = info;
    if (cmd.adminOnly && !info.isAdmin && !sudo) return ctx.reply('🛡️ Group admins only.');
    if (cmd.botAdmin && !info.isBotAdmin) return ctx.reply('⚠️ Make me a group admin first.');
  }
  if (cmd.dangerous) audit({ cmd: cmd.name, by: num, chat: jid, args: p.text.slice(0, 120) });

  if (s.autotyping) sock.sendPresenceUpdate('composing', jid).catch(() => {});
  if (s.autorecording) sock.sendPresenceUpdate('recording', jid).catch(() => {});
  if (ctx.ghost) ctx.reply = ctx.send = async () => {};
  db.user(num).cmds++;

  try {
    await cmd.run(ctx);
  } catch (e) {
    log.error(e, `command ${cmd.name} failed`);
    await ctx.reply(`❌ ${e.userMessage || friendlyError(e)}`).catch(() => {});
  }
}
