// Builds the certified Skill Check bank (migration 0093): multiple-choice questions per topic at three difficulties,
// generated ONCE with Groq and then independently re-answered by the model; only questions whose verified answer matches
// the key are kept. Output: one JSON file per topic in the given folder (resumable: finished topics are skipped).
// Groq's free tier allows ~100 requests/day per model, shared with members' practice tests. So: questions are written
// with gpt-oss-120b in 2 calls per topic and verified with gpt-oss-20b (an independent model) in 2 calls, and the run
// stops while RESERVE requests per model are still left for members. Re-run daily until every topic is done.
// Usage: node scripts/gen-skill-bank.mjs <outDir> [topicId ...]
// Then:  node scripts/import-skill-bank.mjs <outDir>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const KEY = process.env.GROQ_API_KEY;
if (!KEY) throw new Error('GROQ_API_KEY missing');
const OUT = process.argv[2];
if (!OUT) throw new Error('Usage: node scripts/gen-skill-bank.mjs <outDir> [topic ...]');
fs.mkdirSync(OUT, { recursive: true });

// New role topics (also inserted by migration 0093).
export const ROLE_TOPICS = [
  ['customer_eng', 'Customer-facing engineering (forward deployed and solutions engineering: debugging customer integrations, scoping requirements, explaining trade-offs)'],
  ['product_sense', 'Product sense and metrics'],
  ['statistics', 'Statistics and A/B testing'],
  ['data_analytics', 'Data analysis (spreadsheets, SQL analytics, BI dashboards)'],
  ['sre', 'Reliability, monitoring and incident response'],
  ['mlops', 'MLOps and deploying ML models'],
];

const LEVELS = {
  easy: 'fundamentals a junior developer should know cold, still testing understanding (not definitions)',
  medium: 'typical technical interview level: reasoning about code, choosing the right approach, common pitfalls',
  hard: 'senior level: subtle edge cases, performance, concurrency, security and production trade-offs',
};
// Two generation calls per topic: 12 easy + 8 medium, then 8 medium + 12 hard (a few extra for verification losses).
const BATCHES = [
  { easy: 12, medium: 8 },
  { medium: 8, hard: 12 },
];
const TARGET = { easy: 11, medium: 14, hard: 10 };
const RESERVE = 40;
const remaining = {};
// Most-used topics first, so the bank covers popular Skill Checks and role trees early.
const PRIORITY = ['dsa_arrays', 'dsa_algo', 'js_basics', 'python', 'java', 'sql', 'react_hooks', 'oop', 'dsa_graphs', 'html', 'css',
  'node_api', 'api_design', 'git', 'os', 'networking', 'system_design', 'cpp', 'c_lang', 'typescript', 'customer_eng', 'statistics',
  'data_analytics', 'ml_basics', 'linux', 'docker', 'cloud', 'auth', 'testing', 'security'];

const SYSTEM = `You write certified multiple-choice questions for Shipyard's Skill Check, which decides who becomes a mentor.
Every question must be unambiguous with exactly ONE correct option that an expert would agree on.
Rules:
- Test reasoning, not trivia: predict output, find the bug, pick the best fix, complexity, edge cases, trade-offs,
  real production scenarios. No "what does X stand for", no definitions, no version-specific trivia.
- Exactly 4 options, one correct, distractors plausible. Options must not overlap or be "all/none of the above".
- Put code in "code" (plain text, no markdown fences), not in the prompt.
- Each question covers a different sub-area of the topic.
- Work out the answer step by step before writing the JSON; double-check code output by tracing it.
- Return only JSON: {"questions":[{"subtopic":"","prompt":"","code":"","options":["","","",""],"answer":0,"explanation":""}]}`;

const VERIFY = `You are an expert reviewer checking multiple-choice questions. For each question, solve it yourself carefully
(trace any code step by step) and pick the single correct option index (0-3). If the question is ambiguous, has no correct
option or more than one correct option, set "ok": false.
Return only JSON: {"answers":[{"i":0,"answer":0,"ok":true}]}`;

const budgetLeft = () => Object.values(remaining).every((n) => n > RESERVE);

async function groq(system, user, temperature, model = 'openai/gpt-oss-120b') {
  for (let attempt = 0; attempt < 8; attempt++) {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: 8000,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: String(e) }), headers: new Map() }));
    const rem = Number(r.headers?.get?.('x-ratelimit-remaining-requests'));
    if (!Number.isNaN(rem)) remaining[model] = rem;
    const body = await r.json().catch(() => ({}));
    if (r.status === 429 && /requests per day|RPD/i.test(JSON.stringify(body))) throw new Error('daily limit');
    if (r.status === 429 || r.status === 503 || r.status === 0 || r.status >= 500) {
      const ra = Number(r.headers?.get?.('retry-after')) || 0;
      const m = JSON.stringify(body).match(/try again in ([\d.]+)(ms|s)/);
      const wait = ra ? ra * 1000 : m ? Number(m[1]) * (m[2] === 'ms' ? 1 : 1000) : 15000;
      await new Promise((res) => setTimeout(res, Math.min(wait + 1000, 90_000)));
      continue;
    }
    if (!r.ok) {
      if (attempt < 2) continue;
      throw new Error(`${r.status} ${JSON.stringify(body).slice(0, 200)}`);
    }
    const text = body?.choices?.[0]?.message?.content ?? '';
    try {
      return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    } catch {
      if (attempt < 3) continue;
      throw new Error('bad JSON');
    }
  }
  throw new Error('Groq kept failing');
}

const clean = (q) => {
  const options = Array.isArray(q?.options) ? q.options.map((o) => String(o ?? '').trim().slice(0, 400)) : [];
  const answer = Number(q?.answer);
  const prompt = String(q?.prompt ?? '').trim().slice(0, 1500);
  if (!prompt || options.length !== 4 || new Set(options.map((o) => o.toLowerCase())).size !== 4 || options.some((o) => !o)) return null;
  if (!Number.isInteger(answer) || answer < 0 || answer > 3) return null;
  if (options.some((o) => /^(all|none) of the above/i.test(o))) return null;
  return { subtopic: String(q.subtopic ?? '').slice(0, 80), prompt, code: String(q.code ?? '').replace(/^```\w*\n?|```$/g, '').slice(0, 3000), options, answer, explanation: String(q.explanation ?? '').slice(0, 1200) };
};

async function topicBank(id, name) {
  const file = path.join(OUT, `${id}.json`);
  if (fs.existsSync(file)) return console.log(`skip ${id} (done)`);
  if (!budgetLeft()) return console.log(`stop ${id}: keeping ${RESERVE} requests for members today`);
  const kept = [];
  const seen = new Set();
  for (const batch of BATCHES) {
    const ask = Object.entries(batch).map(([d, n]) => `${n} "${d}" (${LEVELS[d]})`).join('; ');
    const raw = await groq(SYSTEM, `Topic: ${name}\nWrite: ${ask}.\nSet "difficulty" on every question to easy, medium or hard.`, 0.8);
    const qs = (raw?.questions ?? [])
      .map((q) => ({ ...clean(q), difficulty: ['easy', 'medium', 'hard'].includes(q?.difficulty) ? q.difficulty : null }))
      .filter((q) => q.prompt && q.difficulty)
      .filter((q) => {
        const k = q.prompt.toLowerCase().slice(0, 120);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    if (!qs.length) continue;
    // Independent check with a different model.
    const check = await groq(VERIFY, JSON.stringify(qs.map((q, i) => ({ i, prompt: q.prompt, code: q.code, options: q.options }))), 0.1, 'openai/gpt-oss-20b');
    const verdict = new Map((check?.answers ?? []).map((a) => [Number(a.i), a]));
    for (const [i, q] of qs.entries()) {
      const v = verdict.get(i);
      if (v && v.ok !== false && Number(v.answer) === q.answer) kept.push(q);
    }
  }
  const out = [];
  for (const d of ['easy', 'medium', 'hard']) out.push(...kept.filter((q) => q.difficulty === d).slice(0, TARGET[d]));
  const n = (d) => out.filter((q) => q.difficulty === d).length;
  console.log(`${id}: ${out.length} kept (easy ${n('easy')}, medium ${n('medium')}, hard ${n('hard')})`);
  if (out.length >= 15) fs.writeFileSync(file, JSON.stringify({ topic: id, name, questions: out }, null, 1));
}

const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const dbTopics = (await c.query('select id, name from skill_topics order by sort')).rows.map((r) => [r.id, r.name]);
await c.end();
let topics = [...dbTopics, ...ROLE_TOPICS.filter(([id]) => !dbTopics.some(([d]) => d === id))];
const rank = (id) => (PRIORITY.includes(id) ? PRIORITY.indexOf(id) : 100);
topics.sort((a, b) => rank(a[0]) - rank(b[0]));
if (process.argv.length > 3) topics = topics.filter(([id]) => process.argv.slice(3).includes(id));

// One topic at a time: the per-minute token limit (8,000) is the bottleneck.
const queue = [...topics];
await Promise.all(
  [0].map(async () => {
    while (queue.length) {
      const [id, name] = queue.shift();
      try {
        await topicBank(id, name);
      } catch (e) {
        console.log(`FAIL ${id}: ${e.message}`);
        if (e.message === 'daily limit') break;
      }
    }
  }),
);
console.log('done');
