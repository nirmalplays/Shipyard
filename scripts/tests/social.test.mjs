// Core social features (0018) tests: post media rules, edit/delete own posts, unsend, stories, profile photos.
// Throwaway users in a transaction that is always rolled back. Usage: node scripts/tests/social.test.mjs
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
  await c.query('set local role authenticated');
};
const owner = () => c.query('reset role');
const user = async (name) => {
  const id = crypto.randomUUID();
  await owner();
  await c.query(`insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
    values ($1, 'sc_' || substr(replace($1,'-',''),1,10), $2, '{}', 'beginner', 'job', 'Chennai', '', now() - interval '5 days')`, [id, name]);
  return id;
};

try {
  await c.query('begin');
  const A = await user('Asha Social');
  const B = await user('Bala Social');

  // ---- posts with media
  await as(A);
  const pid = crypto.randomUUID();
  await c.query(`insert into posts (id, author_id, type, body, media) values ($1, $2, 'text', 'my setup', $3)`,
    [pid, A, JSON.stringify([{ kind: 'image', path: `${A}/posts/a.jpg` }, { kind: 'image', path: `${A}/posts/b.jpg` }])]);
  ok('post with 2 photos from my own folder', (await one('select jsonb_array_length(media) n from posts where id = $1', [pid])).n === 2);
  ok('media from someone else\'s folder is refused', /own account/.test((await rejects(`insert into posts (author_id, type, body, media) values ($1, 'text', 'x', $2)`, [A, JSON.stringify([{ kind: 'image', path: `${B}/posts/stolen.jpg` }])])) ?? ''));
  ok('a video plus photos is refused', /one video/.test((await rejects(`insert into posts (author_id, type, body, media) values ($1, 'text', 'x', $2)`, [A, JSON.stringify([{ kind: 'video', path: `${A}/posts/v.mp4` }, { kind: 'image', path: `${A}/posts/c.jpg` }])])) ?? ''));
  ok('more than 4 photos is refused', /Up to 4/.test((await rejects(`insert into posts (author_id, type, body, media) values ($1, 'text', 'x', $2)`, [A, JSON.stringify([1, 2, 3, 4, 5].map((i) => ({ kind: 'image', path: `${A}/posts/${i}.jpg` })))])) ?? ''));

  // ---- edit / delete
  await c.query(`select edit_post($1, null, 'my desk setup, updated')`, [pid]);
  const ed = await one('select body, edited_at from posts where id = $1', [pid]);
  ok('author can edit; post is marked edited', ed.body === 'my desk setup, updated' && ed.edited_at !== null);
  await as(B);
  ok('others cannot edit my post', /own posts/.test((await rejects(`select edit_post($1, null, 'hacked')`, [pid])) ?? ''));
  ok('others cannot delete my post', /own posts/.test((await rejects(`select delete_post($1)`, [pid])) ?? ''));
  await as(A);
  await c.query(`select delete_post($1)`, [pid]);
  ok('author can delete their post', (await q('select id from posts where id = $1', [pid])).length === 0);

  // ---- unsend
  await owner();
  const conv = (await one(`insert into conversations (kind, title) values ('dm', '') returning id`)).id;
  await c.query(`insert into conversation_members (conversation_id, user_id, accepted) values ($1, $2, true), ($1, $3, true)`, [conv, A, B]);
  await as(A);
  const mid = (await one(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'oops wrong chat') returning id`, [conv, A])).id;
  await as(B);
  ok('others cannot unsend my message', /own messages/.test((await rejects(`select unsend_message($1)`, [mid])) ?? ''));
  await as(A);
  await c.query(`select unsend_message($1)`, [mid]);
  ok('unsend replaces the message for everyone', (await one('select body, deleted_at from messages where id = $1', [mid])).body === 'This message was deleted');
  await owner();
  await c.query(`update messages set created_at = now() - interval '2 days', deleted_at = null where id = $1`, [mid]);
  await as(A);
  ok('older than 24 hours cannot be unsent', /24 hours/.test((await rejects(`select unsend_message($1)`, [mid])) ?? ''));

  // ---- stories
  const sid = (await one(`select post_story($1, 'image', 'first story') id`, [`${A}/stories/s.jpg`])).id;
  ok('member can post a photo story', !!sid);
  ok('stories from someone else\'s folder are refused', /own account/.test((await rejects(`select post_story($1, 'image', '')`, [`${B}/stories/x.jpg`])) ?? ''));
  await as(B);
  ok('other members see live stories', (await q('select id from stories where id = $1', [sid])).length === 1);
  await c.query(`select view_story($1)`, [sid]);
  ok('viewers cannot read the viewers list', /Only the author/.test((await rejects(`select * from story_viewers($1)`, [sid])) ?? ''));
  await as(A);
  ok('author sees who viewed', (await q('select * from story_viewers($1)', [sid])).some((v) => v.user_id === B));
  await owner();
  await c.query(`insert into blocks (blocker_id, blocked_id) values ($1, $2)`, [A, B]);
  await as(B);
  ok('blocked people cannot see my stories', (await q('select id from stories where id = $1', [sid])).length === 0);
  await owner();
  await c.query(`delete from blocks where blocker_id = $1`, [A]);
  await c.query(`update stories set expires_at = now() - interval '1 minute' where id = $1`, [sid]);
  await as(B);
  ok('stories disappear after 24 hours', (await q('select id from stories where id = $1', [sid])).length === 0);
  await as(A);
  ok('members cannot insert stories directly', !!(await rejects(`insert into stories (user_id, media_path, kind) values ($1, $2, 'image')`, [A, `${A}/stories/z.jpg`])));

  // ---- profile photo
  await c.query(`update profiles set avatar_path = $2 where id = $1`, [A, `${A}/avatar/me.jpg`]);
  ok('member sets their profile photo', (await one('select avatar_path from profiles where id = $1', [A])).avatar_path === `${A}/avatar/me.jpg`);
  ok('profile photo must be from my own folder', /own account/.test((await rejects(`update profiles set avatar_path = $2 where id = $1`, [A, `${B}/avatar/x.jpg`])) ?? ''));
} catch (e) {
  failed++;
  console.error('  ✗ crashed:', e.message);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} social check(s) failed.` : '\nAll social checks passed.');
process.exit(failed ? 1 : 0);
