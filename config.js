import 'dotenv/config';

const env = (k, d = '') => process.env[k] || d;

export default {
  name: env('BOT_NAME', 'NECTA MD'),
  developer: env('DEVELOPER', 'nullforge'),
  brand: 'Wild Lirt Studio',
  tagline: 'Build Wild. Code Smart.',
  motto: 'Power beyond limits',
  version: '1.0.0',

  owners: [env('OWNER_NUMBER', '79243079195'), env('OWNER_NUMBER_2', '263719252824')].filter(Boolean),
  pairNumber: env('PAIR_NUMBER'),

  prefixes: ['.', '!', '/', '+', '#', '$', '@'],
  defaultPrefix: '.',
  defaultMode: 'public', // public | private | groups | inbox

  channels: [
    { id: '0029Vb7TBh3Ae5ViTphVEt0s', name: 'Dev Studio² (Wild Lirt Studio)' },
    { id: '0029VbEfjWY6WaKhbQUiCc2X', name: 'Channel 2' },
    { id: '0029VbE9GwO2P59fKhOKUT3B', name: 'Channel 3' },
    { id: '0029VbC4LOG545unjKVb9E2w', name: 'Channel 4' },
    { id: '0029VbCcags6mYPQv94JvD06', name: 'Songs💜!!' },
  ],

  categories: ['AI', 'DOWNLOAD', 'AUDIO', 'LOGO', 'GROUP', 'SETTINGS', 'TOOLS', 'SEARCH', 'GAMES', 'FUN', 'DP', 'UTILITY', 'OWNER', 'MISC', 'DANGEROUS', 'CHANNEL'],
  icons: { AI: '🤖', DOWNLOAD: '📥', AUDIO: '🎧', LOGO: '🎨', GROUP: '👥', SETTINGS: '⚙️', TOOLS: '🧰', SEARCH: '🔎', GAMES: '🎮', FUN: '🎉', DP: '🖼️', UTILITY: '🛠️', OWNER: '👑', MISC: '🎲', DANGEROUS: '☠️', CHANNEL: '📣' },
  menu: { perPage: 8, image: 'assets/menu-bg.jpg', svg: 'assets/menu-bg.svg' },

  limits: { ratePerMin: 10, cooldown: 3000, aiCooldown: 5000 },
  session: { mode: env('SESSION_MODE', 'disk'), mongoUri: env('MONGO_URI'), dir: './auth' },
  port: Number(env('PORT', '10000')),
  ownerOnlyNames: ['eval', 'exec', 'shell', 'panic', 'nuke-bot', 'self-destruct', 'kill-session'],
  sudoOnlyNames: ['setprefix', 'mode', 'setchannels', 'setautofollow'],
};
