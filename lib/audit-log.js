import db from './database.js';

export function audit(entry) {
  db.data.audit.push({ t: Date.now(), ...entry });
  if (db.data.audit.length > 500) db.data.audit.splice(0, db.data.audit.length - 500);
  db.write();
}
