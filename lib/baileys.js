// Baileys is published as CommonJS, so named ESM imports can fail. Import it once here and re-export what we use.
import * as ns from '@whiskeysockets/baileys';

const pkg = ns.default && (typeof ns.default === 'object' || typeof ns.default === 'function') ? ns.default : ns;
const pick = (k) => ns[k] ?? pkg[k] ?? pkg.default?.[k];

export const makeWASocket =
  typeof pkg === 'function' ? pkg
    : typeof pkg.default === 'function' ? pkg.default
      : typeof pkg.makeWASocket === 'function' ? pkg.makeWASocket
        : ns.makeWASocket;

export const useMultiFileAuthState = pick('useMultiFileAuthState');
export const makeCacheableSignalKeyStore = pick('makeCacheableSignalKeyStore');
export const fetchLatestBaileysVersion = pick('fetchLatestBaileysVersion');
export const DisconnectReason = pick('DisconnectReason');
export const jidNormalizedUser = pick('jidNormalizedUser');
export const downloadMediaMessage = pick('downloadMediaMessage');
export const normalizeMessageContent = pick('normalizeMessageContent');
export const BufferJSON = pick('BufferJSON');
export const initAuthCreds = pick('initAuthCreds');
export const proto = pick('proto');
export const delay = pick('delay');
export const generateWAMessageFromContent = pick('generateWAMessageFromContent');
export const prepareWAMessageMedia = pick('prepareWAMessageMedia');
