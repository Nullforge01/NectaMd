import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { ffmpegBin, hasFfmpeg } from '../lib/bins.js';
export { hasFfmpeg };

export class MediaError extends Error {
  constructor(m) { super(m); this.userMessage = m; }
}

export const FILTERS = {
  bass: 'equalizer=f=54:width_type=o:width=2:g=18,volume=0.9',
  nightcore: 'aresample=44100,asetrate=44100*1.25,aresample=44100',
  earrape: 'volume=5,acompressor=threshold=-18dB:ratio=9,alimiter=limit=0.9',
  reverse: 'areverse',
  robot: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
  chipmunk: 'aresample=44100,asetrate=44100*1.6,aresample=44100',
  deep: 'aresample=44100,asetrate=44100*0.75,aresample=44100',
  slow: 'atempo=0.7',
  fast: 'atempo=1.5',
  echo: 'aecho=0.8:0.9:1000:0.3',
  vibrato: 'vibrato=f=6:d=0.7',
  '8d': 'apulsator=hz=0.125',
};

export async function runFfmpeg(buffer, args, ext = 'mp3', inExt = 'bin') {
  if (!hasFfmpeg()) throw new MediaError('ffmpeg is not available on this host. Run npm install again (it installs ffmpeg-static) or set FFMPEG_PATH.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'necta-'));
  const inp = path.join(dir, `in.${inExt}`), out = path.join(dir, `out.${ext}`);
  try {
    fs.writeFileSync(inp, buffer);
    await new Promise((res, rej) => {
      const p = spawn(ffmpegBin(), ['-y', '-i', inp, ...args, out], { stdio: 'ignore' });
      const t = setTimeout(() => { p.kill('SIGKILL'); rej(new MediaError('Conversion timed out.')); }, 90000);
      p.on('error', () => { clearTimeout(t); rej(new MediaError('ffmpeg could not be started on this host.')); });
      p.on('close', (c) => { clearTimeout(t); c === 0 ? res() : rej(new MediaError('ffmpeg could not process that file.')); });
    });
    return fs.readFileSync(out);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

export const applyEffect = (buf, name) => runFfmpeg(buf, ['-vn', '-af', FILTERS[name], '-c:a', 'libmp3lame', '-b:a', '128k'], 'mp3');
// WhatsApp plays voice notes as Opus in an Ogg file.
export const toOpus = (buf, inExt = 'bin') => runFfmpeg(buf, ['-vn', '-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '1'], 'ogg', inExt);
export const toMp3 = (buf) => runFfmpeg(buf, ['-vn', '-c:a', 'libmp3lame', '-b:a', '128k'], 'mp3');
export const gifToMp4 = (buf) => runFfmpeg(buf, ['-movflags', 'faststart', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2'], 'mp4', 'gif');
