import { http } from '../../lib/helpers.js';

const OAI = {
  openai: { url: 'https://api.openai.com/v1/chat/completions', key: 'OPENAI_KEY', model: 'gpt-4o-mini' },
  deepseek: { url: 'https://api.deepseek.com/chat/completions', key: 'DEEPSEEK_KEY', model: 'deepseek-chat' },
  xai: { url: 'https://api.x.ai/v1/chat/completions', key: 'XAI_KEY', model: 'grok-3-mini' },
  groq: { url: 'https://api.groq.com/openai/v1/chat/completions', key: 'GROQ_KEY', model: 'llama-3.3-70b-versatile' },
  mistral: { url: 'https://api.mistral.ai/v1/chat/completions', key: 'MISTRAL_KEY', model: 'mistral-small-latest' },
  perplexity: { url: 'https://api.perplexity.ai/chat/completions', key: 'PERPLEXITY_KEY', model: 'sonar' },
};
const KEYS = { ...Object.fromEntries(Object.entries(OAI).map(([k, v]) => [k, v.key])), anthropic: 'ANTHROPIC_KEY', google: 'GOOGLE_KEY' };

export class AiError extends Error {
  constructor(m) { super(m); this.userMessage = m; }
}
export const hasKey = (p) => !!process.env[KEYS[p]];
export const firstProvider = () => Object.keys(KEYS).find(hasKey);

export async function ask(provider, prompt, { system = 'You are a helpful WhatsApp assistant. Keep answers concise.', model } = {}) {
  if (!KEYS[provider]) throw new AiError(`Unknown AI provider: ${provider}`);
  const key = process.env[KEYS[provider]];
  if (!key) throw new AiError(`${provider} is not configured yet. The owner needs to set ${KEYS[provider]}.`);
  const m = model || process.env[`${provider.toUpperCase()}_MODEL`];
  try {
    if (OAI[provider]) {
      const p = OAI[provider];
      const { data } = await http.post(p.url, { model: m || p.model, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }, { headers: { Authorization: `Bearer ${key}` }, timeout: 60000 });
      return data.choices[0].message.content.trim();
    }
    if (provider === 'anthropic') {
      const { data } = await http.post('https://api.anthropic.com/v1/messages', { model: m || 'claude-sonnet-5-5', max_tokens: 1000, system, messages: [{ role: 'user', content: prompt }] }, { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, timeout: 60000 });
      return data.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    }
    const model2 = m || 'gemini-2.5-flash';
    const { data } = await http.post(`https://generativelanguage.googleapis.com/v1beta/models/${model2}:generateContent?key=${key}`, { systemInstruction: { parts: [{ text: system }] }, contents: [{ parts: [{ text: prompt }] }] }, { timeout: 60000 });
    return data.candidates[0].content.parts.map((x) => x.text).join('').trim();
  } catch (e) {
    if (e instanceof AiError) throw e;
    const st = e.response?.status;
    throw new AiError(st === 401 || st === 403 ? `${provider} rejected the API key.` : st === 429 ? `${provider} is rate limited, try again shortly.` : `${provider} request failed (${st || e.code || 'network'}).`);
  }
}

export async function image(prompt) {
  const key = process.env.OPENAI_KEY;
  if (!key) throw new AiError('Image generation needs OPENAI_KEY.');
  const { data } = await http.post('https://api.openai.com/v1/images/generations', { model: process.env.IMAGE_MODEL || 'gpt-image-1', prompt, size: '1024x1024' }, { headers: { Authorization: `Bearer ${key}` }, timeout: 120000 }).catch((e) => { throw new AiError(`Image request failed (${e.response?.status || 'network'}).`); });
  const d = data.data[0];
  return d.b64_json ? Buffer.from(d.b64_json, 'base64') : d.url;
}
