import fs from 'node:fs';

const injection = /ignore\s+(?:all\s+)?(?:previous|prior|system)\s+instructions|system\s*prompt|developer\s*message|jailbreak|exfiltrat|process\s*\.|child_process|require\s*\(|import\s*\(|eval\s*\(|\.env\b|BEGIN\s+(?:RSA\s+)?PRIVATE\s+KEY/i;
export function checkSafe(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (text.length > 48000) throw new Error('Input exceeds synthetic data size cap');
  if (injection.test(text) || /\bsk-[A-Za-z0-9_-]{8,}|\bBearer\s+\S+|\bAKIA[A-Z0-9]{16}|\b(?:api[_ -]?key|access[_ -]?token|secret|authorization)\s*[:=]|\bpassword\s+(?:is|=|:)\s+(?!DemoOnly!123\b|InvalidSynthetic!)/i.test(text)) throw new Error('Unsafe instructions or secret-like content rejected');
  if (/\b(?:file|data|javascript|vbscript):|\b(?!https?:)[a-z][a-z0-9+.-]*:\/\//i.test(text)) throw new Error('Unsupported URL scheme rejected');
  for (const email of text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || []) if (email !== 'demo@example.test') throw new Error('Only the public synthetic account is permitted');
  for (const raw of text.match(/https?:\/\/[^\s"'<>]+/gi) || []) {
    let url; try { url = new URL(raw); } catch { throw new Error('Invalid URL'); }
    if (url.protocol !== 'http:' || url.hostname !== 'localhost' || !['4190', '4191'].includes(url.port) || url.username || url.password) throw new Error('Only the synthetic localhost app is permitted');
  }
  return value;
}

// Only these fixed intent labels, never arbitrary user prose, are sent to the model.
export function syntheticIntent(story) {
  if (typeof story !== 'string' || story.trim().length < 10 || story.length > 2000) throw new Error('Provide a synthetic shop story of 10-2000 characters');
  checkSafe(story);
  const labels = [];
  for (const [regex, label] of [
    [/login|log in|sign in|credential/i, 'login'], [/invalid|negative|wrong password/i, 'invalid synthetic credentials'],
    [/search|find|filter/i, 'product search'], [/cart|basket/i, 'cart'], [/add|buy|purchase/i, 'add product'],
    [/quantity|quantities|update/i, 'change quantity'], [/remove|delete/i, 'remove product'], [/logout|log out/i, 'logout'],
    [/total|price/i, 'cart arithmetic'], [/empty|zero|edge/i, 'empty state'],
    [/backpack/i, 'Aurora Backpack'], [/mug/i, 'Orbit Mug'], [/notebook/i, 'Comet Notebook'],
  ]) if (regex.test(story)) labels.push(label);
  if (!labels.length) throw new Error('Story must describe the synthetic shop login, search, products, or cart');
  return { application: 'fixed synthetic localhost shop', intents: labels, account: 'demo@example.test / DemoOnly!123', products: ['Aurora Backpack 39.99', 'Orbit Mug 12.50', 'Comet Notebook 7.25'] };
}

export function loadModelConfig(env = process.env) {
  const values = {};
  if (env.QE_ENV_FILE) {
    const stat = fs.statSync(env.QE_ENV_FILE);
    if (stat.size > 65536) throw new Error('Credential file exceeds limit');
    for (const line of fs.readFileSync(env.QE_ENV_FILE, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?(OPENAI_API_KEY|OPENAI_BASE_URL|OPENAI_MODEL)\s*=\s*(.*?)\s*$/);
      if (!match) continue;
      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
      else value = value.replace(/\s+#.*$/, '');
      values[match[1]] = value;
    }
  }
  for (const key of ['OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL']) if (env[key]) values[key] = env[key];
  const base = new URL(values.OPENAI_BASE_URL || 'https://api.openai.com/v1');
  if (base.protocol !== 'https:' || base.hostname !== 'api.openai.com' || base.port || base.username || base.password || base.search || base.hash || !['/v1', '/v1/'].includes(base.pathname)) throw new Error('Model endpoint must be https://api.openai.com/v1 without credentials or overrides');
  const model = values.OPENAI_MODEL || 'gpt-4o-mini';
  if (!/^[a-zA-Z0-9._:-]{1,100}$/.test(model)) throw new Error('Invalid model identifier');
  const rate = key => {
    if (!env[key]) return null;
    const value = Number(env[key]);
    if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid configured pricing: ${key}`);
    return value;
  };
  return { apiKey: values.OPENAI_API_KEY, baseUrl: base.href.replace(/\/$/, ''), model, rates: { input: rate('QE_INPUT_USD_PER_MILLION'), cached: rate('QE_CACHED_INPUT_USD_PER_MILLION'), output: rate('QE_OUTPUT_USD_PER_MILLION') } };
}

export function safeError(error) {
  const message = error?.name === 'AbortError' || error?.name === 'TimeoutError' ? 'Model request timeout; no live result available' : error?.message || 'Operation failed';
  return message.replace(/\bsk-[\w-]+|Bearer\s+\S+/gi, '[REDACTED]').replace(/[A-Z]:\\[^\s"']+/gi, '[LOCAL_PATH]').slice(0, 400);
}
