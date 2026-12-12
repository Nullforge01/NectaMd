import fs from 'fs';
import path from 'path';
import { C } from '../lib/define.js';
import { usage, http, clip, quotedText } from '../lib/helpers.js';
import { resolve, mediafire, gdrive, apk, spotifyQuery, slot, DlError, MAX_MB } from '../services/downloaders.js';
import yts from 'yt-search';

const c = C('DOWNLOAD');
const MAX = MAX_MB * 1024 * 1024;
const MIME = {
  mp4: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf',
  zip: 'application/zip', rar: 'application/vnd.rar', '7z': 'application/x-7z-compressed', apk: 'application/vnd.android.package-archive',
  txt: 'text/plain', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const mimeOf = (n = '') => MIME[n.split('.').pop().toLowerCase()];
const safe = (s) => String(s || 'file').replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 80) || 'file';

// A link in the command text, or in the message you replied to.
const need = (x, re) => {
  const u = `${x.text || ''} ${quotedText(x.msg) || ''}`.match(/https?:\/\/\S+/)?.[0];
  if (!u || (re && !re.test(u))) throw new DlError(`Send a valid link: ${x.prefix}${x.name} <url>  (or reply to a message that has one)`);
  return u;
};

// Get the bytes from a web URL or a file yt-dlp saved locally.
async function load(src) {
  if (!/^https?:/i.test(src)) {
    const buf = fs.readFileSync(src);
    fs.rmSync(src, { force: true });
    return { buf, name: path.basename(src), mime: mimeOf(src) };
  }
  const r = await http.get(src, { responseType: 'arraybuffer', maxContentLength: MAX, maxBodyLength: MAX, timeout: 120000 })
    .catch((e) => { throw new DlError(/maxContentLength/i.test(e.message) ? `That file is bigger than ${MAX_MB} MB, too large to send on WhatsApp.` : 'The download link did not work (it may have expired). Try again.'); });
  const type = String(r.headers['content-type'] || '').split(';')[0];
  const cd = String(r.headers['content-disposition'] || '');
  const name = decodeURIComponent((cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i) || [])[1] || '') || undefined;
  return { buf: Buffer.from(r.data), name, mime: type, html: type.includes('text/html') };
}

async function deliver(x, r, caption) {
  const cap = caption || (r.title ? clip(r.title, 200) : `✅ ${x.settings.botname}`);
  const sources = r.urls || [r.url];
  for (let i = 0; i < sources.length; i++) {
    const f = await load(sources[i]);
    if (f.html && r.type === 'document') throw new DlError('That host sent a web page instead of the file (private file, or it needs a sign-in).');
    const mime = (f.mime && f.mime !== 'application/octet-stream' ? f.mime : '') || r.mime || mimeOf(f.name) || undefined;
    if (r.type === 'audio') {
      const m4a = /mp4|m4a|aac/.test(mime || '') && !/mpeg/.test(mime || '');
      await x.send({ audio: f.buf, mimetype: m4a ? 'audio/mp4' : 'audio/mpeg', fileName: `${safe(r.title || 'audio')}.${m4a ? 'm4a' : 'mp3'}` });
    } else if (r.type === 'image') {
      await x.send({ image: f.buf, caption: i === 0 ? cap : '' });
    } else if (r.type === 'document') {
      await x.send({ document: f.buf, mimetype: mime || 'application/octet-stream', fileName: safe(f.name || r.title), caption: cap });
    } else {
      await x.send({ video: f.buf, mimetype: 'video/mp4', caption: cap });
    }
  }
  await x.react('✅');
}

// Link commands: react right away so people can see it is working, one slot at a time.
const dl = (name, desc, re, { audio = false, aliases = [] } = {}) =>
  c(name, desc, async (x) => {
    const u = need(x, re);
    await x.react('⏳');
    await slot(async () => deliver(x, await resolve(u, { audio })));
  }, { cooldown: 8000, aliases });

const card = (v) => `🎵 *${v.title}*\n⏱ ${v.timestamp} • ${v.author.name}`;
async function search(x, maxSeconds) {
  if (!x.text) throw new DlError(`Usage: ${x.prefix}${x.name} <song or video name>`);
  await x.react('🔎');
  const v = (await yts(x.text).catch(() => ({ videos: [] }))).videos?.[0];
  if (!v) throw new DlError('Nothing found. Try different words.');
  if (v.seconds > maxSeconds) throw new DlError(`That one is ${v.timestamp} long. The limit is ${Math.round(maxSeconds / 60)} minutes.`);
  return v;
}

export default [
  dl('tiktok', 'TikTok video (no watermark)', /tiktok\.com/i, { aliases: ['tt'] }),
  dl('instagram', 'Instagram reel/post', /instagram\.com/i, { aliases: ['ig', 'igdl'] }),
  dl('facebook', 'Facebook video', /(facebook\.com|fb\.watch|fb\.com)/i, { aliases: ['fb', 'fbdl'] }),
  dl('youtube', 'YouTube video', /(youtube\.com|youtu\.be)/i, { aliases: ['ytmp4', 'ytv', 'yt'] }),
  dl('ytmp3', 'YouTube audio (mp3)', /(youtube\.com|youtu\.be)/i, { audio: true, aliases: ['yta'] }),
  c('play', 'Search YouTube and send the audio', async (x) => {
    const v = await search(x, 1200);
    await x.reply(card(v));
    await slot(async () => deliver(x, { ...(await resolve(v.url, { audio: true })), title: v.title }));
  }, { cooldown: 10000, aliases: ['song', 'music'] }),
  c('video', 'Search YouTube and send the video', async (x) => {
    const v = await search(x, 900);
    await x.reply(`🎬 *${v.title}*\n⏱ ${v.timestamp} • ${v.author.name}`);
    await slot(async () => deliver(x, await resolve(v.url), v.title));
  }, { cooldown: 10000 }),
  c('spotify', 'Spotify track link → audio (matched on YouTube)', async (x) => {
    const q = await spotifyQuery(need(x, /spotify\.com/i));
    await x.react('🔎');
    const v = (await yts(q).catch(() => ({ videos: [] }))).videos?.[0];
    if (!v) throw new DlError('Could not find that track on YouTube.');
    await x.reply(`🎧 ${q}\nMatched: ${v.title} (${v.timestamp})`);
    await slot(async () => deliver(x, { ...(await resolve(v.url, { audio: true })), title: q }));
  }, { cooldown: 10000 }),
  dl('reddit', 'Reddit video/image', /reddit\.com|redd\.it/i),
  dl('twitter', 'X/Twitter video or photos', /(twitter\.com|x\.com)/i, { aliases: ['x', 'twdl'] }),
  dl('pinterest', 'Pinterest media', /(pinterest\.|pin\.it)/i, { aliases: ['pin'] }),
  dl('soundcloud', 'SoundCloud track', /soundcloud\.com/i, { audio: true }),
  dl('threads', 'Threads media', /threads\.(net|com)/i),
  c('mediafire', 'MediaFire file', async (x) => { await x.react('⏳'); await slot(async () => deliver(x, await mediafire(need(x, /mediafire\.com/i)))); }, { cooldown: 10000 }),
  c('gdrive', 'Google Drive file (public links)', async (x) => { await x.react('⏳'); await slot(async () => deliver(x, gdrive(need(x, /drive\.google\.com|docs\.google\.com/i)))); }, { cooldown: 10000 }),
  c('apk', 'Download an Android app (Aptoide)', async (x) => {
    if (!x.text) return usage(x, '<app name>');
    await x.react('🔎');
    const a = await apk(x.text);
    if (a.size > MAX) return x.reply(`📦 ${a.title} is ${(a.size / 1048576).toFixed(0)} MB, too big for WhatsApp (limit ${MAX_MB} MB).\n🔗 ${a.url}`);
    await x.reply(`📦 *${a.title}* (${(a.size / 1048576).toFixed(1)} MB)\n${a.pkg}`);
    await slot(async () => deliver(x, a, a.pkg));
  }, { cooldown: 15000 }),
];
