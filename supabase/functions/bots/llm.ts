// LLM chain for the persona accounts: Groq (main key, then backup key) with NVIDIA as the last fallback.
// A provider that rate-limits or errors is skipped for the rest of this invocation.
const GROQ = 'https://api.groq.com/openai/v1';
const NV = 'https://integrate.api.nvidia.com/v1';
type P = { name: string; url: string; key?: string; model: string; extra?: Record<string, unknown> };
const K1 = Deno.env.get('GROQ_API_KEY'), K2 = Deno.env.get('GROQ_API_KEY_2'), KN = Deno.env.get('NVIDIA_API_KEY');
const CHAIN: P[] = [
  { name: 'groq1', url: GROQ, key: K1, model: 'qwen/qwen3.8-27b' },
  { name: 'groq2', url: GROQ, key: K2, model: 'qwen/qwen3.8-27b' },
  { name: 'groq1-oss', url: GROQ, key: K1, model: 'openai/gpt-oss-120b', extra: { reasoning_effort: 'low' } },
  { name: 'groq2-oss', url: GROQ, key: K2, model: 'openai/gpt-oss-120b', extra: { reasoning_effort: 'low' } },
  { name: 'groq1-20b', url: GROQ, key: K1, model: 'openai/gpt-oss-20b', extra: { reasoning_effort: 'low' } },
  { name: 'groq2-20b', url: GROQ, key: K2, model: 'openai/gpt-oss-20b', extra: { reasoning_effort: 'low' } },
  { name: 'nvidia-ultra', url: NV, key: KN, model: 'nvidia/nemotron-3-ultra-550b-a55b' },
  { name: 'nvidia-super', url: NV, key: KN, model: 'nvidia/nemotron-3.5-super-vl-120b-a12b' },
  { name: 'nvidia-light', url: NV, key: KN, model: 'nvidia/nemotron-3.5-lightning-30b-a3b' },
  { name: 'nvidia', url: NV, key: KN, model: 'qwen/qwen4-35b-a3b' },
  { name: 'nvidia-glm', url: NV, key: KN, model: 'z-ai/glm-5.3-flash' },
].filter((p) => !!p.key);
// Which models each job may use, best first. Anything a member reads never comes from the small models: if the good ones
// are out of quota the bot stays quiet instead (quiet for an hour is invisible, saying something stupid isn't).
// Groq's free tier is tiny (100 requests a day per model and key, checked 2026-12-20), so it's the backup and the judge.
// NVIDIA does the volume: with thinking off it answers in 1-3 s (chat), with it on 15-20 s (posts, where facts matter).
export const CHAT = ['nemotron-3.5-super', 'nemotron-3-ultra', 'gpt-oss-120b', 'qwen3.8-27b'];
export const WRITE = ['nemotron-3-ultra', 'nemotron-3.5-super', 'gpt-oss-120b'];
export const JUDGE = ['gpt-oss-120b', 'nemotron-3-ultra', 'nemotron-3.5-super'];
export const CHECK = ['nemotron-3.5-super', 'gpt-oss-20b', 'nemotron-3.5-lightning'];
export const NOTES = ['nemotron-3.5-lightning', 'gpt-oss-20b', 'qwen4-35b', 'glm'];
const dead = new Map<string, number>(); // provider -> skip until
export const used: string[] = [];
/** Warm instances are reused: forget dead providers and usage at the start of each request. */
export function resetLlm() {
  dead.clear();
  used.length = 0;
  errs.length = 0;
}

export const errs: string[] = [];
export type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

type Opts = { models: string[]; max?: number; temp?: number; json?: boolean; think?: boolean };
/** Every model busy for a few seconds (per-minute limits): wait for the first one to free up, once. */
export async function llm(messages: Msg[], opts: Opts): Promise<string> {
  try {
    return await run(messages, opts);
  } catch (e) {
    const free = Math.min(...opts.models.flatMap((m) => CHAIN.filter((c) => c.model.includes(m))).map((p) => dead.get(p.name) ?? Infinity)) - Date.now();
    if (!(free > 0 && free < 20_000)) throw e;
    await new Promise((r) => setTimeout(r, free + 300));
    return await run(messages, opts);
  }
}
async function run(messages: Msg[], opts: Opts): Promise<string> {
  let lastErr = 'no provider';
  for (const p of opts.models.flatMap((m) => CHAIN.filter((c) => c.model.includes(m)))) {
    if ((dead.get(p.name) ?? 0) > Date.now()) continue;
    const nv = p.url === NV; // NVIDIA models think first: room for reasoning + answer
    try {
      const r = await fetch(p.url + '/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + p.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: p.model, messages, max_tokens: nv ? (opts.think ? 3500 : Math.max(opts.max ?? 700, 900)) : p.model.includes('qwen') ? Math.min(opts.max ?? 700, 800) : opts.max ?? 700, temperature: opts.temp ?? 0.7, top_p: 0.9,
          ...(opts.json && !(nv && opts.think) ? { response_format: { type: 'json_object' } } : {}), ...(nv && !opts.think ? { chat_template_kwargs: { enable_thinking: false } } : {}), ...(p.extra ?? {}),
        }),
        signal: AbortSignal.timeout(nv && opts.think ? 45_000 : 20_000),
      });
      if (!r.ok) {
        const why = (await r.text().catch(() => '')).slice(0, 200);
        lastErr = `${p.name} ${r.status} ${why}`;
        errs.push(lastErr);
        // A per-minute limit clears in seconds; a daily one doesn't. A broken-JSON 400 is just a bad draw.
        if (r.status >= 500) dead.set(p.name, Date.now() + 8_000); // a passing hiccup
        else if (r.status !== 400 || /DEGRADED/.test(why)) dead.set(p.name, Date.now() + (r.status === 429 && !/per day|RPD|TPD/i.test(why) ? Math.min(30, Number(r.headers.get('retry-after')) || 15) * 1000 : 10 * 60_000));
        continue;
      }
      const d = await r.json();
      let out: string = d.choices?.[0]?.message?.content ?? '';
      out = out.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^<think>[\s\S]*$/, '').trim();
      if (!out) { lastErr = `${p.name} empty`; continue; }
      used.push(p.name);
      return out;
    } catch (e) {
      lastErr = `${p.name} ${(e as Error).message}`;
      errs.push(lastErr);
      dead.set(p.name, Date.now() + 60_000);
    }
  }
  throw new Error('LLM unavailable: ' + lastErr);
}

/** Pull the JSON out of a model reply: the whole thing if it parses, else the last complete object in it. */
export function parseJson<T>(s: string): T | null {
  const tryIt = (x: string) => { try { return JSON.parse(x) as T; } catch { return null; } };
  const m = s.match(/[[{][\s\S]*[\]}]/);
  if (!m) return null;
  const all = tryIt(m[0]) ?? tryIt(m[0].replace(/,\s*([\]}])/g, '$1'));
  if (all) return all;
  let found: T | null = null;
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '{') continue;
    let depth = 0, str = false;
    for (let k = i; k < s.length; k++) {
      const c = s[k];
      if (str) { if (c === '\\') k++; else if (c === '"') str = false; continue; }
      if (c === '"') str = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) { const t = tryIt(s.slice(i, k + 1)); if (t) { found = t; i = k; } break; }
    }
  }
  return found;
}
