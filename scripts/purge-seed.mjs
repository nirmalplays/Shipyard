// Removes the made-up starter community (is_seed profiles and everything they posted, plus seeded squads,
// projects and messages) so the live app only shows real members. Structural spaces stay: threads (t/...),
// open groups, The Pool, daily games, prompts and the Skill Check bank.
// Optional: pass emails of accounts to delete completely (e.g. a retired admin or old QA accounts).
// Usage: node scripts/purge-seed.mjs [--delete-user a@b.com ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const args = process.argv.slice(2);
const deleteEmails = args[0] === '--delete-user' ? args.slice(1) : [];

const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const q = (s, p) => c.query(s, p);
try {
  await q('begin');
  const seed = (await q(`select array_agg(id) ids from profiles where is_seed`)).rows[0].ids ?? [];
  const n = {};
  const run = async (label, sql, params = [seed]) => (n[label] = (await q(sql, params)).rowCount);

  await run('messages', `delete from messages where id like 'seed%' or sender_id = any($1)`);
  const squads = (await q(`select array_agg(id) ids from squads where owner_id = any($1)`, [seed])).rows[0].ids ?? [];
  await run('projects', `delete from projects where created_by = any($1) or squad_id = any($2)`, [seed, squads]);
  await run('squad chats', `delete from conversations where kind = 'squad' and (squad_id = any($1) or id like 'c_s_%')`, [squads]);
  await run('squads', `delete from squads where id = any($1)`, [squads]);
  await run('threads unowned', `update threads set created_by = null where created_by = any($1)`);
  await run('seed profiles', `delete from profiles where id = any($1)`);

  for (const email of deleteEmails) {
    const uid = (await q(`select id::text from auth.users where lower(email) = lower($1)`, [email])).rows[0]?.id;
    if (!uid) {
      console.log(`No account for ${email}`);
      continue;
    }
    await q(`delete from messages where sender_id = $1`, [uid]);
    await q(`update threads set created_by = null where created_by = $1`, [uid]);
    await q(`delete from profiles where id = $1`, [uid]);
    await q(`delete from auth.users where id = $1::uuid`, [uid]);
    console.log(`Deleted account ${email}`);
  }
  await q('commit');
  console.log('Removed:', n);
} catch (e) {
  await q('rollback').catch(() => {});
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
