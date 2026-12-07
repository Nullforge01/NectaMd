// Makes the bundled DejaVu font visible to sharp/librsvg so logo text renders even on hosts with no system fonts.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

try {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts');
  const cache = path.join(os.tmpdir(), 'necta-fontcache');
  fs.mkdirSync(cache, { recursive: true });
  const conf = path.join(os.tmpdir(), 'necta-fonts.conf');
  fs.writeFileSync(conf, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${dir}</dir><dir>/usr/share/fonts</dir><cachedir>${cache}</cachedir></fontconfig>`);
  process.env.FONTCONFIG_FILE ||= conf;
} catch { /* non-fatal: falls back to system fonts */ }
