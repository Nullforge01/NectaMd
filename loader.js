import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import config from '../config.js';
import { log } from './logger.js';

export const commands = new Map(); // name/alias -> command
export const list = [];            // unique commands

export async function loadCommands(dir = 'commands') {
  commands.clear(); list.length = 0;
  const walk = async (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) { await walk(p); continue; }
      if (!f.name.endsWith('.js')) continue;
      const mod = await import(pathToFileURL(path.resolve(p)).href);
      for (const c of mod.default || []) {
        if (!c.name || typeof c.run !== 'function') { log.warn(`bad command in ${p}`); continue; }
        c.name = c.name.toLowerCase();
        if (config.ownerOnlyNames.includes(c.name)) c.ownerOnly = true;
        if (config.sudoOnlyNames.includes(c.name)) c.sudoOnly = true;
        if (commands.has(c.name)) log.warn(`duplicate command ${c.name}`);
        commands.set(c.name, c);
        for (const a of c.aliases || []) commands.set(a.toLowerCase(), c);
        list.push(c);
      }
    }
  };
  await walk(dir);
  log.info(`loaded ${list.length} commands`);
  return commands;
}
