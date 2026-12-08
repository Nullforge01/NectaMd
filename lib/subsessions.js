// Extra linked sessions: anyone can link THEIR OWN WhatsApp number with `.pair <number>`.
// Extra sessions run the same commands but never get owner/sudo powers.
import fs from 'fs';
import { Boom } from '@hapi/boom';
import {
  makeWASocket, DisconnectReason, fetchLatestBaileysVersion, makeCacheableSignalKeyStore,
  useMultiFileAuthState, delay, jidNormalizedUser,
} from './baileys.js';
import config from '../config.js';
import db from './database.js';
import { log, silent } from './logger.js';
import { getMongo } from './mongo.js';
import { useMongoAuthState } from './mongo-session.js';
import { handleUpsert } from './router.js';

export const MAX = Number(process.env.MAX_SUB_SESSIONS || 3);
const PAIR_WAIT_MS = 3 * 60 * 1000;
const subs = new Map(); // number -> { sock, connected, retries, stopped, timer }

const userError = (m) => Object.assign(new Error(m), { userMessage: m });
export const isOpen = () => (process.env.PAIR_OPEN || 'on').toLowerCase() !== 'off';
export const listSubs = () => [...subs.entries()].map(([number, s]) => ({ number, connected: s.connected }));
export const hasSub = (n) => subs.has(n);

async function authFor(n) {
  if (config.session.mode === 'mongo') return useMongoAuthState((await getMongo()).collection(`necta_auth_${n}`));
  const dir = `./auth-extra/${n}`;
  fs.mkdirSync(dir, { recursive: true });
  return useMultiFileAuthState(dir);
}

async function wipe(n) {
  try {
    if (config.session.mode === 'mongo') await (await getMongo()).collection(`necta_auth_${n}`).drop();
    else fs.rmSync(`./auth-extra/${n}`, { recursive: true, force: true });
  } catch { /* nothing to wipe */ }
}

function remember(n, on) {
  db.data.subs ||= [];
  const has = db.data.subs.includes(n);
  if (on && !has) db.data.subs.push(n);
  if (!on && has) db.data.subs = db.data.subs.filter((x) => x !== n);
  db.write();
}

export async function stopSub(n, { logout = true } = {}) {
  const rec = subs.get(n);
  if (rec) {
    rec.stopped = true;
    clearTimeout(rec.timer);
    try { if (logout && rec.connected) await rec.sock.logout(); else rec.sock?.end?.(); } catch { /* already closed */ }
    subs.delete(n);
  }
  await wipe(n);
  remember(n, false);
  return !!rec;
}

async function connect(n, rec, { onCode, restore } = {}) {
  const { state, saveCreds } = await authFor(n);
  if (restore && !state.creds.registered) throw userError('no saved session'); // never request a code on restore
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
  const sock = makeWASocket({
    version, logger: silent, printQRInTerminal: false, browser: ['Ubuntu', 'Chrome', '20.0.04'],
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, silent) },
    markOnlineOnConnect: false, syncFullHistory: false, getMessage: async () => undefined,
  });
  rec.sock = sock;
  sock.ev.on('creds.update', saveCreds);

  if (!sock.authState.creds.registered) {
    await delay(3000);
    const raw = await sock.requestPairingCode(n);
    onCode?.(raw?.match(/.{1,4}/g)?.join('-') || raw);
    rec.timer = setTimeout(() => { if (!rec.connected) stopSub(n, { logout: false }); }, PAIR_WAIT_MS);
  }

  sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
    if (rec.stopped) return;
    if (connection === 'open') {
      rec.connected = true; rec.retries = 0;
      clearTimeout(rec.timer);
      remember(n, true);
      log.info(`extra session +${n} connected`);
      const me = jidNormalizedUser(sock.user.id);
      sock.sendMessage(me, {
        text: `✅ *${config.name}* is now linked to this number.\nSend *.menu* in any chat to start.\n\nTo unlink: WhatsApp → Linked devices, or send *.pair stop ${n}*.`,
      }).catch(() => {});
    }
    if (connection === 'close') {
      rec.connected = false;
      const code = new Boom(lastDisconnect?.error)?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) { log.info(`extra session +${n} logged out`); await stopSub(n, { logout: false }); return; }
      const wait = Math.min(30000, 2000 * 2 ** Math.min(rec.retries++, 4));
      setTimeout(() => { if (!rec.stopped) connect(n, rec).catch((e) => log.error(e, `extra session +${n} reconnect failed`)); }, wait);
    }
  });
  sock.ev.on('messages.upsert', (u) => handleUpsert(sock, u, { sub: true }));
}

export async function startSub(n, onCode) {
  if (subs.has(n)) throw userError('That number already has a session. Send *.pair stop ' + n + '* first if you want a fresh code.');
  if (subs.size >= MAX) throw userError(`All ${MAX} extra session slots are in use right now. Try again later.`);
  const rec = { sock: null, connected: false, retries: 0, stopped: false, timer: null };
  subs.set(n, rec);
  try { await connect(n, rec, { onCode }); } catch (e) {
    subs.delete(n); await wipe(n);
    throw e.userMessage ? e : userError('Could not get a pairing code. Check the number (country code, digits only) and try again.');
  }
}

// On boot: bring back sessions that were linked before the restart.
export async function restoreSubs() {
  for (const n of [...(db.data.subs || [])].slice(0, MAX)) {
    const rec = { sock: null, connected: false, retries: 0, stopped: false, timer: null };
    subs.set(n, rec);
    try { await connect(n, rec, { restore: true }); } catch (e) {
      subs.delete(n); remember(n, false);
      log.warn(`extra session +${n} not restored (${e.message})`);
    }
    await delay(4000);
  }
}
