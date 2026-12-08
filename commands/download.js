import fs from 'fs';
import { C } from '../lib/define.js';
import { usage, getBuf, clip } from '../lib/helpers.js';
import { resolve, mediafire, gdrive, apk, DlError } from '../services/downloaders.js';
import yts from 'yt-search';

const c = C('DOWNLOAD');
const MAX = 60 * 1024 * 1024;
const need = (x, re) => {
  const u = (x.text || '').match(/https?:\/\/\S+/)?.[0];
  if (!u || (re && !re.test(u))) throw new DlError(`Send a valid link: ${x.prefix}${x.name} <url>`);
  return u;
};
async function deliver(x, r, caption) {
  await x.react('⏳');
  const isFile = !/^https?:/i.test(r.url);
  const buf = isFile ? fs.readFileSync(r.url) : await getBuf(r.url, { maxContentLength: MAX, timeout: 90000 });
  if (isFile) fs.rm(r.url, () => {});
  const cap = caption || (r.title ? clip(r.title, 200) : `✅ ${x.settings.botname}`);
  if (r.type === 'audio') await x.send({ audio: buf, mimetype: 'audio/mpeg', fileName: (r.title || 'audio') + '.mp3' });
  else if (r.type === 'image') await x.send({ image: buf, caption: cap });
  else if (r.type === 'document') await x.send({ document: buf, mimetype: 'application/octet-stream', fileName: r.title || 'file', caption: cap });
  else await x.send({ video: buf, caption: cap });
  await x.react('✅');
}
const dl = (name, desc, re, audio = false) =>
  c(name, desc, async (x) => deliver(x, await resolve(need(x, re), { audio })), { cooldown: 8000 });

export default [
  dl('tiktok', 'TikTok video (no watermark)', /tiktok\.com/i),
  dl('instagram', 'Instagram reel/post', /instagram\.com/i),
  dl('facebook', 'Facebook video', /(facebook\.com|fb\.watch)/i),
  dl('youtube', 'YouTube video', /(youtube\.com|youtu\.be)/i),
  dl('ytmp3', 'YouTube audio (mp3)', /(youtube\.com|youtu\.be)/i, true),
  c('play', 'Search YouTube and send the audio', async (x) => {
    if (!x.text) return usage(x, '<song name>');
    const v = (await yts(x.text)).videos[0];
    if (!v) return x.reply('Nothing found.');
    await x.reply(`🎵 *${v.title}*\n${v.timestamp} • ${v.author.name}`);
    await deliver(x, { ...(await resolve(v.url, { audio: true })), title: v.title });
  }, { cooldown: 10000 }),
  c('spotify', 'Spotify link → audio (matched on YouTube)', async (x) => {
    const u = need(x, /spotify\.com/i);
    const { data } = await (await import('../lib/helpers.js')).http.get('https://open.spotify.com/oembed', { params: { url: u } });
    const v = (await yts(data.title)).videos[0];
    if (!v) return x.reply('Could not match that track.');
    await x.reply(`🎧 ${data.title}\nMatched: ${v.title}`);
    await deliver(x, { ...(await resolve(v.url, { audio: true })), title: data.title });
  }, { cooldown: 10000 }),
  dl('reddit', 'Reddit video/image', /reddit\.com|redd\.it/i),
  dl('twitter', 'X/Twitter video', /(twitter\.com|x\.com)/i),
  dl('pinterest', 'Pinterest media', /(pinterest\.|pin\.it)/i),
  dl('soundcloud', 'SoundCloud track', /soundcloud\.com/i, true),
  dl('threads', 'Threads media', /threads\.(net|com)/i),
  c('mediafire', 'MediaFire file', async (x) => deliver(x, await mediafire(need(x, /mediafire\.com/i))), { cooldown: 10000 }),
  c('gdrive', 'Google Drive file (public links)', async (x) => deliver(x, gdrive(need(x, /drive\.google\.com|docs\.google\.com/i))), { cooldown: 10000 }),
  c('apk', 'Download an Android app (Aptoide)', async (x) => {
    if (!x.text) return usage(x, '<app name>');
    const a = await apk(x.text);
    if (a.size > MAX) return x.reply(`📦 ${a.title} is ${(a.size / 1048576).toFixed(0)} MB, too large for WhatsApp.\n${a.url}`);
    await x.reply(`📦 ${a.title} (${(a.size / 1048576).toFixed(1)} MB)`);
    await deliver(x, a, a.pkg);
  }, { cooldown: 15000 }),
];
