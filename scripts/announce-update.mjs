// Tells every member that a new app version is out: one in-app notification each, which the push trigger also sends
// to their phone. Run it after the new APK is live on shipyardapp.vercel.app (it checks version.json first).
// Safe to re-run: members who already have this version's notice are skipped.
// Usage: node scripts/announce-update.mjs [--dry]
//        node scripts/announce-update.mjs --notice "Text" [--dry]   (a fix shipped without a version bump, e.g. an OTA)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { VERSION, WHATS_NEW } from './site/content.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://shipyardapp.vercel.app';

const ni = process.argv.indexOf('--notice');
const notice = ni > 0 ? process.argv[ni + 1] : null;
// A new APK needs the site to be live first; an OTA notice (--notice) doesn't.
if (!notice) {
  const live = await (await fetch(`${SITE}/version.json`, { cache: 'no-store' })).json();
  if (live.version !== VERSION) throw new Error(`The site still says ${live.version}, not ${VERSION}. Deploy the website first.`);
}
const text =
  notice ?? `Shipyard ${VERSION} is out. ${WHATS_NEW} Update the app: open ${SITE.replace('https://', '')} on your phone and install the new version.`;
const tag = notice ?? `Shipyard ${VERSION} is out.`;

for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
try {
  const who = await c.query(
    `select p.id from profiles p
      where not coalesce(p.banned, false)
        and not exists (select 1 from notifications n where n.user_id = p.id and n.text like $1)`,
    [tag + '%'],
  );
  console.log(`${who.rowCount} member(s) to notify:\n  ${text}`);
  if (process.argv.includes('--dry')) process.exit(0);
  // href stays empty: older app versions only open in-app routes, so the tap lands on the notifications screen.
  for (const r of who.rows) await c.query(`insert into notifications (user_id, icon, text) values ($1, '🚀', $2)`, [r.id, text]);
  console.log(`sent ${who.rowCount}`);
} finally {
  await c.end();
}
