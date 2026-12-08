import { C } from '../lib/define.js';
import { usage, targets, digits, mediaOf, download, tag, dropMeta, fmtDur } from '../lib/helpers.js';

const c = C('GROUP');
const adm = { adminOnly: true, botAdmin: true };
const A = { adminOnly: true };
const part = (action, past) => async (x) => {
  const t = targets(x.msg, x.args);
  if (!t.length) return usage(x, '@user');
  const res = await x.sock.groupParticipantsUpdate(x.jid, t, action);
  dropMeta(x.jid);
  const bad = res.filter((r) => String(r.status) !== '200').length;
  return x.reply(`✅ ${past} ${t.map(tag).join(', ')}${bad ? `\n⚠️ ${bad} failed` : ''}`, { mentions: t });
};
const flag = (key, desc) =>
  c(key, `${desc} (on/off)`, (x) => {
    const v = (x.args[0] || '').toLowerCase(), g = x.db.group(x.jid);
    if (!['on', 'off'].includes(v)) return x.reply(`${key} is *${g[key] ? 'on' : 'off'}*. Use ${x.prefix}${key} on|off`);
    g[key] = v === 'on'; x.db.write();
    return x.reply(`✅ ${key} ${v}`);
  }, A);

export default [
  c('kick', 'Remove a member', part('remove', 'Removed'), { ...adm, aliases: ['remove'] }),
  c('add', 'Add a number to the group', async (x) => {
    const n = digits(x.args[0]);
    if (n.length < 7) return usage(x, '<number with country code>');
    const r = await x.sock.groupParticipantsUpdate(x.jid, [n + '@s.whatsapp.net'], 'add');
    return x.reply(String(r[0]?.status) === '200' ? '✅ Added.' : `⚠️ Could not add (status ${r[0]?.status}). They may have privacy settings on.`);
  }, adm),
  c('promote', 'Make a member admin', part('promote', 'Promoted'), adm),
  c('demote', 'Remove admin rights', part('demote', 'Demoted'), adm),
  c('mute', 'Only admins can send messages', async (x) => { await x.sock.groupSettingUpdate(x.jid, 'announcement'); return x.reply('🔇 Group muted (admins only).'); }, adm),
  c('unmute', 'Everyone can send messages', async (x) => { await x.sock.groupSettingUpdate(x.jid, 'not_announcement'); return x.reply('🔊 Group unmuted.'); }, adm),
  c('tagall', 'Mention everyone (admins; ".tagall open" lets all members)', async (x) => {
    const gs = x.db.group(x.jid), a = (x.args[0] || '').toLowerCase();
    const info = await x.group();
    const allowed = info.isAdmin || x.isSudo;
    if (a === 'open' || a === 'admins') {
      if (!allowed) return x.reply('🛡️ Only group admins can change this.');
      gs.opentag = a === 'open'; x.db.write();
      return x.reply(gs.opentag ? '✅ Everyone can now use tagall and hidetag here.' : '✅ Only admins can use tagall and hidetag here.');
    }
    if (!gs.opentag && !allowed) return x.reply('🛡️ Only admins can tag everyone here (it pings every member). An admin can allow all members with *.tagall open*.');
    const ids = info.meta.participants.map((p) => p.id);
    return x.reply(`📣 *${x.text || 'Attention everyone'}*\n\n${ids.map((j) => '• ' + tag(j)).join('\n')}`, { mentions: ids });
  }, { groupOnly: true }),
  c('hidetag', 'Silently mention everyone (same access as tagall)', async (x) => {
    const info = await x.group();
    if (!x.db.group(x.jid).opentag && !info.isAdmin && !x.isSudo) return x.reply('🛡️ Only admins can use this here.');
    return x.sock.sendMessage(x.jid, { text: x.text || '📣', mentions: info.meta.participants.map((p) => p.id) });
  }, { groupOnly: true }),
  c('tagadmins', 'Mention the admins', async (x) => {
    const { admins } = await x.group();
    return x.reply(`🛡️ Admins:\n${admins.map((j) => '• ' + tag(j)).join('\n')}`, { mentions: admins });
  }, { groupOnly: true }),
  flag('antilink', 'Delete links from non-admins (bot must be admin)'),
  flag('antidelete', 'Re-post deleted messages'),
  flag('welcome', 'Welcome new members'),
  flag('goodbye', 'Say goodbye to leavers'),
  c('setgname', 'Change group name', async (x) => {
    if (!x.text) return usage(x, '<name>');
    await x.sock.groupUpdateSubject(x.jid, x.text.slice(0, 25)); return x.reply('✅ Name updated.');
  }, adm),
  c('setgdesc', 'Change group description', async (x) => {
    if (!x.text) return usage(x, '<text>');
    await x.sock.groupUpdateDescription(x.jid, x.text); return x.reply('✅ Description updated.');
  }, adm),
  c('setgpp', 'Set group picture (reply to image)', async (x) => {
    const m = mediaOf(x.msg);
    if (m?.type !== 'image') return x.reply('Reply to an image.');
    await x.sock.updateProfilePicture(x.jid, await download(x.sock, m.msg)); return x.reply('✅ Group picture updated.');
  }, adm),
  c('link', 'Get the invite link', async (x) => x.reply(`🔗 https://chat.whatsapp.com/${await x.sock.groupInviteCode(x.jid)}`), adm),
  c('revoke', 'Reset the invite link', async (x) => { await x.sock.groupRevokeInvite(x.jid); return x.reply('✅ Invite link reset. Use link to get the new one.'); }, adm),
  c('ginfo', 'Group information', async (x) => {
    const { meta, admins } = await x.group();
    return x.reply(`👥 *${meta.subject}*\nMembers: ${meta.participants.length}\nAdmins: ${admins.length}\nCreated: ${new Date(meta.creation * 1000).toDateString()}\n\n${meta.desc || '(no description)'}`);
  }, { groupOnly: true }),
  c('admins', 'List admins', async (x) => {
    const { admins } = await x.group();
    return x.reply(admins.map((a, i) => `${i + 1}. ${tag(a)}`).join('\n'), { mentions: admins });
  }, { groupOnly: true }),
  c('warn', 'Warn a member (3 warns = removed)', async (x) => {
    const t = targets(x.msg, x.args);
    if (!t.length) return usage(x, '@user [reason]');
    const g = x.db.group(x.jid), n = digits(t[0]);
    g.warns[n] = (g.warns[n] || 0) + 1; x.db.write();
    if (g.warns[n] >= 3) {
      delete g.warns[n];
      await x.sock.groupParticipantsUpdate(x.jid, t, 'remove');
      return x.reply(`🚫 ${tag(t[0])} reached 3 warnings and was removed.`, { mentions: t });
    }
    return x.reply(`⚠️ ${tag(t[0])} warned (${g.warns[n]}/3).`, { mentions: t });
  }, adm),
  c('resetwarn', 'Reset a member warnings', (x) => {
    const t = targets(x.msg, x.args);
    if (!t.length) return usage(x, '@user');
    delete x.db.group(x.jid).warns[digits(t[0])]; x.db.write(); return x.reply('✅ Warnings reset.');
  }, A),
  c('warnlist', 'List warnings in this group', (x) => {
    const w = Object.entries(x.db.group(x.jid).warns);
    return x.reply(w.length ? w.map(([n, v]) => `+${n}: ${v}/3`).join('\n') : 'No warnings here.');
  }),
  c('lockinfo', 'Only admins can edit group info', async (x) => { await x.sock.groupSettingUpdate(x.jid, 'locked'); return x.reply('🔒 Group info locked.'); }, adm),
  c('unlockinfo', 'Everyone can edit group info', async (x) => { await x.sock.groupSettingUpdate(x.jid, 'unlocked'); return x.reply('🔓 Group info unlocked.'); }, adm),
  c('ephemeral', 'Disappearing messages: ephemeral off|24h|7d|90d', async (x) => {
    const m = { off: 0, '24h': 86400, '7d': 604800, '90d': 7776000 }[(x.args[0] || '').toLowerCase()];
    if (m === undefined) return usage(x, 'off|24h|7d|90d');
    await x.sock.groupToggleEphemeral(x.jid, m); return x.reply('✅ Updated.');
  }, adm),
  c('requests', 'List pending join requests', async (x) => {
    const r = await x.sock.groupRequestParticipantsList(x.jid);
    return x.reply(r.length ? r.map((p, i) => `${i + 1}. +${digits(p.jid)}`).join('\n') : 'No pending requests.');
  }, adm),
  c('approveall', 'Approve all join requests', async (x) => {
    const r = await x.sock.groupRequestParticipantsList(x.jid);
    if (!r.length) return x.reply('No pending requests.');
    await x.sock.groupRequestParticipantsUpdate(x.jid, r.map((p) => p.jid), 'approve'); return x.reply(`✅ Approved ${r.length}.`);
  }, adm),
  c('rejectall', 'Reject all join requests', async (x) => {
    const r = await x.sock.groupRequestParticipantsList(x.jid);
    if (!r.length) return x.reply('No pending requests.');
    await x.sock.groupRequestParticipantsUpdate(x.jid, r.map((p) => p.jid), 'reject'); return x.reply(`✅ Rejected ${r.length}.`);
  }, adm),
  c('leave', 'Make the bot leave this group', async (x) => { await x.reply('👋 Goodbye!'); await x.sock.groupLeave(x.jid); }, { ownerOnly: true, groupOnly: true }),
];
