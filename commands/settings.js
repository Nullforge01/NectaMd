import fs from 'fs';
import config from '../config.js';
import { C, box } from '../lib/define.js';
import { usage, digits, targets, mediaOf, download, toJid } from '../lib/helpers.js';

const c = C('SETTINGS');
const own = { ownerOnly: true };
const toggle = (key, desc) =>
  c(key, `${desc} (on/off)`, (x) => {
    const v = (x.args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(v)) return x.reply(`${key} is currently *${x.settings[key] ? 'on' : 'off'}*. Use ${x.prefix}${key} on|off`);
    x.settings[key] = v === 'on'; x.db.write();
    return x.reply(`✅ ${key} ${v}`);
  }, own);

export default [
  c('setprefix', 'Set prefix: setprefix <char|multi|none>', (x) => {
    const v = x.args[0];
    if (!v) return usage(x, '<char|multi|none>');
    const s = x.settings;
    if (v === 'multi') { s.multi = true; s.noprefix = false; }
    else if (v === 'none') {
      if (s.mode !== 'private') return x.reply('⚠️ No-prefix mode only works with mode private (ban protection). Run `mode private` first.');
      s.noprefix = true; s.multi = false;
    } else if (config.prefixes.includes(v)) { s.prefix = v; s.multi = false; s.noprefix = false; }
    else return x.reply(`Allowed: ${config.prefixes.join(' ')} multi none`);
    x.db.write();
    return x.reply(`✅ Prefix is now *${v}*`);
  }),
  c('prefix', 'Show current prefix', (x) => x.reply(`Prefix: *${x.settings.multi ? 'multi (' + config.prefixes.join(' ') + ')' : x.settings.noprefix ? 'none' : x.settings.prefix}*`)),
  c('resetprefix', 'Reset prefix to default', (x) => {
    Object.assign(x.settings, { prefix: config.defaultPrefix, multi: false, noprefix: false }); x.db.write();
    return x.reply(`✅ Prefix reset to *${config.defaultPrefix}*`);
  }, { sudoOnly: true }),
  c('mode', 'Bot mode: public|private|groups|inbox', (x) => {
    const v = (x.args[0] || '').toLowerCase();
    if (!['public', 'private', 'groups', 'inbox'].includes(v)) return x.reply(`Mode: *${x.settings.mode}*\nUse: mode public|private|groups|inbox`);
    x.settings.mode = v;
    if (v !== 'private') x.settings.noprefix = false;
    x.db.write();
    return x.reply(`✅ Mode: *${v}*`);
  }),
  c('botname', 'Rename the bot in menus', (x) => {
    if (!x.text) return usage(x, '<name>');
    x.settings.botname = x.text.slice(0, 30); x.db.write();
    return x.reply(`✅ Bot name: ${x.settings.botname}`);
  }, own),
  c('ownername', 'Set the displayed owner name', (x) => {
    if (!x.text) return usage(x, '<name>');
    x.settings.ownername = x.text.slice(0, 30); x.db.write();
    return x.reply('✅ Saved.');
  }, own),
  c('sudo', 'Manage sudo users: sudo add|del|list @user', async (x) => {
    const [a] = x.args, t = targets(x.msg, x.args.slice(1));
    if (a === 'list') return x.reply(box('SUDO', x.db.data.sudo.length ? x.db.data.sudo.map((n) => '+' + n) : ['(none)']));
    if (!['add', 'del'].includes(a) || !t.length) return usage(x, 'add|del|list @user');
    const n = digits(t[0]), s = x.db.data.sudo;
    if (a === 'add' && !s.includes(n)) s.push(n);
    if (a === 'del') x.db.data.sudo = s.filter((v) => v !== n);
    x.db.write();
    return x.reply(`✅ ${a === 'add' ? 'Added' : 'Removed'} +${n}`);
  }, own),
  c('addsudo', 'Add a sudo user', (x) => {
    const t = targets(x.msg, x.args);
    if (!t.length) return usage(x, '@user');
    const n = digits(t[0]);
    if (!x.db.data.sudo.includes(n)) x.db.data.sudo.push(n);
    x.db.write(); return x.reply(`✅ +${n} is now sudo.`);
  }, own),
  c('delsudo', 'Remove a sudo user', (x) => {
    const t = targets(x.msg, x.args);
    if (!t.length) return usage(x, '@user');
    x.db.data.sudo = x.db.data.sudo.filter((n) => n !== digits(t[0]));
    x.db.write(); return x.reply('✅ Removed.');
  }, own),
  c('listsudo', 'List sudo users', (x) => x.reply(box('SUDO', x.db.data.sudo.length ? x.db.data.sudo.map((n) => '+' + n) : ['(none)'])), own),
  c('language', 'Set bot language code (stored for AI/translate defaults)', (x) => {
    if (!x.args[0]) return x.reply(`Language: ${x.settings.language}`);
    x.settings.language = x.args[0].toLowerCase().slice(0, 5); x.db.write();
    return x.reply('✅ Saved.');
  }, own),
  c('backup', 'Send the database as a JSON file', async (x) => {
    await x.db.flush();
    await x.send({ document: Buffer.from(JSON.stringify(x.db.data, null, 2)), mimetype: 'application/json', fileName: `necta-backup-${Date.now()}.json` });
  }, own),
  toggle('autoread', 'Auto-read messages'),
  toggle('autotyping', 'Show typing while handling commands'),
  toggle('autorecording', 'Show recording while handling commands'),
  toggle('alwaysonline', 'Stay online'),
  toggle('autoviewstatus', 'Auto-view statuses'),
  toggle('anticall', 'Reject incoming calls'),
  c('botdp', 'Set the bot WhatsApp profile picture (reply to an image, or "botdp default")', async (x) => {
    const m = mediaOf(x.msg);
    let buf;
    if ((x.args[0] || '').toLowerCase() === 'default') {
      const f = new URL('../assets/bot-dp.jpg', import.meta.url);
      if (!fs.existsSync(f)) return x.reply('The default picture file is missing (assets/bot-dp.jpg).');
      buf = fs.readFileSync(f);
    } else {
      if (m?.type !== 'image') return x.reply('Reply to an image, or send *botdp default* to use the NECTA MD logo.');
      buf = await download(x.sock, m.msg);
    }
    await x.sock.updateProfilePicture(x.sock.user.id, buf);
    return x.reply('✅ Profile picture updated.');
  }, own),
  c('stickerpack', 'Set sticker pack: stickerpack <pack> | <author>', (x) => {
    const [p, a] = x.text.split('|').map((s) => s.trim());
    if (!p) return x.reply(`Pack: ${x.settings.stickerpack} | ${x.settings.stickerauthor}`);
    x.settings.stickerpack = p; if (a) x.settings.stickerauthor = a; x.db.write();
    return x.reply('✅ Sticker pack saved.');
  }, own),
  c('settings', 'Show all bot settings', (x) => x.reply(box('SETTINGS', Object.entries(x.settings).map(([k, v]) => `${k}: ${v}`))), own),
  c('resetsettings', 'Reset all settings to defaults', (x) => {
    const keep = x.db.data.settings.botname;
    x.db.data.settings = { ...x.db.data.settings, prefix: config.defaultPrefix, mode: config.defaultMode, multi: false, noprefix: false, autoread: false, autotyping: false, autorecording: false, alwaysonline: false, autoviewstatus: false, anticall: false, lockdown: false, botname: keep };
    x.db.write(); return x.reply('✅ Settings reset.');
  }, own),
  c('setautofollow', 'Toggle auto-follow of channels on first connect', (x) => {
    const v = (x.args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(v)) return x.reply(`autofollow is ${x.settings.autofollow ? 'on' : 'off'}`);
    x.settings.autofollow = v === 'on'; x.db.write(); return x.reply('✅ Saved.');
  }),
  c('setchannels', 'Set auto-follow channels: setchannels id1 id2 ...', (x) => {
    const ids = x.args.map((a) => a.replace('@newsletter', '')).filter((a) => /^[\w]{10,}$/.test(a));
    if (!ids.length) return x.reply(`Current: ${x.db.data.channels.join(', ')}\nUse: setchannels <id> <id> ...`);
    x.db.data.channels = ids; x.db.data.autoFollowed = false; x.db.write();
    return x.reply(`✅ ${ids.length} channels saved. They will be followed on the next connect.`);
  }),
  c('setmenuimage', 'Replace the menu image (reply to an image)', async (x) => {
    const m = mediaOf(x.msg);
    if (m?.type !== 'image') return x.reply('Reply to an image.');
    fs.writeFileSync(config.menu.image, await download(x.sock, m.msg));
    return x.reply('✅ Menu image replaced.');
  }, own),
];
