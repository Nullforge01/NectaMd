import axios from 'axios';
import { downloadMediaMessage, jidNormalizedUser, normalizeMessageContent } from './baileys.js';
import NodeCache from 'node-cache';
import { silent } from './logger.js';
import config from '../config.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
export const digits = (j) => String(j || '').split('@')[0].split(':')[0].replace(/\D/g, '');
export const toJid = (n) => digits(n) + '@s.whatsapp.net';
export const tag = (j) => '@' + digits(j);
export const clip = (s, n = 3500) => (String(s).length > n ? String(s).slice(0, n) + '…' : String(s));
export const fmtDur = (s) => {
  s = Math.floor(s);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return `${d ? d + 'd ' : ''}${h ? h + 'h ' : ''}${m}m ${s % 60}s`;
};

export const http = axios.create({ timeout: 25000, headers: { 'User-Agent': 'Mozilla/5.0 (NECTA-MD)' } });
export const getJson = async (u, o) => (await http.get(u, o)).data;
export const getBuf = async (u, o) => Buffer.from((await http.get(u, { responseType: 'arraybuffer', ...o })).data);

export const content = (msg) => {
  let c = normalizeMessageContent(msg?.message) || {};
  for (let i = 0; i < 3 && c.deviceSentMessage?.message; i++) c = normalizeMessageContent(c.deviceSentMessage.message) || {};
  return c;
};
// Taps on interactive list/buttons arrive as a native-flow reply whose id is the command text.
function nativeReply(c) {
  const r = c.interactiveResponseMessage;
  if (!r) return '';
  let j = {};
  try { j = JSON.parse(r.nativeFlowResponseMessage?.paramsJson || '{}'); } catch { /* ignore */ }
  const id = j.id || j.rowId || j.selectedRowId || j.selected_row_id;
  if (id) return String(id);
  // No id in the reply: work out the command from the label that was tapped.
  const t = String(j.title || j.display_text || r.body?.text || '').replace(/[^a-z0-9 ]/gi, '').trim().toLowerCase();
  if (t === 'all menu') return '.menu all';
  const cat = config.categories.find((k) => k.toLowerCase() === t);
  if (cat) return `.menu ${cat.toLowerCase()}`;
  return { 'owner contact': '.owner', 'bot info': '.sysinfo', ping: '.ping' }[t] || '';
}
export function getText(msg) {
  const c = content(msg);
  return (
    c.conversation || c.extendedTextMessage?.text || c.imageMessage?.caption || c.videoMessage?.caption ||
    c.documentMessage?.caption || c.buttonsResponseMessage?.selectedButtonId ||
    c.listResponseMessage?.singleSelectReply?.selectedRowId || c.templateButtonReplyMessage?.selectedId ||
    nativeReply(c) || ''
  );
}
export function ctxInfo(msg) {
  const c = content(msg);
  const t = Object.keys(c)[0];
  return c[t]?.contextInfo || {};
}
export function getQuoted(msg) {
  const ci = ctxInfo(msg);
  if (!ci.quotedMessage) return null;
  return { key: { remoteJid: msg.key.remoteJid, id: ci.stanzaId, participant: ci.participant }, message: ci.quotedMessage, sender: ci.participant };
}
export function quotedText(msg) {
  const q = getQuoted(msg);
  return q ? getText(q) : '';
}
export function mediaOf(msg) {
  for (const m of [msg, getQuoted(msg)]) {
    if (!m) continue;
    const c = content(m);
    const t = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'].find((k) => c[k]);
    if (t) return { type: t.replace('Message', ''), msg: m, node: c[t] };
  }
  return null;
}
export const download = (sock, m) =>
  downloadMediaMessage(m, 'buffer', {}, { logger: silent, reuploadRequest: sock.updateMediaMessage });

export function targets(msg, args = []) {
  const ci = ctxInfo(msg);
  const out = [...(ci.mentionedJid || [])];
  if (!out.length && ci.participant && ci.quotedMessage) out.push(ci.participant);
  if (!out.length) for (const a of args) if (digits(a).length >= 7) out.push(digits(a) + '@s.whatsapp.net');
  return out.map(jidNormalizedUser);
}

// ---- group helpers -------------------------------------------------------
const metaCache = new NodeCache({ stdTTL: 60, useClones: false });
// Newer WhatsApp groups can list members by a hidden id (@lid) with the phone number in another field,
// so compare on every id we know for each person, not just one.
const idsOf = (p) => [p.id, p.jid, p.phoneNumber, p.lid, p.pn].filter(Boolean).map(digits).filter(Boolean);
export async function groupInfo(sock, jid, sender, extra = []) {
  let meta = metaCache.get(jid);
  if (!meta) {
    meta = await sock.groupMetadata(jid);
    metaCache.set(jid, meta);
  }
  const adminParts = meta.participants.filter((p) => p.admin);
  const adminSet = new Set(adminParts.flatMap(idsOf));
  const mine = [sock.user?.id, sock.user?.lid, sock.user?.phoneNumber].filter(Boolean).map(digits);
  const who = [sender, ...extra].filter(Boolean).map(digits);
  return {
    meta,
    admins: adminParts.map((p) => jidNormalizedUser(p.id)),
    isAdmin: who.some((d) => adminSet.has(d)),
    isBotAdmin: mine.some((d) => adminSet.has(d)),
  };
}
export const dropMeta = (jid) => metaCache.del(jid);

// ---- animation (edit a message through frames) ---------------------------
export async function animate(ctx, frames, ms = 1200) {
  const sent = await ctx.reply(frames[0]);
  for (const f of frames.slice(1)) {
    await sleep(ms);
    await ctx.sock.sendMessage(ctx.jid, { text: f, edit: sent.key });
  }
  return sent;
}

export const usage = (ctx, u) => ctx.reply(`Usage: ${ctx.prefix}${ctx.name} ${u}`);

// Turn network/API failures into something a person can act on.
export function friendlyError(e) {
  const st = e?.response?.status, code = e?.code;
  if (st === 429) return 'That service is rate-limiting me right now. Try again in a minute.';
  if (st === 404) return 'Nothing found for that.';
  if (st === 401 || st === 403) return 'That service refused the request (it may need a key or is blocking this server).';
  if (st >= 500) return 'That service is down at the moment. Try again later.';
  if (code === 'ECONNABORTED' || /timeout/i.test(e?.message || '')) return 'That took too long to answer. Try again.';
  if (['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'EAI_AGAIN'].includes(code) || e?.isAxiosError) return 'Could not reach that service. Try again in a moment.';
  return 'Something went wrong running that command.';
}
