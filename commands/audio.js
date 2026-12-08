import { C } from '../lib/define.js';
import { mediaOf, download } from '../lib/helpers.js';
import { applyEffect, FILTERS, MediaError } from '../services/media-audio.js';

const c = C('AUDIO');
const fx = (name, desc) =>
  c(name, desc, async (x) => {
    const m = mediaOf(x.msg);
    if (!m || !['audio', 'video'].includes(m.type)) throw new MediaError('Reply to an audio or voice note.');
    await x.react('🎧');
    await x.send({ audio: await applyEffect(await download(x.sock, m.msg), name), mimetype: 'audio/mpeg', ptt: false });
  }, { cooldown: 8000 });

export default [
  fx('bass', 'Bass boost'), fx('nightcore', 'Nightcore (faster + higher)'), fx('earrape', 'Loud and crunchy (turn volume down!)'),
  fx('reverse', 'Play backwards'), fx('robot', 'Robot voice'), fx('chipmunk', 'Chipmunk voice'),
  fx('deep', 'Deep voice'), fx('slow', 'Slow down'), fx('fast', 'Speed up'),
  fx('echo', 'Add echo'), fx('vibrato', 'Vibrato wobble'), fx('8d', '8D rotating audio'),
].filter((cmd) => FILTERS[cmd.name]);
