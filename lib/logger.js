import pino from 'pino';

export const ring = [];
const stream = {
  write(line) {
    process.stdout.write(line);
    ring.push(line.trim());
    if (ring.length > 300) ring.shift();
  },
};
export const log = pino({ level: 'info' }, stream);
// Set BAILEYS_LOG=warn on Render to see WhatsApp connection/decrypt problems in the logs.
export const silent = pino({ level: process.env.BAILEYS_LOG || 'silent' });
