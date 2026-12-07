import config from '../../config.js';

export class ChError extends Error {
  constructor(m) { super(m); this.userMessage = m; }
}

// Newsletter methods differ across Baileys forks; always capability-check.
export function cap(sock, fn) {
  if (typeof sock[fn] !== 'function') throw new ChError(`This Baileys build does not support "${fn}". Update @whiskeysockets/baileys or use a fork that has it.`);
  return sock[fn].bind(sock);
}

// Accepts: 120363…@newsletter, 0029Vb… id, or https://whatsapp.com/channel/<code>
export async function resolveChannel(sock, input) {
  const raw = (input || '').trim() || config.channels[0].id;
  const link = raw.match(/whatsapp\.com\/channel\/([\w-]+)/i);
  if (link) {
    const meta = await cap(sock, 'newsletterMetadata')('invite', link[1]);
    return { jid: meta.id, meta };
  }
  const jid = raw.includes('@') ? raw : `${raw}@newsletter`;
  return { jid };
}

export const metaOf = async (sock, jid) => cap(sock, 'newsletterMetadata')('jid', jid);
