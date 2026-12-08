import sharp from 'sharp';
import * as wsf from 'wa-sticker-formatter';
const Sticker = wsf.Sticker ?? wsf.default?.Sticker;
import config from '../config.js';

export const makeSticker = async (buf, { pack, author, crop = false, type } = {}) =>
  new Sticker(buf, { pack: pack || config.name, author: author || config.developer, type: type || (crop ? 'crop' : 'full'), quality: 60 }).toBuffer();

export const webpToPng = (buf) => sharp(buf).png().toBuffer();

export const circle = async (buf) => {
  const s = sharp(buf).resize(512, 512, { fit: 'cover' });
  const mask = Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="256"/></svg>');
  return s.composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
};

export const textSticker = async (text) => {
  const t = text.replace(/[<>&]/g, '').slice(0, 60);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="none"/><text x="256" y="270" text-anchor="middle" font-family="DejaVu Sans, Arial" font-weight="bold" font-size="${Math.max(36, Math.min(110, 480 / Math.max(t.length, 3) * 1.8))}" fill="#fff" stroke="#000" stroke-width="6" paint-order="stroke">${t}</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
};

export { sharp };
