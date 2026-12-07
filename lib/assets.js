import fs from 'fs';
import sharp from 'sharp';
import config from '../config.js';
import { log } from './logger.js';

// Menu artwork: friendly robot mascot. SVG ships in the repo, JPG is rendered on first boot.
export async function ensureAssets() {
  fs.mkdirSync('assets', { recursive: true });
  for (const [svg, jpg] of [[config.menu.svg, config.menu.image], ['assets/bot-dp.svg', 'assets/bot-dp.jpg']]) {
    if (fs.existsSync(jpg) || !fs.existsSync(svg)) continue;
    try {
      await sharp(fs.readFileSync(svg), { density: 200 }).resize(900, 1020).jpeg({ quality: 90 }).toFile(jpg);
      log.info(`rendered ${jpg}`);
    } catch (e) { log.warn(`could not render ${jpg}: ${e.message}`); }
  }
}
