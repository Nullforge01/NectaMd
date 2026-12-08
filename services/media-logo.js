import sharp from 'sharp';

const esc = (s) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const FONT = "DejaVu Sans, Arial, Helvetica, sans-serif";

// bg: [c1,c2] gradient or colour; fill: [stops] or colour; glow/stroke/layers optional
export const STYLES = {
  neon: { bg: '#0a0014', fill: '#ffffff', glow: '#ff2bd6' },
  glitch: { bg: '#0b0b0b', fill: '#ffffff', layers: [['#ff0040', -5, -2], ['#00e5ff', 5, 2]] },
  galaxy: { bg: ['#05010f', '#2b0a5e'], fill: ['#ffffff', '#b794ff', '#59c3ff'], stars: true },
  '3d': { bg: ['#dfe9f3', '#ffffff'], fill: '#2563eb', layers: [['#1e3a8a', 1, 1], ['#1e3a8a', 2, 2], ['#1e3a8a', 3, 3], ['#1e3a8a', 4, 4], ['#1e3a8a', 5, 5], ['#1e3a8a', 6, 6]] },
  flag: { bg: '#101010', fill: ['#00a651', '#ffd200', '#ef3340', '#000000'], stroke: '#ffffff', hstripes: true },
  typography: { bg: '#fffaf0', fill: '#111111', stroke: null, spacing: 6 },
  fire: { bg: ['#1a0500', '#000000'], fill: ['#fff176', '#ff9800', '#e53935'], glow: '#ff5722', vertical: true },
  ice: { bg: ['#021b2b', '#0a3a5c'], fill: ['#ffffff', '#b3e5fc', '#4fc3f7'], glow: '#4fc3f7', vertical: true },
  gold: { bg: '#120d02', fill: ['#fff3b0', '#d4a017', '#8a6508', '#f6d365'], stroke: '#5c4306', vertical: true },
  chrome: { bg: ['#1b1b1f', '#3a3a42'], fill: ['#ffffff', '#9aa0a6', '#ffffff', '#5f6368'], vertical: true, stroke: '#111' },
  matrix: { bg: '#000a00', fill: '#00ff41', glow: '#00ff41', mono: true },
  candy: { bg: ['#ffe0f0', '#fff0f8'], fill: ['#ff4fa3', '#ff8fd0'], stroke: '#ffffff', layers: [['#c2185b', 3, 4]] },
  rainbow: { bg: '#111111', fill: ['#ff0000', '#ff9800', '#ffeb3b', '#4caf50', '#2196f3', '#9c27b0'] },
  sunset: { bg: ['#ff7e5f', '#6a1b9a'], fill: ['#fff7e0', '#ffd27f'], layers: [['#4a148c', 3, 3]] },
  ocean: { bg: ['#003a5c', '#00b4d8'], fill: ['#ffffff', '#caf0f8'], glow: '#90e0ef' },
  retro: { bg: ['#2d1b4e', '#ff2e97'], fill: ['#ffe600', '#ff9ef5'], stroke: '#2d1b4e', layers: [['#00e5ff', 4, 4]] },
  comic: { bg: '#fff200', fill: '#ffffff', stroke: '#000000', strokeW: 8, layers: [['#000000', 6, 6]] },
  graffiti: { bg: ['#444444', '#222222'], fill: ['#39ff14', '#00e5ff'], stroke: '#000000', strokeW: 6, layers: [['#ff00aa', 5, 5]] },
};

export async function renderLogo(styleName, text) {
  const st = STYLES[styleName];
  const W = 1000, H = 420;
  const t = esc(text.slice(0, 24));
  const size = Math.max(60, Math.min(190, Math.floor(880 / Math.max(t.length, 3) * 1.55)));
  const stops = (arr) => arr.map((c, i) => `<stop offset="${Math.round(i / Math.max(arr.length - 1, 1) * 100)}%" stop-color="${c}"/>`).join('');
  const bg = Array.isArray(st.bg) ? `url(#bg)` : st.bg;
  const fill = Array.isArray(st.fill) ? `url(#fg)` : st.fill;
  const common = `x="500" y="${H / 2 + size * 0.34}" text-anchor="middle" font-family="${st.mono ? 'DejaVu Sans Mono, monospace' : FONT}" font-weight="bold" font-size="${size}" letter-spacing="${st.spacing || 2}"`;
  const stars = st.stars ? Array.from({ length: 70 }, () => `<circle cx="${Math.random() * W}" cy="${Math.random() * H}" r="${Math.random() * 2.2 + 0.4}" fill="#fff" opacity="${Math.random() * 0.8 + 0.2}"/>`).join('') : '';
  const layers = (st.layers || []).map(([c, dx, dy]) => `<text ${common} dx="${dx}" dy="${dy}" fill="${c}">${t}</text>`).join('');
  const glow = st.glow ? `<text ${common} fill="${st.glow}" filter="url(#glow)">${t}</text><text ${common} fill="${st.glow}" filter="url(#glow2)">${t}</text>` : '';
  const stroke = st.stroke ? `stroke="${st.stroke}" stroke-width="${st.strokeW || 3}" paint-order="stroke"` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
${Array.isArray(st.bg) ? `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">${stops(st.bg)}</linearGradient>` : ''}
${Array.isArray(st.fill) ? `<linearGradient id="fg" x1="0" y1="0" x2="${st.vertical || st.hstripes ? 0 : 1}" y2="${st.vertical || st.hstripes ? 1 : 0}">${stops(st.fill)}</linearGradient>` : ''}
<filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="glow2" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
<rect width="${W}" height="${H}" rx="28" fill="${bg}"/>${stars}
${glow}${layers}
<text ${common} fill="${fill}" ${stroke}>${t}</text>
<text x="500" y="${H - 22}" text-anchor="middle" font-family="${FONT}" font-size="20" fill="#ffffff" opacity="0.55">NECTA MD • nullforge</text>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export const bannerSvg = async (text, sub = '') => {
  const t = esc(text.slice(0, 40)), s = esc(sub.slice(0, 60));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0F6E56"/><stop offset="1" stop-color="#1D9E75"/></linearGradient></defs><rect width="1200" height="400" fill="url(#g)"/><text x="600" y="200" text-anchor="middle" font-family="${FONT}" font-weight="bold" font-size="${Math.min(110, 1000 / Math.max(t.length, 4) * 1.7)}" fill="#fff">${t}</text><text x="600" y="280" text-anchor="middle" font-family="${FONT}" font-size="36" fill="#FAC775">${s || 'Power beyond limits'}</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
};

export const fakeChatImage = async (name, lines) => {
  const rows = lines.slice(0, 6).map(esc);
  const h = 140 + rows.length * 78;
  const bubbles = rows.map((l, i) => {
    const mine = i % 2 === 1, w = Math.min(640, 40 + l.length * 17);
    const x = mine ? 760 - w : 40;
    return `<rect x="${x}" y="${110 + i * 78}" width="${w}" height="58" rx="16" fill="${mine ? '#d9fdd3' : '#ffffff'}"/><text x="${x + 18}" y="${147 + i * 78}" font-family="${FONT}" font-size="24" fill="#111">${l.slice(0, 36)}</text>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${h}"><rect width="800" height="${h}" fill="#efeae2"/><rect width="800" height="80" fill="#075e54"/><circle cx="50" cy="40" r="24" fill="#cfd8dc"/><text x="90" y="48" font-family="${FONT}" font-size="26" font-weight="bold" fill="#fff">${esc(name)}</text>${bubbles}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
};
