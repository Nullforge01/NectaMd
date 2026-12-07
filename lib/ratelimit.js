import config from '../config.js';
const hits = new Map();
// true => allowed
export function allow(user) {
  const now = Date.now();
  const arr = (hits.get(user) || []).filter((t) => now - t < 60000);
  if (arr.length >= config.limits.ratePerMin) { hits.set(user, arr); return false; }
  arr.push(now);
  hits.set(user, arr);
  return true;
}
