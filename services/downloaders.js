import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { http, getJson } from '../lib/helpers.js';
import { ffmpegBin, hasFfmpeg, ytdlpBin } from '../lib/bins.js';

export const MAX_MB = 60;
export class DlError extends Error {
  constructor(m) { super(m); this.userMessage = m; }
}
const GENERIC = 'Could not download that. The link may be private or removed, or the site is blocking this server. Try another link, or try again in a minute.';
const BROWSER = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36' };

// Only 2 downloads at a time (the free server has 512 MB RAM); a few more can wait in line.
let active = 0;
const waiting = [];
export async function slot(fn) {
  if (waiting.length >= 6) throw new DlError('⏳ Lots of downloads running right now. Try again in a minute.');
  if (active >= 2) await new Promise((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}

// ---- yt-dlp (local binary) -------------------------------------------------
let cookieFile;
function cookies() {
  if (!process.env.YTDLP_COOKIES) return null;
  if (!cookieFile) {
    cookieFile = path.join(os.tmpdir(), 'necta-cookies.txt');
    fs.writeFileSync(cookieFile, process.env.YTDLP_COOKIES.replace(/\\n/g, '\n'), { mode: 0o600 });
  }
  return cookieFile;
}

function friendly(m = '') {
  if (/sign in to confirm|not a bot/i.test(m)) return 'YouTube is blocking this server (it thinks it is a bot). Adding your YouTube cookies as YTDLP_COOKIES in Render usually fixes it.';
  if (/login required|requiring login|rate-limit|cookies/i.test(m)) return 'That site wants a logged-in account (or is rate-limiting this server). Setting YTDLP_COOKIES in Render can fix it.';
  if (/larger than max-filesize|File is larger/i.test(m)) return `That file is bigger than ${MAX_MB} MB, too large to send on WhatsApp.`;
  if (/private video|is private/i.test(m)) return 'That video is private.';
  if (/unavailable|removed|not available|geo/i.test(m)) return 'That video is unavailable (removed or region-locked).';
  if (/unsupported url/i.test(m)) return 'That kind of link is not supported.';
  return null;
}

async function ytdlp(url, audio) {
  const bin = ytdlpBin();
  if (!bin) return null;
  const base = path.join(os.tmpdir(), `necta-dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const ff = hasFfmpeg();
  const args = ['--no-playlist', '--no-warnings', '--socket-timeout', '20', '--retries', '2', '--max-filesize', `${MAX_MB}M`, '-o', `${base}.%(ext)s`];
  if (ff) args.push('--ffmpeg-location', ffmpegBin());
  if (cookies()) args.push('--cookies', cookies());
  if (process.env.YTDLP_PROXY) args.push('--proxy', process.env.YTDLP_PROXY);
  if (audio) args.push(...(ff ? ['-x', '--audio-format', 'mp3'] : ['-f', 'ba[ext=m4a]/ba']));
  else args.push('-f', ff ? 'b[ext=mp4][height<=720]/bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b' : 'b[ext=mp4]/b', ...(ff ? ['--merge-output-format', 'mp4'] : []));
  args.push(url);
  const mine = (n) => n.startsWith(path.basename(base) + '.');
  const clean = () => { for (const n of fs.readdirSync(os.tmpdir()).filter(mine)) fs.rmSync(path.join(os.tmpdir(), n), { force: true }); };
  try {
    await new Promise((res, rej) => execFile(bin, args, { timeout: 170000, maxBuffer: 20 * 1024 * 1024 }, (e, _o, err) => (e ? rej(new Error(String(err || e.message).slice(-400))) : res())));
  } catch (e) { clean(); throw new DlError(friendly(e.message) || GENERIC); }
  const f = fs.readdirSync(os.tmpdir()).find((n) => mine(n) && !n.endsWith('.part'));
  return f ? { url: path.join(os.tmpdir(), f), type: audio ? 'audio' : 'video' } : null;
}

// ---- web sources -----------------------------------------------------------
async function paid(url) {
  if (!process.env.DOWNLOADER_API_URL) return null;
  const d = await getJson(process.env.DOWNLOADER_API_URL, { params: { url, apikey: process.env.DOWNLOADER_API_KEY } });
  const u = d.url || d.result?.url || d.data?.url;
  return u ? { url: u, type: d.type || 'video', title: d.title } : null;
}

async function cobalt(url, audio) {
  if (!process.env.COBALT_API_URL && !process.env.COBALT_API_KEY) return null; // the public instance needs a key now
  const base = process.env.COBALT_API_URL || 'https://api.cobalt.tools/';
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (process.env.COBALT_API_KEY) headers.Authorization = `Api-Key ${process.env.COBALT_API_KEY}`;
  const { data } = await http.post(base, { url, downloadMode: audio ? 'audio' : 'auto', videoQuality: '720' }, { headers });
  if (data.status === 'picker') return { url: data.picker[0].url, type: 'image' };
  if (data.url) return { url: data.url, type: audio ? 'audio' : 'video', title: data.filename };
  return null;
}

async function tikwm(url, audio) {
  const { data } = await http.get('https://www.tikwm.com/api/', { params: { url, hd: 1 } });
  const d = data?.data;
  if (!d) return null;
  if (audio) return d.music ? { url: d.music, type: 'audio', title: d.title } : null;
  if (d.images?.length) return { urls: d.images.slice(0, 6), type: 'image', title: d.title };
  const u = d.hdplay || d.play;
  return u ? { url: u, type: 'video', title: d.title } : null;
}

async function fxtwitter(url) {
  const id = url.match(/status(?:es)?\/(\d+)/)?.[1];
  if (!id) return null;
  const { data } = await http.get(`https://api.fxtwitter.com/i/status/${id}`);
  const t = data?.tweet, m = t?.media;
  const text = t?.text ? t.text.slice(0, 180) : undefined;
  if (m?.videos?.[0]?.url) return { url: m.videos[0].url, type: 'video', title: text };
  if (m?.photos?.length) return { urls: m.photos.map((p) => p.url).slice(0, 6), type: 'image', title: text };
  return null;
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
async function openGraph(url) {
  const { data } = await http.get(url, { headers: BROWSER, maxRedirects: 5 });
  const html = String(data);
  const og = (p) => decode(html.match(new RegExp(`<meta[^>]+(?:property|name)=["']og:${p}["'][^>]+content=["']([^"']+)["']`, 'i'))?.[1]
    || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:${p}["']`, 'i'))?.[1] || '');
  const video = og('video:secure_url') || og('video');
  if (video && /^https?:/.test(video)) return { url: video, type: 'video', title: og('title') };
  const image = og('image');
  if (image) return { url: image.replace(/\/\d+x\//, '/originals/'), type: 'image', title: og('title') };
  return null;
}

// Try the fast site-specific sources first, then yt-dlp, then optional APIs.
export async function resolve(url, { audio = false } = {}) {
  const chain = [() => paid(url)];
  if (/tiktok\.com/i.test(url)) chain.push(() => tikwm(url, audio));
  if (/(twitter|x)\.com/i.test(url) && !audio) chain.push(() => fxtwitter(url));
  chain.push(() => ytdlp(url, audio));
  if (/(pinterest\.|pin\.it)/i.test(url) && !audio) chain.push(() => openGraph(url));
  chain.push(() => cobalt(url, audio));
  let why;
  for (const step of chain) {
    try { const r = await step(); if (r?.url || r?.urls) return r; } catch (e) { if (e instanceof DlError) why = e; }
  }
  throw why || new DlError(`${GENERIC}${ytdlpBin() ? '' : '\n(yt-dlp is not installed on this host, run .selfcheck.)'}`);
}

// ---- file hosts -------------------------------------------------------------
export async function mediafire(url) {
  const { data } = await http.get(url, { headers: BROWSER });
  const html = String(data);
  let link = html.match(/data-scrambled-url="([^"]+)"/)?.[1];
  link = link ? Buffer.from(link, 'base64').toString('utf8') : html.match(/href="(https?:\/\/download[^"]+)"/)?.[1];
  if (!link) throw new DlError('Could not find the MediaFire download link (the file may be removed or the page changed).');
  return { url: link, type: 'document', title: decodeURIComponent(link.split('/').pop().split('?')[0]) };
}

export function gdrive(url) {
  const id = url.match(/\/d\/([-\w]{10,})/)?.[1] || url.match(/[?&]id=([-\w]{10,})/)?.[1] || url.match(/[-\w]{25,}/)?.[0];
  if (!id) throw new DlError('That does not look like a Google Drive link.');
  return { url: `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, type: 'document', title: `drive-${id}` };
}

export async function apk(query) {
  const d = await getJson('https://ws75.aptoide.com/api/7/apps/search', { params: { query, limit: 1 } });
  const a = d?.datalist?.list?.[0];
  if (!a) throw new DlError('No app found with that name.');
  return { url: a.file?.path || a.file?.path_alt, type: 'document', title: `${a.name}.apk`, size: a.size, pkg: a.package, mime: 'application/vnd.android.package-archive' };
}

// Spotify track link -> "Artist Song" text to search on YouTube.
export async function spotifyQuery(url) {
  if (!/\/track\//i.test(url)) throw new DlError('Send a Spotify *track* link (not an album or playlist).');
  try {
    const { data } = await http.get(url, { headers: BROWSER });
    const t = String(data).match(/<title>([^<]+)<\/title>/i)?.[1];
    const m = t && decode(t).match(/^(.+?)\s+-\s+(?:song|single)\s+(?:and lyrics\s+)?by\s+(.+?)\s*\|/i);
    if (m) return `${m[2]} ${m[1]}`;
  } catch { /* fall back to oEmbed */ }
  const { data } = await http.get('https://open.spotify.com/oembed', { params: { url } });
  if (!data?.title) throw new DlError('Could not read that Spotify link.');
  return data.title;
}
