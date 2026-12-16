// Growth batch (0095): opportunity fit, hashtags, drafts/scheduled posts, Project of the Week, mentor sessions.
// Runs in one transaction on the live DB and rolls back.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const l of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m) process.env[m[1]] ??= m[2]; }
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
let failed = 0;
const ok = (name, pass, extra = '') => { console.log(`  ${pass ? '✓' : '✗'} ${name}${extra ? ' ' + extra : ''}`); if (!pass) failed++; };
const one = async (sql, p) => (await c.query(sql, p)).rows[0];
const asUser = async (id) => { await c.query('reset role'); await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]); await c.query('set local role authenticated'); };
const asOwner = () => c.query('reset role');
const err = async (sql, p) => { await c.query('savepoint s'); try { await c.query(sql, p); await c.query('release savepoint s'); return null; } catch (e) { await c.query('rollback to savepoint s'); return e.message; } };
const newUser = async (name, stack = '{}') => {
  const id = crypto.randomUUID();
  await asOwner();
  await c.query(`insert into profiles (id, username, name, stack, experience, goal, city, college, created_at) values ($1, 'gt_' || substr(replace($1,'-',''),1,10), $2, $3, 'beginner', 'job', 'Chennai', '', now() - interval '30 days')`, [id, name, stack]);
  return id;
};
try {
  await c.query('begin');
  const a = await newUser('Asha', '{React}');
  const b = await newUser('Bala', '{}');
  const admin = (await one(`select id from profiles where is_admin limit 1`)).id;
  // fit
  await c.query(`insert into skill_certs (user_id, topic, pct, best_pct) select $1, id, 90, 90 from skill_topics where id = 'sql'`, [a]);
  const opp = (await one(`insert into opportunities (type, title, org_name, description, skills, poster_id, status) values ('internship','Data intern','Acme','x', '{SQL,React,Kubernetes}', $1, 'open') returning id`, [b])).id;
  await asUser(a);
  const fit = (await one(`select opportunity_fit($1) f`, [opp])).f;
  ok('fit uses cert (SQL 90), stack (React 60), missing (Kubernetes 0)', fit?.score === 50 && fit.skills.find((s) => s.skill === 'SQL')?.source === 'cert' && fit.skills.find((s) => s.skill === 'React')?.source === 'stack', JSON.stringify(fit?.skills?.map((s) => s.skill + ':' + s.score + ':' + s.source)));
  const feed = await one(`select match from opportunity_feed(p_id => $1)`, [opp]);
  ok('feed match is the fit score', feed?.match === 50);
  // hashtags
  await c.query(`insert into posts (author_id, type, body) values ($1, 'text', 'shipping my first #ReactNative app #buildinpublic')`, [a]);
  const tags = (await c.query(`select * from trending_hashtags(7, 50)`)).rows.map((r) => r.tag);
  ok('trending hashtags include the new tags', tags.includes('reactnative') && tags.includes('buildinpublic'));
  // drafts + scheduling
  const d = (await one(`select save_post_draft('{"type":"text","body":"draft one"}'::jsonb) id`)).id;
  ok('draft saved', !!d);
  ok('schedule too soon is rejected', !!(await err(`select save_post_draft('{"body":"x"}'::jsonb, now() + interval '1 minute')`)));
  await c.query(`select save_post_draft('{"type":"text","body":"scheduled hello #later"}'::jsonb, now() + interval '10 minutes', $1)`, [d]);
  ok('other members cannot see my drafts', await (async () => { await asUser(b); const n = (await one(`select count(*)::int n from post_drafts where id = $1`, [d])).n; await asUser(a); return n === 0; })());
  await asOwner();
  await c.query(`update post_drafts set publish_at = now() - interval '1 minute' where id = $1`, [d]);
  const n = (await one(`select _publish_due_posts() n`)).n;
  const pd = await one(`select status, post_id from post_drafts where id = $1`, [d]);
  ok('due scheduled post is published', n >= 1 && pd.status === 'published' && !!(await one(`select 1 x from posts where id = $1 and body like 'scheduled hello%'`, [pd.post_id])));
  ok('clients cannot run the publisher', !!(await (async () => { await asUser(a); return err(`select _publish_due_posts()`); })()));
  // spotlight
  await asUser(a);
  ok('non-admin cannot pick Project of the Week', !!(await err(`select admin_set_spotlight($1, 'x')`, [pd.post_id])));
  await asUser(admin);
  await c.query(`select admin_set_spotlight($1, 'Great launch')`, [pd.post_id]);
  const sp = (await one(`select spotlight_current() s`)).s;
  ok('admin pick is this week\'s spotlight', sp?.post_id === pd.post_id && sp.picked === true);
  // mentor sessions
  await asUser(b);
  ok('non-mentor cannot open slots', !!(await err(`select add_mentor_slot(now() + interval '2 days', 30)`)));
  await asUser(a);
  const slot = (await one(`select add_mentor_slot(now() + interval '2 days', 30, 'sql', 'SQL joins') id`)).id;
  ok('certified member opens a slot', !!slot);
  ok('overlapping slot rejected', !!(await err(`select add_mentor_slot(now() + interval '2 days' + interval '10 minutes', 30)`)));
  ok('cannot book own slot', !!(await err(`select book_mentor_slot($1)`, [slot])));
  await asUser(b);
  const listed = (await one(`select mentors_with_slots() m`)).m;
  ok('mentor shows in the open-slots list', listed.some((x) => x.mentor_id === a));
  const bk = (await one(`select book_mentor_slot($1, 'help with joins') r`, [slot])).r;
  ok('learner books, DM opened', !!bk.conv_id);
  ok('double booking rejected', !!(await err(`select book_mentor_slot($1)`, [slot])));
  await asOwner();
  ok('mentor notified of booking', !!(await one(`select 1 x from notifications where user_id = $1 and icon = 'calendar' and text like '%booked your session%'`, [a])));
  await asUser(b);
  const mine = (await one(`select my_mentor_sessions() s`)).s;
  ok('learner sees the booking', mine.some((s) => s.id === slot && s.booked_by_me));
  await c.query(`select cancel_mentor_slot($1)`, [slot]);
  await asOwner();
  ok('learner cancel reopens the slot', (await one(`select status from mentor_slots where id = $1`, [slot])).status === 'open');
} catch (e) {
  failed++;
  console.error(e);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `${failed} growth check(s) failed.` : 'All growth checks passed.');
process.exit(failed ? 1 : 0);
