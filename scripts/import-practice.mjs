// Imports the Practice question bank (idempotent upsert into practice_questions, keyed by stable ids).
//  - lydiahallie/javascript-questions (MIT): fetched from GitHub, parsed from its README.
//  - Open Trivia DB, Computers category (CC BY-SA 4.0): fetched through the public API.
//  - Questions written for Shipyard (scripts/practice-bank.mjs): source 'Shipyard'.
// Every row stores source, source_url and license. Existing rows keep their status (an admin may have retired them).
// Usage: node scripts/import-practice.mjs [--dry]
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { SHIPYARD } from './practice-bank.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const dry = process.argv.includes('--dry');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
/** Deterministic shuffle so re-imports give the same option order. */
function shuffle(arr, seed) {
  const out = [...arr];
  let h = parseInt(hash(seed), 16);
  for (let i = out.length - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) % 2147483648;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const rows = [];

// ---------------------------------------------------------------- JavaScript (MIT)
const JS_URL = 'https://github.com/lydiahallie/javascript-questions';
const readme = await (await fetch('https://raw.githubusercontent.com/lydiahallie/javascript-questions/master/README.md')).text();
const clean = (s) =>
  s
    .replace(/<\/?(details|summary|p|b|i|strong|em|br|code|pre)[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/```\w*\n([\s\S]*?)```/g, (_, code) => code.trimEnd().split('\n').map((l) => '    ' + l).join('\n'))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
const jsParsed = [];
for (const block of readme.split(/^###### \d+\.\s*/m).slice(1)) {
  const body = block.split(/^---\s*$/m)[0];
  if (/<img|!\[/.test(body)) continue;
  const [qPart, aPart = ''] = body.split(/<details><summary><b>Answer<\/b><\/summary>/);
  const opts = [...qPart.matchAll(/^- ([A-D]): (.*)$/gm)];
  const ans = aPart.match(/#### Answer: ([A-D])/);
  if (opts.length < 2 || !ans) continue;
  const fences = [...qPart.matchAll(/```\w*\n([\s\S]*?)```/g)].map((m) => m[1].replace(/\s+$/, ''));
  const prompt = clean(qPart.slice(0, qPart.indexOf(opts[0][0])).replace(/```[\s\S]*?```/g, '')).replace(/\s+/g, ' ');
  const answer = 'ABCD'.indexOf(ans[1]);
  if (answer >= opts.length) continue;
  const explanation = clean(aPart.replace(/#### Answer: [A-D]/, '').replace(/<\/?details>|<\/?p>/g, '')).replace(/\n+---\s*$/, '');
  jsParsed.push({ prompt: prompt || "What's the output?", code: fences.join('\n\n'), options: opts.map((o) => clean(o[2])), answer, explanation });
}
// The source has no difficulty. Heuristic: a harder question has more code and a longer explanation. Tertiles of that score.
const score = (q) => q.code.split('\n').length + q.explanation.length / 120;
const sorted = [...jsParsed].sort((a, b) => score(a) - score(b));
jsParsed.forEach((q) => {
  const r = sorted.indexOf(q) / sorted.length;
  rows.push({
    id: 'js-' + hash(q.prompt + q.code), topic: 'javascript', difficulty: r < 0.34 ? 'easy' : r < 0.7 ? 'medium' : 'hard',
    ...q, source: 'lydiahallie/javascript-questions', source_url: JS_URL, license: 'MIT',
  });
});

// ---------------------------------------------------------------- Open Trivia DB (CC BY-SA 4.0), computers category
const OT = 'https://opentdb.com';
const tok = (await (await fetch(`${OT}/api_token.php?command=request`)).json()).token;
const seen = new Set();
for (let i = 0; i < 8; i++) {
  await sleep(5500); // the API allows one request per 5 seconds per IP
  const r = await (await fetch(`${OT}/api.php?amount=50&category=18&type=multiple&encode=url3986&token=${tok}`)).json();
  if (r.response_code !== 0) break;
  for (const x of r.results) {
    const d = (s) => decodeURIComponent(s);
    const prompt = d(x.question), right = d(x.correct_answer);
    const id = 'otdb-' + hash(prompt);
    if (seen.has(id)) continue;
    seen.add(id);
    const options = shuffle([right, ...x.incorrect_answers.map(d)], id);
    rows.push({
      id, topic: 'computer-science', difficulty: x.difficulty, prompt, code: '', options, answer: options.indexOf(right),
      explanation: `The correct answer is "${right}".`, source: 'Open Trivia DB', source_url: 'https://opentdb.com', license: 'CC BY-SA 4.0',
    });
  }
}

// ---------------------------------------------------------------- written for Shipyard
for (const [topic, list] of Object.entries(SHIPYARD)) {
  list.forEach(([difficulty, prompt, code, options, answer, explanation], k) => {
    rows.push({ id: `sy-${topic}-${String(k + 1).padStart(2, '0')}`, topic, difficulty, prompt, code, options, answer, explanation, source: 'Shipyard', source_url: null, license: null });
  });
}

// ---------------------------------------------------------------- sanity + upsert
for (const r of rows) {
  if (!r.options.length || r.answer < 0 || r.answer >= r.options.length) throw new Error('Bad answer index: ' + r.id);
  if (new Set(r.options).size !== r.options.length) throw new Error('Duplicate options: ' + r.id);
}
const tally = {};
for (const r of rows) tally[`${r.topic} | ${r.source} | ${r.license ?? '-'}`] = (tally[`${r.topic} | ${r.source} | ${r.license ?? '-'}`] ?? 0) + 1;
console.log(tally, 'total', rows.length);
if (process.argv.includes('--sample')) console.dir([rows[0], rows[40], rows[150]], { depth: 4 });
if (dry) process.exit(0);

const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
try {
  await c.query('begin');
  for (const r of rows) {
    await c.query(
      `insert into practice_questions (id, topic, difficulty, prompt, code, options, answer, explanation, source, source_url, license, status)
       values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11,'live')
       on conflict (id) do update set topic = excluded.topic, difficulty = excluded.difficulty, prompt = excluded.prompt, code = excluded.code,
         options = excluded.options, answer = excluded.answer, explanation = excluded.explanation, source = excluded.source,
         source_url = excluded.source_url, license = excluded.license`,
      [r.id, r.topic, r.difficulty, r.prompt, r.code, JSON.stringify(r.options), r.answer, r.explanation, r.source, r.source_url, r.license],
    );
  }
  await c.query('commit');
  console.log('Imported', rows.length, 'questions.');
} catch (e) {
  await c.query('rollback').catch(() => {});
  throw e;
} finally {
  await c.end();
}
