// Everyday commands people expect: view-once reveal, profile pictures, save/delete helpers, a health check.
import { C } from '../lib/define.js';
import { content, download, getQuoted, targets, digits, toJid, usage } from '../lib/helpers.js';
import { jidNormalizedUser } from '../lib/baileys.js';
import { hasFfmpeg, ytdlpBin, ffmpegBin } from '../lib/bins.js';
import { sharp } from '../services/media-image.js';
import config from '../config.js';

const tools = C('TOOLS'), dp = C('DP'), util = C('UTILITY'), group = C('GROUP'), owner = C('OWNER');
const KINDS = ['imageMessage', 'videoMessage', 'audioMessage'];
const selfJid = (x) => jidNormalizedUser(x.sock.user.id);

// Peel the view-once wrapper (WhatsApp versions differ) to reach the media inside.
const unwrapOnce = (c) => c.viewOnceMessageV2?.message || c.viewOnceMessage?.message || c.viewOnceMessageV2Extension?.message || c;
// Rebuild a downloaded media message as something we can send.
async function revealed(x) {
  const q = getQuoted(x.msg);
  if (!q) throw Object.assign(new Error('no quote'), { userMessage: `Reply to a view-once photo, video or voice note with ${x.prefix}${x.name}` });
  const cnt = unwrapOnce(content(q));
  const kind = KINDS.find((k) => cnt[k]);
  if (!kind) throw Object.assign(new Error('not media'), { userMessage: 'That message has no photo, video or voice note.' });
  const node = cnt[kind];
  const buffer = await download(x.sock, q).catch(() => {
    throw Object.assign(new Error('gone'), { userMessage: 'Could not open it (WhatsApp may no longer have the media). Reply to it soon after it arrives.' });
  });
  const caption = node.caption || '';
  if (kind === 'imageMessage') return { image: buffer, caption };
  if (kind === 'videoMessage') return { video: buffer, caption };
  return { audio: buffer, mimetype: node.mimetype || 'audio/mp4', ptt: !!node.ptt };
}

async function pictureUrl(sock, jid) {
  for (const res of ['image', 'preview']) {
    try { const u = await sock.profilePictureUrl(jid, res); if (u) return u; } catch { /* try next size */ }
  }
  return null;
}

export default [
  tools('vv', 'Reveal a view-once photo/video/voice note (reply to it)', async (x) => x.send(await revealed(x)), { sudoOnly: true, aliases: ['viewonce', 'rvo'] }),
  tools('vv2', 'Reveal a view-once media and send it privately to the bot chat', async (x) => {
    await x.sock.sendMessage(selfJid(x), await revealed(x));
    return x.react('✅');
  }, { sudoOnly: true }),
  tools('save', 'Save replied media (status, photo, video, audio) to the bot chat', async (x) => {
    const q = getQuoted(x.msg);
    const cnt = q && unwrapOnce(content(q));
    const kind = cnt && ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'].find((k) => cnt[k]);
    if (!kind) return x.reply(`Reply to media with ${x.prefix}save`);
    const buffer = await download(x.sock, q);
    const n = cnt[kind], cap = n.caption || '';
    const body = kind === 'imageMessage' ? { image: buffer, caption: cap }
      : kind === 'videoMessage' ? { video: buffer, caption: cap }
        : kind === 'audioMessage' ? { audio: buffer, mimetype: n.mimetype || 'audio/mp4', ptt: !!n.ptt }
          : kind === 'stickerMessage' ? { sticker: buffer }
            : { document: buffer, mimetype: n.mimetype, fileName: n.fileName || 'file' };
    await x.sock.sendMessage(selfJid(x), body);
    return x.react('✅');
  }, { sudoOnly: true }),

  dp('dp', 'Get a profile picture: reply, @mention or number (in a private chat: theirs)', async (x) => {
    // In a private chat, "nobody named" means the person you are chatting with; in a group it means you.
    const t = targets(x.msg, x.args)[0] || (x.isGroup ? x.sender : x.jid);
    const url = await pictureUrl(x.sock, t);
    if (!url) return x.reply('❌ No profile picture found (they may have none, or their privacy settings hide it).');
    return x.send({ image: { url }, caption: `🖼️ @${digits(t)}`, mentions: [t] });
  }, { aliases: ['getpp', 'pp', 'pfp', 'getdp'], cooldown: 5000 }),
  dp('gdp', 'Get this group\'s profile picture', async (x) => {
    const url = await pictureUrl(x.sock, x.jid);
    if (!url) return x.reply('❌ This group has no picture.');
    return x.send({ image: { url }, caption: '🖼️ Group picture' });
  }, { groupOnly: true, aliases: ['gpp'] }),

  util('profile', 'Your profile card (name, number, role, warns)', async (x) => {
    const t = targets(x.msg, x.args)[0] || (x.isGroup ? x.sender : x.jid);
    const mine = t === x.sender;
    const n = digits(t);
    const role = config.owners.includes(n) ? '👑 Owner' : x.db.data.sudo.includes(n) ? '🛡️ Sudo' : '👤 User';
    const warns = x.isGroup ? (x.db.group(x.jid).warns?.[n] ?? 0) : 0;
    const afk = x.db.data.afk[n];
    const text = [`*${mine ? (x.msg.pushName || 'You') : '@' + n}*`, `📱 +${n}`, `🎖️ ${role}`, `⚠️ Warns here: ${warns}`, afk ? `💤 AFK: ${afk.reason}` : '🟢 Active', `💬 Commands used: ${x.db.data.users?.[n]?.cmds ?? 0}`].join('\n');
    const url = await pictureUrl(x.sock, t);
    return url ? x.send({ image: { url }, caption: text, mentions: [t] }) : x.reply(text, { mentions: [t] });
  }, { aliases: ['me', 'card'] }),
  util('tagme', 'Mention yourself', (x) => x.reply(`👋 @${x.num}`, { mentions: [x.sender] })),

  group('del', 'Delete the replied message (yours; or anyone\'s if I am admin)', async (x) => {
    const q = getQuoted(x.msg);
    if (!q) return usage(x, '(reply to the message to delete)');
    const mine = digits(q.sender) === digits(x.sock.user.id);
    if (x.isGroup && !mine) {
      const { groupInfo } = await import('../lib/helpers.js');
      const info = await groupInfo(x.sock, x.jid, x.sender, [x.msg.key.participant, x.msg.key.participantAlt, x.msg.key.participantPn]);
      if (!info.isBotAdmin) return x.reply('⚠️ Make me a group admin to delete other people\'s messages.');
      if (!info.isAdmin && !x.isSudo) return x.reply('🛡️ Admins only.');
    } else if (!x.isGroup && !mine && !x.isSudo) return x.reply('🔒 I can only delete my own messages here.');
    return x.sock.sendMessage(x.jid, { delete: { remoteJid: x.jid, fromMe: mine, id: q.key.id, participant: q.sender } });
  }, { aliases: ['delete'] }),

  owner('selfcheck', 'Check which features work on this host', async (x) => {
    await x.react('🔎');
    const L = [];
    const ok = (b, t) => L.push(`${b ? '✅' : '❌'} ${t}`);
    ok(hasFfmpeg(), `ffmpeg (${ffmpegBin() === 'ffmpeg' ? 'system' : 'bundled'}): audio effects, tomp3, video stickers, gif reactions`);
    ok(!!ytdlpBin(), 'yt-dlp: YouTube/TikTok/Instagram/Facebook downloads');
    try {
      const out = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><text x="4" y="28" font-size="24" font-family="DejaVu Sans, sans-serif">Aa</text></svg>')).png().toBuffer();
      ok(out.length > 300, 'sharp + fonts: logos, stickers, image tools');
    } catch (e) { ok(false, `sharp: ${e.message.slice(0, 60)}`); }
    const keys = { OPENAI_KEY: 'gpt/gpt4/imagine', ANTHROPIC_KEY: 'claude', GOOGLE_KEY: 'gemini', DEEPSEEK_KEY: 'deepseek', XAI_KEY: 'grok', GROQ_KEY: 'llama', MISTRAL_KEY: 'mistral', PERPLEXITY_KEY: 'perplexity', REMOVEBG_KEY: 'removebg', OMDB_KEY: 'movie' };
    const set = Object.keys(keys).filter((k) => process.env[k]);
    L.push(`${set.length ? '✅' : '⚠️'} API keys set: ${set.length ? set.map((k) => keys[k]).join(', ') : 'none (AI commands need keys)'}`);
    L.push(`${config.session.mode === 'mongo' ? '✅' : '⚠️'} Session storage: ${config.session.mode}${config.session.mode === 'mongo' ? '' : ' (resets on every redeploy)'}`);
    const probes = { 'waifu.pics (DP/fun)': 'https://api.waifu.pics/sfw/waifu', 'dictionary': 'https://api.dictionaryapi.dev/api/v2/entries/en/test', 'opentdb (trivia)': 'https://opentdb.com/api.php?amount=1', 'wttr (weather)': 'https://wttr.in/London?format=3' };
    const { http } = await import('../lib/helpers.js');
    await Promise.all(Object.entries(probes).map(async ([n, u]) => {
      const t = Date.now();
      try { await http.get(u, { timeout: 8000 }); ok(true, `${n} ${Date.now() - t}ms`); } catch { ok(false, `${n} unreachable`); }
    }));
    const m = process.memoryUsage();
    L.push(`🧠 RAM ${Math.round(m.rss / 1048576)} MB • Node ${process.version}`);
    return x.reply(`🩺 *Self-check*\n\n${L.join('\n')}`);
  }, { ownerOnly: true, cooldown: 15000 }),
];
