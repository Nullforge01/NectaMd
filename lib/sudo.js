import config from '../config.js';
import db from './database.js';
import { digits } from './helpers.js';

export const isOwner = (jid, fromMe) => !!fromMe || config.owners.includes(digits(jid));
export const isSudo = (jid) => db.data.sudo.includes(digits(jid));

// Owner = you typed it from the bot's own account, or your number is an owner number.
// Newer WhatsApp can hide numbers behind @lid ids, so every id on the message is checked,
// plus the bot's own number and hidden id.
export function isOwnerMsg(msg, sock) {
  if (msg.key.fromMe) return true;
  const mine = [digits(sock?.user?.id), digits(sock?.user?.lid)].filter(Boolean);
  const ok = new Set([...config.owners, ...config.ownerIds, ...mine]);
  const k = msg.key;
  const group = String(k.remoteJid || '').endsWith('@g.us');
  const ids = group ? [k.participant, k.participantAlt, k.participantPn] : [k.remoteJid, k.remoteJidAlt, k.participant, k.participantAlt];
  return ids.filter(Boolean).some((j) => ok.has(digits(j)));
}
