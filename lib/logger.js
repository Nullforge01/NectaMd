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
export const silent = pino({ level: 'silent' });
