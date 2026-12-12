import './lib/fonts.js';
import './lib/bins.js';
import fs from 'fs';
import { Boom } from '@hapi/boom';
import {
  makeWASocket,
  DisconnectReason, fetchLatestBaileysVersion, makeCacheableSignalKeyStore, useMultiFileAuthState, delay, jidNormalizedUser,
} from './lib/baileys.js';
import config from './config.js';
import db from './lib/database.js';
import { log, silent } from './lib/logger.js';
import { loadCommands, commands } from './lib/loader.js';
import { handleUpsert } from './lib/router.js';
import { startHealth } from './lib/health.js';
import { autoFollow } from './lib/auto-follow.js';
import { ensureAssets } from './lib/assets.js';
import { getMongo } from './lib/mongo.js';
import { useMongoAuthState } from './lib/mongo-session.js';
import { digits } from './lib/helpers.js';
import { restoreSubs } from './lib/subsessions.js';

const state = { connected: false, sock: null, retries: 0 };
globalThis.NECTA = state;

async function authState() {
  if (config.session.mode === 'mongo') return useMongoAuthState((await getMongo()).collection('necta_auth'));
  fs.mkdirSync(config.session.dir, { recursive: true });
  return useMultiFileAuthState(config.session.dir);
}

async function start() {
  const { state: auth, saveCreds } = await authState();
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));

  const sock = makeWASocket({
    version,
    logger: silent,
    printQRInTerminal: false,
    browser: ['Ubuntu', 'Chrome', '20.0.04'],
    auth: { creds: auth.creds, keys: makeCacheableSignalKeyStore(auth.keys, silent) },
    markOnlineOnConnect: false,
    syncFullHistory: false,
    getMessage: async () => undefined,
  });
  state.sock = sock;
  sock.ev.on('creds.update', saveCreds);

  // headless login: pairing code, no QR needed
  state.requestMainCode = async () => {
    if (sock.authState.creds.registered) throw new Error('This bot is already linked.');
    const number = digits(config.pairNumber || config.owners[0]);
    if (!number) throw new Error('Set PAIR_NUMBER (or OWNER_NUMBER) in the environment to pair.');
    const code = await sock.requestPairingCode(number);
    const pretty = code?.match(/.{1,4}/g)?.join('-') || code;
    state.pairCode = { code: pretty, number, at: Date.now() };
    log.info(`PAIRING CODE for ${number}: ${pretty}`);
    console.log(`\n=== ${config.name} pairing code: ${pretty} ===\nWhatsApp > Linked devices > Link with phone number\n`);
    return state.pairCode;
  };
  if (!sock.authState.creds.registered && !state.pairing) {
    state.pairing = true;
    await delay(3000);
    try { await state.requestMainCode(); } catch (e) { log.error(e, 'pairing code request failed'); state.pairing = false; }
  }

  sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
    if (connection === 'open') {
      state.connected = true; state.retries = 0; state.pairing = false; state.pairCode = null;
      log.info(`${config.name} connected as ${jidNormalizedUser(sock.user.id)}`);
      await autoFollow(sock);
      const o = config.owners[0] && `${config.owners[0]}@s.whatsapp.net`;
      if (o) sock.sendMessage(o, { text: `✅ *${config.name}* is online.\n_${config.motto}_ — ${commands.size} command names loaded.` }).catch(() => {});
    }
    if (connection === 'close') {
      state.connected = false;
      const code = new Boom(lastDisconnect?.error)?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        log.error('Logged out. Clear the session (auth/ or Mongo necta_auth) and pair again.');
        return;
      }
      // never linked and the code went unused: reconnect with a fresh code (not too fast, WhatsApp rate-limits requests)
      const unlinked = !sock.authState.creds.registered;
      if (unlinked) state.pairing = false;
      const wait = unlinked ? 20000 : Math.min(30000, 2000 * 2 ** Math.min(state.retries++, 4));
      log.warn(`connection closed (${code}); reconnecting in ${wait / 1000}s`);
      setTimeout(() => start().catch((e) => log.error(e, 'restart failed')), wait);
    }
  });

  sock.ev.on('messages.upsert', (u) => handleUpsert(sock, u));

  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    const g = db.data.groups[id];
    if (!g || !(g.welcome || g.goodbye)) return;
    const meta = await sock.groupMetadata(id).catch(() => null);
    for (const p of participants) {
      const jid = typeof p === 'string' ? p : p.id;
      if (action === 'add' && g.welcome) await sock.sendMessage(id, { text: `👋 Welcome @${digits(jid)} to *${meta?.subject || 'the group'}*!\n_${config.name}_`, mentions: [jid] });
      if (action === 'remove' && g.goodbye) await sock.sendMessage(id, { text: `😢 @${digits(jid)} left. Goodbye!`, mentions: [jid] });
    }
  });

  sock.ev.on('call', async (calls) => {
    if (!db.data.settings.anticall) return;
    for (const c of calls) if (c.status === 'offer') {
      await sock.rejectCall(c.id, c.from).catch(() => {});
      await sock.sendMessage(c.from, { text: '📵 Calls are not allowed. Please send a message instead.' }).catch(() => {});
    }
  });
}

await db.init();
await ensureAssets();
await loadCommands();
startHealth(state);
start().catch((e) => { log.error(e, 'fatal'); process.exit(1); });
setTimeout(() => restoreSubs().catch((e) => log.error(e, 'restoring extra sessions failed')), 20000);

process.on('unhandledRejection', (e) => log.error(e, 'unhandledRejection'));
process.on('uncaughtException', (e) => log.error(e, 'uncaughtException'));
process.on('SIGTERM', async () => { await db.flush().catch(() => {}); process.exit(0); });
