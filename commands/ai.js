import { C } from '../lib/define.js';
import { usage, quotedText } from '../lib/helpers.js';
import { ask, image, firstProvider, AiError } from '../services/ai/index.js';

const c = C('AI');
const prov = (name, provider, desc, model, system) =>
  c(name, desc, async (x) => {
    const q = x.text || quotedText(x.msg);
    if (!q) return usage(x, '<question>');
    await x.react('🤖');
    await x.reply(await ask(provider, q, { model, system }));
  });
const any = (name, desc, wrap) =>
  c(name, desc, async (x) => {
    const q = x.text || quotedText(x.msg);
    if (!q) return usage(x, '<text>');
    const p = firstProvider();
    if (!p) throw new AiError('No AI key is configured yet. The owner needs to add one (OPENAI_KEY, ANTHROPIC_KEY, GOOGLE_KEY, ...).');
    await x.reply(await ask(p, wrap(q)));
  });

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
  c('ai', 'Ask whichever AI is configured', async (x) => {
    const q = x.text || quotedText(x.msg);
    if (!q) return usage(x, '<question>');
    const p = firstProvider();
    if (!p) throw new AiError('No AI key is configured yet. The owner needs to add one.');
    await x.reply(await ask(p, q));
  }),
  any('code', 'Write code for a task', (q) => `Write clean, commented code for this task and a one-line explanation:\n${q}`),
  any('explain', 'Explain something simply', (q) => `Explain this simply, like I am new to it:\n${q}`),
  any('summarize', 'Summarize text or a replied message', (q) => `Summarize in a few bullet points:\n${q}`),
  any('translateai', 'Translate with AI: <lang> | <text>', (q) => `Translate to the language named before the "|" (or English if none). Reply with only the translation:\n${q}`),
  c('imagine', 'Generate an image from a prompt', async (x) => {
    if (!x.text) return usage(x, '<prompt>');
    await x.react('🎨');
    const img = await image(x.text);
    await x.send({ image: Buffer.isBuffer(img) ? img : { url: img }, caption: `🎨 ${x.text}` });
  }, { cooldown: 15000 }),
];
