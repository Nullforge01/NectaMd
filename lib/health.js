import crypto from 'crypto';
import express from 'express';
import config from '../config.js';
import { log } from './logger.js';
import { startSub, stopSub, listSubs, MAX } from './subsessions.js';
import db from './database.js';
import { digits } from './helpers.js';

// Pairing API for a website or script. Disabled unless PAIR_API_KEY is set in the environment.
// Send the key as ?key=..., an x-api-key header, or "Authorization: Bearer ...".
const hits = new Map();
const tooMany = (ip) => {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 60; // per minute per IP (a page polling /pair/status every few seconds stays under this)
};
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function startHealth(state) {
  const app = express();
  app.get('/', (_, res) => res.send(`${config.name} is running. ${config.motto}.`));
  app.get('/health', (_, res) => res.status(200).json({ ok: true, connected: state.connected, uptime: process.uptime() }));

  const api = express.Router();
  api.use((req, res, next) => {
    const want = process.env.PAIR_API_KEY;
    if (!want) return res.status(503).json({ ok: false, error: 'Pairing API is disabled. Set PAIR_API_KEY in the environment to enable it.' });
    const got = req.query.key || req.get('x-api-key') || (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!got || !same(String(got), want)) return res.status(401).json({ ok: false, error: 'Missing or wrong API key.' });
    if (tooMany(req.ip)) return res.status(429).json({ ok: false, error: 'Too many requests. Wait a minute.' });
    next();
  });
  const num = (req, res) => {
    const n = digits(req.query.number);
    if (n.length < 8 || n.length > 15) { res.status(400).json({ ok: false, error: 'Give ?number= with country code, digits only (e.g. 263712345678).' }); return null; }
    return n;
  };

  // New code for a number that wants to link its own WhatsApp as an extra session
  api.get('/', async (req, res) => {
    const n = num(req, res); if (!n) return;
    if (config.owners.includes(n)) return res.status(409).json({ ok: false, error: 'That number is the main bot.' });
    try {
      const code = await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(Object.assign(new Error('Timed out waiting for WhatsApp to give a code. Try again.'), { userMessage: 'Timed out waiting for WhatsApp to give a code. Try again.' })), 40000);
        startSub(n, (c) => { clearTimeout(t); resolve(c); }).catch((e) => { clearTimeout(t); reject(e); });
      });
      res.json({ ok: true, number: n, code, expiresInSeconds: 180, steps: 'WhatsApp > Settings > Linked devices > Link a device > Link with phone number instead > enter the code' });
    } catch (e) {
      const full = /slot|already has a session/i.test(e.message);
      res.status(full ? 409 : 400).json({ ok: false, error: e.userMessage || e.message });
    }
  });
  api.get('/status', (req, res) => {
    const n = num(req, res); if (!n) return;
    const live = listSubs().find((s) => s.number === n);
    res.json({ ok: true, number: n, linked: !!live?.connected, pending: !!live && !live.connected, remembered: (db.data.subs || []).includes(n) });
  });
  api.get('/list', (_, res) => res.json({ ok: true, max: MAX, sessions: listSubs() }));
  api.post('/stop', async (req, res) => {
    const n = num(req, res); if (!n) return;
    res.json({ ok: true, number: n, stopped: await stopSub(n) });
  });
  // The main bot's own pairing code (so you do not have to dig through logs)
  api.get('/main', (_, res) => {
    if (state.connected) return res.json({ ok: true, linked: true });
    const c = state.pairCode;
    if (!c) return res.status(404).json({ ok: false, error: 'No code yet. Wait a few seconds, or POST /pair/main/refresh.' });
    const age = Math.round((Date.now() - c.at) / 1000);
    res.json({ ok: true, linked: false, number: c.number, code: c.code, ageSeconds: age, probablyExpired: age > 150 });
  });
  api.post('/main/refresh', async (_, res) => {
    try { res.json({ ok: true, ...(await state.requestMainCode()) }); } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
  });
  app.use('/pair', api);

  app.listen(config.port, () => log.info(`health endpoint on :${config.port}/health${process.env.PAIR_API_KEY ? ' • pairing API on /pair' : ''}`));
}
