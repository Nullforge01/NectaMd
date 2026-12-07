const map = new Map();
export function checkCooldown(user, cmd, ms) {
  const k = `${user}:${cmd}`, now = Date.now(), last = map.get(k) || 0;
  if (now - last < ms) return Math.ceil((ms - (now - last)) / 1000);
  map.set(k, now);
  return 0;
}
