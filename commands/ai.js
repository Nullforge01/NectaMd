import { C } from '../lib/define.js';
import { usage, quotedText } from '../lib/helpers.js';
import { ask, image, firstProvider, hasKey } from '../services/ai.js';

const c = C('AI');
const MEM = new Map(); // `${person}:${provider}` -> { turns, at }  (short memory so follow-up questions work)
const KEEP = 6, FORGET_MS = 20 * 60 * 1000;
const SYSTEM = (x) => `You are ${x.settings.botname}, a helpful WhatsApp assistant made by ${x.settings.ownername || 'nullforge'}. Keep answers concise and easy to read on a phone.${x.settings.language && x.settings.language !== 'en' ? ` Reply in this language: ${x.settings.language}.` : ''}`;

// Send long answers in several messages so WhatsApp never cuts them off.
async function sendLong(x, text) {
  const parts = [];
  for (let rest = text; rest.length;) {
    if (rest.length <= 3500) { parts.push(rest); break; }
    let cut = rest.lastIndexOf('\n\n', 3500);
    if (cut < 1500) cut = rest.lastIndexOf(' ', 3500);
    if (cut < 1500) cut = 3500;
    parts.push(rest.slice(0, cut)); rest = rest.slice(cut).trimStart();
  }
  for (const p of parts) await x.reply(p);
}

async function chat(x, provider, q, { model, wrap } = {}) {
  const real = provider !== 'free' && hasKey(provider);
  const use = real ? provider : 'free';
  const k = `${x.num}:${use}`;
  let m = MEM.get(k);
  if (!m || Date.now() - m.at > FORGET_MS) m = { turns: [], at: Date.now() };
  await x.react('🤖');
  const reply = await ask(use, wrap ? wrap(q) : q, { model: real ? model : undefined, system: SYSTEM(x), history: m.turns });
  m.turns.push({ role: 'user', content: q }, { role: 'assistant', content: reply });
  m.turns = m.turns.slice(-KEEP * 2); m.at = Date.now(); MEM.set(k, m);
  const note = !real && provider !== 'free' ? `ℹ️ ${provider} isn't set up here, so the free assistant answered.\n\n` : '';
  await sendLong(x, note + reply);
}

const input = (x) => x.text || quotedText(x.msg);
const prov = (name, provider, desc, model) =>
  c(name, `${desc} (remembers your last few messages; "${name} reset" clears)`, async (x) => {
    const q = input(x);
    if (!q) return usage(x, '<question>');
    if (/^(reset|clear|new)$/i.test(q.trim())) { for (const k of [...MEM.keys()]) if (k.startsWith(`${x.num}:`)) MEM.delete(k); return x.reply('🧹 Conversation cleared.'); }
    return chat(x, provider, q, { model });
  }, { cooldown: 5000 });
const any = (name, desc, wrap) =>
  c(name, desc, async (x) => {
    const q = input(x);
    if (!q) return usage(x, '<text>');
    return chat(x, firstProvider() || 'free', q, { wrap });
  }, { cooldown: 5000 });

export default [
  prov('gpt', 'openai', 'Ask OpenAI GPT'),
  prov('gpt4', 'openai', 'Ask GPT-4o', 'gpt-4o'),
  prov('claude', 'anthropic', 'Ask Claude'),
  prov('gemini', 'google', 'Ask Google Gemini'),
  prov('deepseek', 'deepseek', 'Ask DeepSeek'),
  prov('grok', 'xai', 'Ask Grok'),
  prov('llama', 'groq', 'Ask Llama (via Groq)'),
  prov('mistral', 'mistral', 'Ask Mistral'),
  prov('perplexity', 'perplexity', 'Ask Perplexity (web-aware)'),
  c('ai', 'Ask the AI (works without any key)', async (x) => {
    const q = input(x);
    if (!q) return usage(x, '<question>');
    if (/^(reset|clear|new)$/i.test(q.trim())) { for (const k of [...MEM.keys()]) if (k.startsWith(`${x.num}:`)) MEM.delete(k); return x.reply('🧹 Conversation cleared.'); }
    return chat(x, firstProvider() || 'free', q);
  }, { cooldown: 5000, aliases: ['ask', 'chatgpt'] }),
  any('code', 'Write code for a task', (q) => `Write clean, commented code for this task and a one-line explanation:\n${q}`),
  any('explain', 'Explain something simply', (q) => `Explain this simply, like I am new to it:\n${q}`),
  any('summarize', 'Summarize text or a replied message', (q) => `Summarize in a few bullet points:\n${q}`),
  any('translateai', 'Translate with AI: <lang> | <text>', (q) => `Translate to the language named before the "|" (or English if none). Reply with only the translation:\n${q}`),
  c('imagine', 'Generate an image from a prompt (free, no key needed)', async (x) => {
    if (!x.text) return usage(x, '<prompt>');
    await x.react('🎨');
    const img = await image(x.text);
    await x.send({ image: Buffer.isBuffer(img) ? img : { url: img }, caption: `🎨 ${x.text}` });
  }, { cooldown: 15000, aliases: ['img', 'draw'] }),
];
