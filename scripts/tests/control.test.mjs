// Admin control (0025) tests: platform switches enforced by the database, members table, content browser and actions,
// profile resets, admin role guards, account deletion, notifications. Throwaway users in a transaction that is always rolled back.
// Usage: node scripts/tests/control.test.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
let failed = 0;
const ok = (label, cond) => {
  if (!cond) failed++;
  console.log(cond ? '  ✓' : '  ✗', label);
};
const q = async (sql, p) => (await c.query(sql, p)).rows;
const one = async (sql, p) => (await q(sql, p))[0];
const rejects = async (sql, p) => {
  try {
    await c.query('savepoint s');
    await c.query(sql, p);
    await c.query('release savepoint s');
    return null;
  } catch (e) {
    await c.query('rollback to savepoint s');
    return e.message;
  }
};
const as = async (id) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query(`select set_config('request.headers', '{}', true)`);
  await c.query('set local role authenticated');
};
const owner = () => c.query('reset role');
const user = async (name, extra = {}) => {
  const id = crypto.randomUUID();
  await owner();
  await c.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [id, `ctl_${id.slice(0, 8)}@example.com`]);
  await c.query(`insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
    values ($1, 'ctl_' || substr(replace($1,'-',''),1,10), $2, '{React}', 'beginner', 'job', 'Chennai', '', now() - interval '5 days')`, [id, name]);
  if (extra.admin) await c.query('update profiles set is_admin = true where id = $1', [id]);
  return id;
};

try {
  await c.query('begin');
  const admin = await user('Ctl Admin', { admin: true });
  const m1 = await user('Ctl Member');
  const m2 = await user('Ctl Other');

  // ---- platform switches
  await as(m1);
  ok('members cannot change settings', /Admins only/.test((await rejects(`select admin_set_setting('posting_paused', 'true')`)) ?? ''));
  await as(admin);
  await c.query(`select admin_set_setting('posting_paused', 'true')`);
  await as(m1);
  ok('read-only mode blocks member posts', /read-only/.test((await rejects(`insert into posts (author_id, type, body) values ($1, 'text', 'x')`, [m1])) ?? ''));
  await as(admin);
  ok('admins can still post in read-only mode', !(await rejects(`insert into posts (author_id, type, body) values ($1, 'text', 'status update')`, [admin])));
  await c.query(`select admin_set_setting('posting_paused', 'false')`);
  await as(m1);
  const post = (await one(`insert into posts (author_id, type, body) values ($1, 'text', 'buy followers cheap') returning id`, [m1])).id;
  ok('posting works again when read-only mode ends', !!post);
  await as(admin);
  await c.query(`select admin_set_setting('stories_enabled', 'false')`);
  await as(m1);
  ok('stories switch blocks new stories', /Stories are turned off/.test((await rejects(`insert into stories (user_id, media_path, kind) values ($1, $1 || '/s.jpg', 'image')`, [m1])) ?? ''));
  await as(admin);
  await c.query(`select admin_set_setting('stories_enabled', 'true')`);
  await c.query(`select admin_set_setting('banner', '{"text":"Maintenance at 10 pm","tone":"warning"}')`);
  await as(m1);
  ok('members can read the banner', (await one(`select value->>'text' t from app_settings where key = 'banner'`)).t === 'Maintenance at 10 pm');
  await as(admin);
  ok('unknown settings are refused (server)', /Unknown setting/.test((await rejects(`select admin_set_setting('free_money', 'true')`)) ?? ''));

  // ---- members table
  const all = (await one(`select admin_members('all', 'newest', 'ctl_', 50, 0) j`)).j;
  ok('members table lists everyone matching, with email', all.total >= 3 && all.rows.some((r) => r.id === m1 && r.email?.startsWith('ctl_')));
  const staff = (await one(`select admin_members('staff', 'newest', 'ctl_', 50, 0) j`)).j;
  ok('staff filter shows only admins and mods', staff.rows.length >= 1 && staff.rows.every((r) => r.is_admin || r.is_pool_mod));
  const prof = (await one(`select admin_member_profile($1) j`, [m1])).j;
  ok('member profile includes account email and their posts', prof.account.email.startsWith('ctl_') && prof.posts.some((p) => p.id === post));
  await as(m1);
  ok('members cannot list members', /Admins only/.test((await rejects(`select admin_members()`)) ?? ''));

  // ---- content
  await as(admin);
  const posts = (await one(`select admin_content('post', 'all', 'buy followers', 50, 0) j`)).j;
  ok('content browser finds the post by text', posts.rows.some((r) => r.id === post));
  ok('removing needs a reason', /Add a reason/.test((await rejects(`select admin_content_action('post', $1, 'remove', '')`, [post])) ?? ''));
  await c.query(`select admin_content_action('post', $1, 'remove', 'Spam')`, [post]);
  await owner();
  ok('remove replaces the post with a notice', (await one('select body from posts where id = $1', [post])).body.startsWith('Removed by Shipyard moderators'));
  ok('the author is told', (await one(`select count(*)::int n from notifications where user_id = $1 and text like 'Your post was removed%'`, [m1])).n === 1);
  await as(admin);
  ok('removed filter shows it', (await one(`select admin_content('post', 'removed', '', 50, 0) j`)).j.rows.some((r) => r.id === post));
  await c.query(`select admin_content_action('post', $1, 'restore', '')`, [post]);
  await owner();
  ok('restore brings the original back', (await one('select body from posts where id = $1', [post])).body === 'buy followers cheap');
  await as(admin);
  await c.query(`select admin_content_action('post', $1, 'pin', '')`, [post]);
  await owner();
  ok('pin works', (await one('select pinned from posts where id = $1', [post])).pinned === true);
  await as(admin);
  await c.query(`select admin_content_action('post', $1, 'delete', 'Duplicate')`, [post]);
  await owner();
  ok('delete removes it for good', !(await one('select 1 x from posts where id = $1', [post])));
  ok('every content action is in the audit log', (await one(`select count(*)::int n from moderation_actions where target_id = $1 and actor_id = $2`, [post, admin])).n >= 4);
  await as(m1);
  ok('members cannot act on content', /Admins only/.test((await rejects(`select admin_content_action('post', 'x', 'delete', 'nope')`)) ?? ''));
  await as(admin);
  for (const k of ['comment', 'pool', 'story', 'opportunity', 'thread', 'pod']) {
    ok(`content browser lists ${k}`, !(await rejects(`select admin_content($1, 'all', '', 5, 0)`, [k])));
  }

  // ---- member edits and roles
  await c.query(`select admin_update_member($1, 'reset_name', 'Offensive name')`, [m1]);
  await c.query(`select admin_update_member($1, 'reset_username', 'Impersonation')`, [m1]);
  await owner();
  const after = await one('select name, username from profiles where id = $1', [m1]);
  ok('name and handle reset', after.name === 'Shipyard member' && after.username.startsWith('member_'));
  await as(admin);
  ok('cannot remove your own admin role', /own admin role/.test((await rejects(`select admin_update_member($1, 'remove_admin', 'test')`, [admin])) ?? ''));
  await c.query(`select admin_update_member($1, 'make_admin', 'New team member')`, [m2]);
  ok('admins cannot delete another admin directly', /admin role first/.test((await rejects(`select admin_delete_account($1, 'test')`, [m2])) ?? ''));
  await c.query(`select admin_update_member($1, 'remove_admin', 'Left the team')`, [m2]);

  // ---- notifications
  const n = (await one(`select admin_notify('user', $1, 'Please verify your college email', '/edit-profile') n`, [after.username])).n;
  ok('notify one member by @handle', n === 1);
  ok('empty audience is refused', /Nobody matches/.test((await rejects(`select admin_notify('city', 'Atlantis', 'Hello there')`)) ?? ''));

  // ---- account deletion
  await c.query(`select admin_delete_account($1, 'Spam account')`, [m1]);
  await owner();
  ok('account deletion removes the profile and the login', !(await one('select 1 x from profiles where id = $1', [m1])) && !(await one('select 1 x from auth.users where id::text = $1', [m1])));
  ok('deletion is logged with who it was', (await one(`select snapshot->>'name' n from moderation_actions where action = 'admin_delete_account' and target_id = $1`, [m1])).n === 'Shipyard member');
} catch (e) {
  failed++;
  console.error('  ✗ crashed:', e.message);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} control check(s) failed.` : '\nAll admin control checks passed.');
process.exit(failed ? 1 : 0);
