// Finds ffmpeg and yt-dlp. ffmpeg comes from the ffmpeg-static package (works on Render, no apt needed);
// yt-dlp is downloaded into ./bin by scripts/get-ytdlp.js after `npm install`.
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
let ff = process.env.FFMPEG_PATH || '';
if (!ff) { try { ff = require('ffmpeg-static') || ''; } catch { /* package not installed */ } }
if (!ff || !fs.existsSync(ff)) ff = 'ffmpeg';
process.env.FFMPEG_PATH ||= ff; // sticker maker (fluent-ffmpeg) reads this

export const ffmpegBin = () => ff;
export const hasFfmpeg = () => spawnSync(ff, ['-version']).status === 0;

const local = path.join(process.cwd(), 'bin', 'yt-dlp');
export const ytdlpBin = () => {
  if (fs.existsSync(local)) return local;
  return spawnSync('yt-dlp', ['--version']).status === 0 ? 'yt-dlp' : null;
};
