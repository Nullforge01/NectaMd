import fs from 'fs';
import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import config from '../config.js';
import { log } from './logger.js';
import { getMongo } from './mongo.js';

const defaults = () => ({
  settings: {
    prefix: config.defaultPrefix, mode: config.defaultMode, multi: false, noprefix: false,
    botname: config.name, menustyle: 'list', menustyledm: 'text', menustyleme: 'text', ownername: config.developer, language: 'en',
    autoread: false, autotyping: false, autorecording: false, alwaysonline: false,
    autoviewstatus: false, anticall: false, autofollow: true, lockdown: false,
    stickerpack: config.name, stickerauthor: config.developer,
  },
  users: {}, groups: {}, sudo: [], banned: [], silenced: [], ghosted: [],
  mutedIn: {}, subs: [], autoFollowed: false, audit: [], notes: {}, todos: {}, afk: {},
  channels: config.channels.map((c) => c.id),
});

class Store {
  constructor() { this.data = defaults(); this._t = null; }
  async init() {
    if (config.session.mode === 'mongo') {
      this.col = (await getMongo()).collection('necta_db');
      const doc = await this.col.findOne({ _id: 'main' });
      if (doc) this.data = { ...defaults(), ...doc.data };
    } else {
      fs.mkdirSync('./data', { recursive: true });
      this.low = new Low(new JSONFile('./data/db.json'), defaults());
      await this.low.read();
      this.low.data = { ...defaults(), ...this.low.data, settings: { ...defaults().settings, ...(this.low.data?.settings || {}) } };
      this.data = this.low.data;
    }
    this.data.settings = { ...defaults().settings, ...this.data.settings };
    return this;
  }
  write() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.flush().catch((e) => log.error(e, 'db write failed')), 1000);
  }
  async flush() {
    if (this.col) await this.col.replaceOne({ _id: 'main' }, { _id: 'main', data: this.data }, { upsert: true });
    else await this.low.write();
  }
  user(n) { return (this.data.users[n] ||= { points: 0, warns: 0, cmds: 0, seen: Date.now() }); }
  group(j) {
    return (this.data.groups[j] ||= { welcome: false, goodbye: false, antilink: false, antidelete: false, raidguard: false, anon: false, warns: {}, flood: {} });
  }
  reset() { this.data = defaults(); if (this.low) this.low.data = this.data; this.write(); }
}
export default new Store();
