// Applies supabase/migrations/*.sql and the structural content (groups, threads, prompts, games, Skill Check bank).
// Usage: npm run db:migrate   (reads SUPABASE_DB_URL from .env.local; never bundle that file)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadEnv() {
  const file = path.join(root, '.env.local');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
loadEnv();
const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error('SUPABASE_DB_URL is missing. Put it in .env.local');
  process.exit(1);
}

const { DAILY_PROMPTS } = await import(
  pathToFileURL(path.join(root, 'src', 'data', 'seed.ts')).href
);
const { OUTPUT_BANK, BUG_BANK, STACKLE_WORDS, dayIndex } = await import(pathToFileURL(path.join(root, 'src', 'data', 'games.ts')).href);

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
console.log('Connected.');

const dir = path.join(root, 'supabase', 'migrations');
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
  process.stdout.write(`Applying ${f}... `);
  await client.query(fs.readFileSync(path.join(dir, f), 'utf8'));
  console.log('ok');
}

// Server-only secrets (from .env.local) into private.app_secrets; never printed, never bundled.
for (const key of ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET']) {
  if (process.env[key])
    await client.query(`insert into private.app_secrets (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value`, [key, process.env[key]]);
}

const ts = (ms) => new Date(ms).toISOString();
const q = (text, values) => client.query(text, values);

// Only structural content is created here: The Pool, daily prompts, daily games and the
// Skill Check bank. No made-up members, posts, messages, squads or projects: the community is real people only.
await q('begin');
try {
  await q('delete from prompts');
  for (const p of DAILY_PROMPTS) await q('insert into prompts (text) values ($1)', [p]);

  // The Pool is the one chat everyone joins. Threads, groups and Pods are created by real members only.
  await q(`insert into conversations (id, kind, title, emoji, description) values ('pool','pool','The Pool','',$1) on conflict (id) do nothing`,
    ['Everyone, one chat. Help, wins, memes, jobs and collabs.']);

  // Daily games: the next 60 days (plus last week for leaderboards), same rotation as demo mode.
  const today = dayIndex();
  for (let d = -7; d < 60; d++) {
    const k = Math.max(0, today + d);
    const date = new Date(Date.UTC(2026, 0, 1) + k * 86_400_000).toISOString().slice(0, 10);
    const o = OUTPUT_BANK[k % OUTPUT_BANK.length];
    const b = BUG_BANK[k % BUG_BANK.length];
    const w = STACKLE_WORDS[k % STACKLE_WORDS.length];
    const rows = [
      ['output', { lang: o.lang, code: o.code, options: o.options, ref: o.id }, o.answer],
      ['bug', { lang: b.lang, lines: b.lines, hint: b.hint, ref: b.id }, b.answer],
      ['stackle', { length: 5 }, w],
    ];
    for (const [type, puzzle, answer] of rows) {
      const gid = `${type}-${date}`;
      await q(`insert into games (id, type, play_date, puzzle) values ($1,$2,$3,$4) on conflict (id) do update set puzzle = excluded.puzzle`,
        [gid, type, date, JSON.stringify(puzzle)]);
      await q(`insert into game_answers (game_id, answer) values ($1,$2) on conflict (game_id) do update set answer = excluded.answer`, [gid, answer]);
    }
  }

  // Skill Check bank (answers go to the client-unreadable skill_answers table).
  const { TOPICS, QUESTIONS } = await import(pathToFileURL(path.join(root, 'scripts', 'skill-bank.mjs')).href);
  for (const t of TOPICS)
    await q(`insert into skill_topics (id, name, stacks) values ($1,$2,$3) on conflict (id) do update set name = excluded.name, stacks = excluded.stacks`,
      [t.id, t.name, t.stacks]);
  for (const [topic, list] of Object.entries(QUESTIONS)) {
    let k = 0;
    for (const [prompt, code, options, answer] of list) {
      const qid = `${topic}-${++k}`;
      await q(`insert into skill_questions (id, topic, prompt, code, options) values ($1,$2,$3,$4,$5)
               on conflict (id) do update set prompt = excluded.prompt, code = excluded.code, options = excluded.options`,
        [qid, topic, prompt, code, JSON.stringify(options)]);
      await q(`insert into skill_answers (question_id, answer) values ($1,$2) on conflict (question_id) do update set answer = excluded.answer`, [qid, answer]);
    }
  }

  await q('commit');
  console.log('Migrations applied; groups, threads, prompts, games and Skill Check bank are up to date.');
} catch (e) {
  await q('rollback');
  throw e;
} finally {
  await client.end();
}
