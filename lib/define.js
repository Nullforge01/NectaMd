// Tiny factory so every command file stays compact.
export const C = (category) => (name, description, run, opts = {}) => ({ name, category, description, run, ...opts });

export const box = (title, lines) =>
  `╭┈───〔 ${title} 〕┈───⊷\n${[].concat(lines).map((l) => `│ ${l}`).join('\n')}\n╰┈───────────────⊷`;
