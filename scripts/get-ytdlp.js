// Runs after `npm install`: downloads the standalone yt-dlp binary into ./bin (Linux only, failures are non-fatal).
import fs from 'fs';

if (process.platform !== 'linux' || process.env.SKIP_YTDLP) process.exit(0);
const file = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
try {
  const r = await fetch(`https://github.com/yt-dlp/yt-dlp/releases/latest/download/${file}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  fs.mkdirSync('bin', { recursive: true });
  fs.writeFileSync('bin/yt-dlp', Buffer.from(await r.arrayBuffer()), { mode: 0o755 });
  console.log('yt-dlp installed');
} catch (e) {
  console.log('yt-dlp not installed (downloads fall back to other sources):', e.message);
}
