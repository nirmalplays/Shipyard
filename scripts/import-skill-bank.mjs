// Loads the verified Skill Check bank produced by gen-skill-bank.mjs into public.skill_bank (migration 0093).
// Idempotent: questions are keyed by md5(prompt + code); existing rows keep their stats and status.
// Usage: node scripts/import-skill-bank.mjs <dir>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const dir = process.argv[2];
if (!dir) throw new Error('Usage: node scripts/import-skill-bank.mjs <dir>');
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const topics = new Set((await c.query('select id from skill_topics')).rows.map((r) => r.id));
let added = 0;
const per = {};
try {
  await c.query('begin');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const { topic, questions } = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!topics.has(topic)) {
      console.log(`skip ${topic}: not a topic`);
      continue;
    }
    for (const q of questions) {
      const id = crypto.createHash('md5').update(`${q.prompt.toLowerCase()}${q.code ?? ''}`).digest('hex');
      const r = await c.query(
        `insert into skill_bank (id, topic, difficulty, subtopic, prompt, code, options, answer, explanation)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9) on conflict (id) do nothing`,
        [id, topic, q.difficulty, q.subtopic ?? '', q.prompt, q.code ?? '', JSON.stringify(q.options), q.answer, q.explanation ?? ''],
      );
      added += r.rowCount;
      per[topic] = (per[topic] ?? 0) + 1;
    }
  }
  await c.query('commit');
} catch (e) {
  await c.query('rollback');
  throw e;
}
const sizes = (await c.query(`select topic, count(*)::int n from skill_bank where status = 'active' group by topic order by n`)).rows;
console.log(`added ${added}; topics with a bank: ${sizes.length}; smallest: ${sizes.slice(0, 5).map((s) => `${s.topic}=${s.n}`).join(', ')}`);
await c.end();
