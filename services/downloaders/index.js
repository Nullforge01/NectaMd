import { http, getJson } from '../../lib/helpers.js';

export class DlError extends Error {
  constructor(m) { super(m); this.userMessage = m; }
}
const fail = 'All download sources failed (free scrapers break often). Try again later, or set DOWNLOADER_API_URL / COBALT_API_URL.';

// returns { url, type: 'video'|'audio'|'image', title? }
async function paid(url) {
  if (!process.env.DOWNLOADER_API_URL) return null;
  const d = await getJson(process.env.DOWNLOADER_API_URL, { params: { url, apikey: process.env.DOWNLOADER_API_KEY } });
  const u = d.url || d.result?.url || d.data?.url;
  return u ? { url: u, type: d.type || 'video', title: d.title } : null;
}

async function cobalt(url, audio) {
  const base = process.env.COBALT_API_URL || 'https://api.cobalt.tools/';
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
  if (process.env.COBALT_API_KEY) headers.Authorization = `Api-Key ${process.env.COBALT_API_KEY}`;
  const { data } = await http.post(base, { url, downloadMode: audio ? 'audio' : 'auto', videoQuality: '720' }, { headers });
  if (data.status === 'picker') return { url: data.picker[0].url, type: 'image' };
  if (data.url) return { url: data.url, type: audio ? 'audio' : 'video', title: data.filename };
  return null;
}

async function tikwm(url, audio) {
  const { data } = await http.get('https://www.tikwm.com/api/', { params: { url } });
  const d = data?.data;
  if (!d) return null;
  return audio ? { url: d.music, type: 'audio', title: d.title } : { url: d.play, type: 'video', title: d.title };
}

export async function resolve(url, { audio = false } = {}) {
  const chain = [() => paid(url)];
  if (/tiktok\.com/i.test(url)) chain.push(() => tikwm(url, audio));
  chain.push(() => cobalt(url, audio));
  for (const step of chain) {
    try { const r = await step(); if (r?.url) return r; } catch { /* try next source */ }
  }
  throw new DlError(fail);
}

export async function mediafire(url) {
  const { data } = await http.get(url);
  const m = data.match(/href="(https?:\/\/download[^"]+)"/);
  if (!m) throw new DlError('Could not find the MediaFire download link.');
  return { url: m[1], type: 'document', title: decodeURIComponent(m[1].split('/').pop()) };
}

export function gdrive(url) {
  const id = url.match(/[-\w]{25,}/)?.[0];
  if (!id) throw new DlError('That does not look like a Google Drive link.');
  return { url: `https://drive.google.com/uc?export=download&id=${id}`, type: 'document', title: `drive-${id}` };
}

export async function apk(query) {
  const d = await getJson('https://ws75.aptoide.com/api/7/apps/search', { params: { query, limit: 1 } });
  const a = d?.datalist?.list?.[0];
  if (!a) throw new DlError('No app found.');
  return { url: a.file.path, type: 'document', title: `${a.name}.apk`, size: a.size, pkg: a.package };
}
