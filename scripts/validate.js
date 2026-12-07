// npm run validate  → loads every command file and checks shape/duplicates
import { loadCommands, list } from '../lib/loader.js';
import config from '../config.js';

await loadCommands();
const by = {};
for (const c of list) (by[c.category] ||= []).push(c);
let bad = 0;
for (const k of config.categories) console.log(k.padEnd(10), String((by[k] || []).length).padStart(3));
for (const c of list) {
  if (!config.categories.includes(c.category)) { console.log('unknown category', c.name, c.category); bad++; }
  if (!c.description) { console.log('missing description', c.name); bad++; }
}
console.log('TOTAL', list.length, bad ? `(${bad} problems)` : '(ok)');
process.exit(bad ? 1 : 0);
