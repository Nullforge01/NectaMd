import { C } from '../lib/define.js';
import { usage, mediaOf, download, getBuf, getJson, http, quotedText, digits } from '../lib/helpers.js';
import { makeSticker, webpToPng, circle, textSticker, sharp } from '../services/media-image.js';
import { toMp3, toOpus, hasFfmpeg } from '../services/media-audio.js';

const c = C('TOOLS');
const need = (x, types) => {
  const m = mediaOf(x.msg);
  if (!m || (types && !types.includes(m.type))) throw Object.assign(new Error('media'), { userMessage: `Send or reply to ${types ? 'a ' + types.join('/') : 'media'} with the command.` });
  return m;
};
const img = (name, desc, fn) =>
  c(name, desc, async (x) => {
    const m = need(x, ['image', 'sticker']);
    let out = await fn(sharp(await download(x.sock, m.msg)), x.args);
    if (out.options.formatOut === 'input') out = out.png();
    await x.send({ image: await out.toBuffer(), caption: `✨ ${x.settings.botname}` });
  });

const FONTS = {
  bold: ['𝗔', '𝗮', '𝟬'], italic: ['𝘈', '𝘢', '0'], mono: ['𝙰', '𝚊', '𝟶'], script: ['𝓐', '𝓪', '0'],
  gothic: ['𝕬', '𝖆', '0'], bubble: ['Ⓐ', 'ⓐ', '⓪'], double: ['𝔸', '𝕒', '𝟘'],
};
const GAPS = { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' }; // double-struck capitals live elsewhere in Unicode
const conv = (t, [A, a, z]) => [...t].map((ch) => {
  if (A === '𝔸' && GAPS[ch]) return GAPS[ch];
  const k = ch.codePointAt(0);
  if (k >= 65 && k <= 90) return String.fromCodePoint(A.codePointAt(0) + k - 65);
  if (k >= 97 && k <= 122) return String.fromCodePoint(a.codePointAt(0) + k - 97);
  if (k >= 48 && k <= 57 && z !== '0') return String.fromCodePoint(z.codePointAt(0) + k - 48);
  return ch;
}).join('');

const upload = async (buf, name = 'file.bin') => {
  const f = new FormData();
  f.append('reqtype', 'fileupload');
  f.append('fileToUpload', new Blob([buf]), name);
  // catbox first, then two backups
  try {
    const t = await (await fetch('https://catbox.moe/user/api.php', { method: 'POST', body: f, signal: AbortSignal.timeout(40000) })).text();
    if (t.startsWith('http')) return t.trim();
  } catch { /* next */ }
  try {
    const g = new FormData(); g.append('file', new Blob([buf]), name);
    const t = await (await fetch('https://0x0.st', { method: 'POST', body: g, headers: { 'User-Agent': 'necta-md/1.0' }, signal: AbortSignal.timeout(40000) })).text();
    if (t.startsWith('http')) return t.trim();
  } catch { /* next */ }
  try {
    const g = new FormData(); g.append('file', new Blob([buf]), name);
    const j = await (await fetch('https://tmpfiles.org/api/v1/upload', { method: 'POST', body: g, signal: AbortSignal.timeout(40000) })).json();
    if (j?.data?.url) return j.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
  } catch { /* none left */ }
  throw Object.assign(new Error('up'), { userMessage: 'All upload services are failing right now. Try again later.' });
};

export default [
  c('sticker', 'Image/video → sticker', async (x) => {
    const m = need(x, ['image', 'video']);
    const buf = await makeSticker(await download(x.sock, m.msg), { pack: x.settings.stickerpack, author: x.settings.stickerauthor, crop: x.args.includes('crop') });
    await x.send({ sticker: buf });
  }, { aliases: ['s'] }),
  c('toimg', 'Sticker → image', async (x) => {
    const m = need(x, ['sticker']);
    await x.send({ image: await webpToPng(await download(x.sock, m.msg)) });
  }),
  c('tts', 'Text to speech: tts <lang> <text>', async (x) => {
    let lang = 'en', t = x.text || quotedText(x.msg);
    if (/^[a-z]{2}(-[A-Z]{2})?$/.test(x.args[0] || '') && x.args.length > 1) { lang = x.args[0]; t = x.args.slice(1).join(' '); }
    if (!t) return usage(x, '[lang] <text>');
    const buf = await getBuf(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(t.slice(0, 190))}`);
    if (hasFfmpeg()) {
      try { return await x.send({ audio: await toOpus(buf, 'mp3'), mimetype: 'audio/ogg; codecs=opus', ptt: true }); } catch { /* send the mp3 instead */ }
    }
    await x.send({ audio: buf, mimetype: 'audio/mpeg', ptt: false });
  }),
  c('font', 'Fancy fonts: font <style> <text> (list shows styles)', (x) => {
    const [s, ...r] = x.args;
    if (!FONTS[s] || !r.length) return x.reply(`Styles: ${Object.keys(FONTS).join(', ')}\nUse: ${x.prefix}font bold Hello`);
    return x.reply(conv(r.join(' '), FONTS[s]));
  }),
  img('upscale', 'Upscale an image 2x with sharpening', (s) => s.metadata().then((m) => s.resize(Math.min(m.width * 2, 4096), null, { kernel: 'lanczos3' }).sharpen())),
  c('removebg', 'Remove image background (needs REMOVEBG_KEY)', async (x) => {
    if (!process.env.REMOVEBG_KEY) return x.reply('removebg is not configured. The owner needs REMOVEBG_KEY.');
    const m = need(x, ['image']);
    const f = new FormData();
    f.append('image_file', new Blob([await download(x.sock, m.msg)]), 'in.png'); f.append('size', 'auto');
    const r = await fetch('https://api.remove.bg/v1.0/removebg', { method: 'POST', headers: { 'X-Api-Key': process.env.REMOVEBG_KEY }, body: f });
    if (!r.ok) return x.reply('remove.bg failed (check the key/credits).');
    await x.send({ image: Buffer.from(await r.arrayBuffer()), caption: '✅ Background removed' });
  }, { cooldown: 10000 }),
  c('ocr', 'Read text from an image', async (x) => {
    const m = need(x, ['image']);
    const f = new FormData();
    f.append('apikey', process.env.OCR_KEY || 'helloworld'); f.append('file', new Blob([await download(x.sock, m.msg)]), 'in.jpg');
    const d = await (await fetch('https://api.ocr.space/parse/image', { method: 'POST', body: f })).json();
    const t = d.ParsedResults?.[0]?.ParsedText?.trim();
    return x.reply(t ? `📝 ${t}` : 'No text found.');
  }, { cooldown: 8000 }),
  c('qr', 'Make a QR code', async (x) => {
    if (!x.text) return usage(x, '<text or link>');
    await x.send({ image: await getBuf(`https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(x.text)}`), caption: '✅ QR code' });
  }),
  c('readqr', 'Read a QR code from an image', async (x) => {
    const m = need(x, ['image']);
    const f = new FormData(); f.append('file', new Blob([await download(x.sock, m.msg)]), 'qr.png');
    const d = await (await fetch('https://api.qrserver.com/v1/read-qr-code/', { method: 'POST', body: f })).json();
    return x.reply(d[0]?.symbol?.[0]?.data ? `🔍 ${d[0].symbol[0].data}` : 'No QR code found.');
  }),
  c('tourl', 'Upload media and get a link', async (x) => {
    const m = need(x);
    return x.reply(`🔗 ${await upload(await download(x.sock, m.msg), 'upload.' + (m.node.mimetype?.split('/')[1]?.split(';')[0] || 'bin'))}`);
  }, { cooldown: 8000 }),
  c('shorturl', 'Shorten a link', async (x) => {
    if (!/^https?:\/\//.test(x.text)) return usage(x, 'https://...');
    const d = await getJson('https://is.gd/create.php', { params: { format: 'json', url: x.text } });
    return x.reply(d.shorturl ? `🔗 ${d.shorturl}` : `❌ ${d.errormessage}`);
  }),
  c('expand', 'Reveal where a short link goes', async (x) => {
    if (!/^https?:\/\//.test(x.text)) return usage(x, 'https://...');
    const r = await http.get(x.text, { maxRedirects: 8, validateStatus: () => true, responseType: 'stream' });
    r.data.destroy();
    return x.reply(`➡️ ${r.request?.res?.responseUrl || x.text}`);
  }),
  c('tomp3', 'Video/voice note → mp3', async (x) => {
    const m = need(x, ['video', 'audio']);
    await x.send({ audio: await toMp3(await download(x.sock, m.msg)), mimetype: 'audio/mpeg' });
  }, { cooldown: 8000 }),
  img('compress', 'Compress an image', (s) => s.jpeg({ quality: 40 })),
  img('blur', 'Blur an image: blur [1-50]', (s, a) => s.blur(Math.min(50, Math.max(1, Number(a[0]) || 8)))),
  img('grayscale', 'Black and white', (s) => s.grayscale()),
  img('flip', 'Flip an image', (s) => s.flop()),
  img('rotate', 'Rotate: rotate [degrees]', (s, a) => s.rotate(Number(a[0]) || 90)),
  c('circle', 'Crop image to a circle', async (x) => {
    const m = need(x, ['image']);
    await x.send({ image: await circle(await download(x.sock, m.msg)) });
  }),
  img('resize', 'Resize: resize <width>', (s, a) => s.resize(Math.min(4000, Math.max(16, Number(a[0]) || 512)))),
  c('take', 'Re-pack a sticker: take <pack> | <author>', async (x) => {
    const m = need(x, ['sticker']);
    const [p, a] = (x.text || `${x.settings.stickerpack}|${x.sender.split('@')[0]}`).split('|').map((s) => s.trim());
    await x.send({ sticker: await makeSticker(await download(x.sock, m.msg), { pack: p, author: a || x.settings.stickerauthor }) });
  }),
  c('attp', 'Text → sticker', async (x) => {
    if (!x.text) return usage(x, '<text>');
    await x.send({ sticker: await makeSticker(await textSticker(x.text), { pack: x.settings.stickerpack, author: x.settings.stickerauthor }) });
  }),
  c('screenshot', 'Screenshot a website', async (x) => {
    if (!/^https?:\/\//.test(x.text)) return usage(x, 'https://...');
    await x.send({ image: await getBuf(`https://image.thum.io/get/width/1000/crop/700/${x.text}`), caption: x.text });
  }, { cooldown: 8000 }),
  img('invert', 'Invert image colours', (s) => s.negate()),
  img('pixelate', 'Pixelate an image', async (s) => {
    const { width } = await s.metadata();
    const small = await s.clone().resize(Math.max(8, Math.floor(width / 24))).toBuffer();
    return sharp(small).resize(width, null, { kernel: 'nearest' });
  }),
];
