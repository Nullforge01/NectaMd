import config from '../config.js';
import db from './database.js';
import { log } from './logger.js';
import { sleep } from './helpers.js';

// Follows the configured channels once, on first successful connection.
export async function autoFollow(sock) {
  if (db.data.autoFollowed || !db.data.settings.autofollow) return;
  if (typeof sock.newsletterFollow !== 'function') { log.warn('newsletterFollow unavailable in this Baileys build'); return; }
  let ok = 0;
  for (const id of db.data.channels) {
    try { await sock.newsletterFollow(`${id}@newsletter`); ok++; } catch (e) { log.warn(`follow ${id} failed: ${e.message}`); }
    await sleep(2500);
  }
  db.data.autoFollowed = ok > 0;
  db.write();
  log.info(`auto-followed ${ok}/${db.data.channels.length} channels`);
}
