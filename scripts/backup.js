// npm run backup  → copies data/db.json to data/backups/
import fs from 'fs';
fs.mkdirSync('data/backups', { recursive: true });
if (!fs.existsSync('data/db.json')) { console.log('no data/db.json yet'); process.exit(0); }
const out = `data/backups/db-${Date.now()}.json`;
fs.copyFileSync('data/db.json', out);
console.log('saved', out);
