import config from '../config.js';
import { C } from '../lib/define.js';
import { usage, sleep, mediaOf, download, clip } from '../lib/helpers.js';
import { cap, resolveChannel, metaOf } from '../services/channels/index.js';

const c = C('CHANNEL');
const own = { ownerOnly: true };
const parts = (x) => {
  // first arg is the channel (id / jid / link) when it looks like one, otherwise the default channel
  const first = x.args[0] || '';
  const isCh = /newsletter|whatsapp\.com\/channel|^0029V/i.test(first);
  return { target: isCh ? first : '', rest: (isCh ? x.args.slice(1) : x.args).join(' ') };
};
const withCh = (name, desc, fn, opts = {}) =>
  c(name, desc, async (x) => {
    const { target, rest } = parts(x);
    const ch = await resolveChannel(x.sock, target);
    return fn(x, ch.jid, rest, ch.meta);
  }, opts);
const fmtMeta = (m) => `📣 *${m.name}*\n${clip(m.description || '(no description)', 400)}\nSubscribers: ${m.subscribers ?? 'n/a'}\nVerified: ${m.verification === 'VERIFIED' ? 'yes' : 'no'}\nID: ${m.id}`;

export default [
  // ---------- follow / discovery (10) ----------
  withCh('chfollow', 'Follow a channel', async (x, jid) => { await cap(x.sock, 'newsletterFollow')(jid); return x.reply('✅ Followed.'); }, own),
  withCh('chunfollow', 'Unfollow a channel', async (x, jid) => { await cap(x.sock, 'newsletterUnfollow')(jid); return x.reply('✅ Unfollowed.'); }, own),
  c('chlist', 'List the configured auto-follow channels', (x) => x.reply(`📣 *Channels*\n${config.channels.map((ch, i) => `${i + 1}. ${ch.name}\n   https://whatsapp.com/channel/${ch.id}`).join('\n')}`)),
  withCh('chinfo', 'Channel info: chinfo <link|id>', async (x, jid) => x.reply(fmtMeta(await metaOf(x.sock, jid)))),
  withCh('chpost', 'Post a text to a channel you admin', async (x, jid, rest) => {
    if (!rest) return usage(x, '[channel] <text>');
    await x.sock.sendMessage(jid, { text: rest }); return x.reply('✅ Posted.');
  }, own),
  withCh('chreact', 'React to a channel post: chreact [channel] <serverId> <emoji>', async (x, jid, rest) => {
    const [id, emoji = '👍'] = rest.split(/\s+/);
    if (!id) return usage(x, '[channel] <serverId> <emoji>');
    await cap(x.sock, 'newsletterReactMessage')(jid, id, emoji); return x.reply('✅ Reacted.');
  }, own),
  withCh('chmute', 'Mute a channel', async (x, jid) => { await cap(x.sock, 'newsletterMute')(jid); return x.reply('🔇 Muted.'); }, own),
  withCh('chunmute', 'Unmute a channel', async (x, jid) => { await cap(x.sock, 'newsletterUnmute')(jid); return x.reply('🔊 Unmuted.'); }, own),
  c('chsearch', 'Look up a channel from its invite link', async (x) => {
    if (!/whatsapp\.com\/channel\//i.test(x.text)) return usage(x, 'https://whatsapp.com/channel/...');
    const { meta } = await resolveChannel(x.sock, x.text); return x.reply(fmtMeta(meta));
  }),
  c('chfollowall', 'Follow all configured channels now', async (x) => {
    const f = cap(x.sock, 'newsletterFollow'); let n = 0;
    for (const id of x.db.data.channels) { await f(`${id}@newsletter`).then(() => n++).catch(() => {}); await sleep(2500); }
    return x.reply(`✅ Followed ${n}/${x.db.data.channels.length}.`);
  }, own),

  // ---------- management (15) — owner only, bot must be a channel admin ----------
  withCh('chsetname', 'Rename a channel', async (x, jid, r) => { if (!r) return usage(x, '[channel] <name>'); await cap(x.sock, 'newsletterUpdateName')(jid, r); return x.reply('✅ Name updated.'); }, own),
  withCh('chsetdesc', 'Set channel description', async (x, jid, r) => { if (!r) return usage(x, '[channel] <text>'); await cap(x.sock, 'newsletterUpdateDescription')(jid, r); return x.reply('✅ Description updated.'); }, own),
  withCh('chsetpic', 'Set channel picture (reply to an image)', async (x, jid) => {
    const m = mediaOf(x.msg); if (m?.type !== 'image') return x.reply('Reply to an image.');
    await cap(x.sock, 'newsletterUpdatePicture')(jid, await download(x.sock, m.msg)); return x.reply('✅ Picture updated.');
  }, own),
  withCh('chremovepic', 'Remove channel picture', async (x, jid) => { await cap(x.sock, 'newsletterRemovePicture')(jid); return x.reply('✅ Picture removed.'); }, own),
  withCh('chsetcover', 'Set channel cover (fork-dependent)', async (x, jid) => {
    const m = mediaOf(x.msg); if (m?.type !== 'image') return x.reply('Reply to an image.');
    await cap(x.sock, 'newsletterUpdateCover')(jid, await download(x.sock, m.msg)); return x.reply('✅ Cover updated.');
  }, own),
  withCh('chsetreactioncode', 'Set allowed reactions (fork-dependent): all|basic|none', async (x, jid, r) => {
    const v = (r || '').toLowerCase(); if (!['all', 'basic', 'none'].includes(v)) return usage(x, '[channel] all|basic|none');
    await cap(x.sock, 'newsletterReactionMode')(jid, v.toUpperCase()); return x.reply('✅ Reaction mode updated.');
  }, own),
  withCh('chpromote', 'Make someone a channel admin: chpromote [channel] <number>', async (x, jid, r) => {
    const n = r.replace(/\D/g, ''); if (n.length < 7) return usage(x, '[channel] <number>');
    await cap(x.sock, 'newsletterPromote')(jid, `${n}@s.whatsapp.net`); return x.reply('✅ Promoted.');
  }, own),
  withCh('chdemote', 'Remove a channel admin', async (x, jid, r) => {
    const n = r.replace(/\D/g, ''); if (n.length < 7) return usage(x, '[channel] <number>');
    await cap(x.sock, 'newsletterDemote')(jid, `${n}@s.whatsapp.net`); return x.reply('✅ Demoted.');
  }, own),
  c('chmuteall', 'Mute every configured channel', async (x) => {
    const f = cap(x.sock, 'newsletterMute'); let n = 0;
    for (const id of x.db.data.channels) { await f(`${id}@newsletter`).then(() => n++).catch(() => {}); await sleep(1500); }
    return x.reply(`🔇 Muted ${n}/${x.db.data.channels.length}.`);
  }, own),
  c('chpause', 'Pause the bot\'s channel auto-follow', (x) => { x.settings.autofollow = false; x.db.write(); return x.reply('⏸️ Channel auto-follow paused (setautofollow on to resume).'); }, own),
  withCh('chdelete', 'Delete a channel you own: chdelete [channel] confirm', async (x, jid, r) => {
    if (r !== 'confirm') return x.reply(`⚠️ This permanently deletes the channel ${jid}.\nRun *${x.prefix}chdelete ${jid} confirm* to proceed.`);
    await cap(x.sock, 'newsletterDelete')(jid); return x.reply('🗑️ Channel deleted.');
  }, own),
  withCh('chtransfer', 'Transfer channel ownership: chtransfer <channel> <number> confirm', async (x, jid, r) => {
    const [n, k] = r.split(/\s+/);
    if (!n || k !== 'confirm') return x.reply(`⚠️ Ownership transfer is irreversible.\nUse: ${x.prefix}chtransfer <channel> <number> confirm`);
    await cap(x.sock, 'newsletterChangeOwner')(jid, `${n.replace(/\D/g, '')}@s.whatsapp.net`); return x.reply('✅ Ownership transferred.');
  }, own),
  c('chblock', 'Stop the bot from ever following a channel id (add to blocklist)', (x) => {
    const id = (x.args[0] || '').replace('@newsletter', '');
    if (!id) return usage(x, '<channel id>');
    x.db.data.channels = x.db.data.channels.filter((v) => v !== id); x.db.write();
    return x.reply('🚫 Removed from the auto-follow list.');
  }, own),
  withCh('chsubscribers', 'Subscriber count', async (x, jid) => {
    const m = await metaOf(x.sock, jid); return x.reply(`👥 ${m.name}: *${m.subscribers ?? 'n/a'}* subscribers`);
  }),
  withCh('chstats', 'Channel stats', async (x, jid) => {
    const m = await metaOf(x.sock, jid);
    const admins = typeof x.sock.newsletterAdminCount === 'function' ? await x.sock.newsletterAdminCount(jid).catch(() => 'n/a') : 'n/a';
    return x.reply(`📊 *${m.name}*\nSubscribers: ${m.subscribers ?? 'n/a'}\nAdmins: ${admins}\nCreated: ${m.creation_time ? new Date(m.creation_time * 1000).toDateString() : 'n/a'}\nState: ${m.state || 'n/a'}`);
  }),
];
