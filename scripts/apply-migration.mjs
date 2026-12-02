// Applies ONE migration file (idempotent SQL) in a single transaction, without re-running the others or the seed.
// Usage: node scripts/apply-migration.mjs 0009_opportunities.sql   (a path to the file works too)
// Use this on the live database. scripts/migrate.mjs re-runs every migration and is for a fresh database only:
// older migrations can't be re-applied on top of newer schema.
// Reads SUPABASE_DB_URL from .env.local. Never prints secrets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/apply-migration.mjs <file in supabase/migrations>');
  process.exit(1);
}
const sql = fs.readFileSync(path.join(root, 'supabase', 'migrations', path.basename(file)), 'utf8');
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
try {
  await c.query('begin');
  await c.query(sql);
  await c.query('commit');
  console.log(`applied ${path.basename(file)}`);
} catch (e) {
  await c.query('rollback').catch(() => {});
  console.error(`FAILED (rolled back) ${path.basename(file)}: ${e.message}${e.position ? ` (at char ${e.position})` : ''}`);
  process.exitCode = 1;
} finally {
  await c.end();
}
