import config from '../config.js';
import db from './database.js';
import { digits } from './helpers.js';

export const isOwner = (jid, fromMe) => !!fromMe || config.owners.includes(digits(jid));
export const isSudo = (jid) => db.data.sudo.includes(digits(jid));
