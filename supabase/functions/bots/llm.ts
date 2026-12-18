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
  { name: 'nvidia', url: NV, key: KN, model: 'qwen/qwen4-35b-a3b' },
  { name: 'nvidia-glm', url: NV, key: KN, model: 'z-ai/glm-5.3-flash' },
].filter((p) => !!p.key);
const dead = new Set<string>();
export const used: string[] = [];
/** Warm instances are reused: forget dead providers and usage at the start of each request. */
export function resetLlm() {
  dead.clear();
  used.length = 0;
  errs.length = 0;
}

export const errs: string[] = [];
export type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

export async function llm(messages: Msg[], opts: { max?: number; temp?: number; prefer?: string } = {}): Promise<string> {
  let lastErr = 'no provider';
  const chain = opts.prefer ? [...CHAIN.filter((p) => p.model.includes(opts.prefer!)), ...CHAIN.filter((p) => !p.model.includes(opts.prefer!))] : CHAIN;
  for (const p of chain) {
    if (dead.has(p.name)) continue;
    try {
      const r = await fetch(p.url + '/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + p.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: p.model, messages, max_tokens: p.url === NV ? Math.max(opts.max ?? 700, 3500) : (opts.max ?? 700), // NVIDIA models think first: room for reasoning + answer
 temperature: opts.temp ?? 0.95, ...(p.extra ?? {}) }),
        signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) {
        lastErr = `${p.name} ${r.status} ${(await r.text().catch(() => '')).slice(0, 160)}`;
        errs.push(lastErr);
        dead.add(p.name);
        continue;
      }
      const d = await r.json();
      let out: string = d.choices?.[0]?.message?.content ?? '';
      out = out.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^<think>[\s\S]*$/, '').trim();
      if (!out) {
        lastErr = `${p.name} empty`;
        continue;
      }
      used.push(p.name);
      return out;
    } catch (e) {
      lastErr = `${p.name} ${(e as Error).message}`;
      dead.add(p.name);
    }
  }
  throw new Error('LLM unavailable: ' + lastErr);
}

/** Pull the first JSON array/object out of a model reply. */
export function parseJson<T>(s: string): T | null {
  const m = s.match(/[[{][\s\S]*[\]}]/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as T;
  } catch {
    return null;
  }
}
