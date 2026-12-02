// Grants (or with --revoke, removes) moderator rights for an existing account.
// Usage: npm run db:make-admin -- you@example.com [--revoke]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const email = process.argv[2];
const revoke = process.argv.includes('--revoke');
if (!email || !email.includes('@')) {
  console.error('Usage: npm run db:make-admin -- you@example.com [--revoke]');
  process.exit(1);
}
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const r = await c.query(
  `update profiles set is_admin = $2 where id = (select id::text from auth.users where lower(email) = lower($1)) returning name`,
  [email, !revoke],
);
await c.end();
if (!r.rowCount) {
  console.error(`No profile for ${email}. Sign up in the app and finish onboarding first.`);
  process.exit(1);
}
console.log(`${r.rows[0].name} (${email}) is ${revoke ? 'no longer' : 'now'} an admin. Reload the app: More → Moderation queue.`);
