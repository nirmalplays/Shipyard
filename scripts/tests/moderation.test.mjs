// Moderation & Safety tests (0012_moderation.sql). Runs inside one transaction that is ROLLED BACK.
// Usage: node scripts/tests/moderation.test.mjs
// Creates throwaway users inside the transaction (no seed users needed).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();

let failed = false;
const ok = (label, cond) => {
  if (!cond) failed = true;
  console.log(cond ? '  ✓' : '  ✗', label);
};
let sp = 0;
/** Runs q and returns the error message (or null), keeping the transaction usable. */
async function fails(q, params) {
  const name = `s${++sp}`;
  await c.query(`savepoint ${name}`);
  try {
    await c.query(q, params);
    await c.query(`release savepoint ${name}`);
    return null;
  } catch (e) {
    await c.query(`rollback to savepoint ${name}`);
    return e.message;
  }
}
const one = async (q, params) => (await c.query(q, params)).rows[0];
async function as(uid) {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })]);
  await c.query('set local role authenticated');
}
async function asOwner() {
  await c.query('reset role');
}
async function makeUser(tag, admin = false) {
  const id = crypto.randomUUID();
  const uname = `t_${tag}_${id.slice(0, 6)}`.toLowerCase();
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
     values ($1, $2, $3, '{React}', 'beginner', 'job', '', '', now() - interval '30 days')`,
    [id, uname, `Test ${tag}`],
  );
  if (admin) await c.query('update profiles set is_admin = true where id = $1', [id]);
  return id;
}

try {
  await c.query('begin');
  const admin = await makeUser('admin', true);
  const owner = await makeUser('owner');
  const member = await makeUser('member');
  const outsider = await makeUser('outsider');
  const spammer = await makeUser('spammer');
  const thread = (await one(`insert into threads (slug, name, created_by) values ($1, 'Mod Test', $2) returning id`, ['modt_' + crypto.randomUUID().slice(0, 8), owner])).id;
  await c.query(`insert into thread_members (thread_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'member')`, [thread, owner, member]);
  const post = (await one(`insert into posts (author_id, thread_id, title, body) values ($1, $2, 'Hello', 'original body') returning id`, [member, thread])).id;

  console.log('Thread moderation');
  await as(outsider);
  let err = await fails(`select thread_mod_action($1, 'remove_post', $2, 'spam')`, [thread, post]);
  ok('B-04: non-member cannot remove a Thread post', !!err && /mods only/i.test(err));
  err = await fails(`select thread_mod_action($1, 'ban', $2, 'nope')`, [thread, member]);
  ok('B-04: non-member cannot ban', !!err);
  ok('non-member gets no mod role', (await one('select thread_mod_role($1) r', [thread])).r === null);

  await as(member);
  err = await fails(`select thread_mod_action($1, 'pin', $2)`, [thread, post]);
  ok('plain member cannot pin', !!err);

  await as(owner);
  ok('owner role detected', (await one('select thread_mod_role($1) r', [thread])).r === 'owner');
  await c.query(`select thread_mod_action($1, 'pin', $2)`, [thread, post]);
  ok('owner pins a post', (await one('select pinned from posts where id = $1', [post])).pinned === true);
  await c.query(`select thread_mod_action($1, 'set_flair', $2, null, 'Question')`, [thread, post]);
  ok('owner sets flair', (await one('select flair from posts where id = $1', [post])).flair === 'Question');
  err = await fails(`select thread_mod_action($1, 'remove_post', $2, '')`, [thread, post]);
  ok('removal needs a reason', !!err);
  await c.query(`select thread_mod_action($1, 'remove_post', $2, 'Off topic')`, [thread, post]);
  const tomb = await one('select body, pinned from posts where id = $1', [post]);
  ok('removed post becomes a tombstone with the reason', /Removed by t\/.* mods: Off topic/.test(tomb.body) && tomb.pinned === false);
  await c.query(`select thread_mod_action($1, 'restore_post', $2, 'My mistake')`, [thread, post]);
  ok('owner can restore the post', (await one('select body from posts where id = $1', [post])).body === 'original body');

  await c.query(`select thread_mod_action($1, 'set_rules', null, null, 'Be kind.')`, [thread]);
  ok('owner edits rules', (await one('select rules from threads where id = $1', [thread])).rules === 'Be kind.');
  await c.query(`select thread_mod_action($1, 'ban', $2, 'Repeated spam')`, [thread, member]);
  ok('owner bans a member', (await one('select count(*)::int n from thread_bans where thread_id = $1 and user_id = $2', [thread, member])).n === 1);

  console.log('Thread bans survive leave / re-join (B-10)');
  await as(member);
  err = await fails('delete from thread_members where thread_id = $1 and user_id = $2', [thread, member]);
  const still = (await one('select count(*)::int n from thread_members where thread_id = $1 and user_id = $2 and banned', [thread, member])).n;
  ok('banned member cannot delete their banned row', !!err && still === 1);
  err = await fails(`insert into posts (author_id, thread_id, body) values ($1, $2, 'back again')`, [member, thread]);
  ok('banned member cannot post', !!err && /banned/i.test(err));
  // Even if the member row disappears (e.g. some other path), the ban table blocks re-joining.
  await asOwner();
  await c.query('delete from thread_members where thread_id = $1 and user_id = $2', [thread, member]);
  await as(member);
  err = await fails(`insert into thread_members (thread_id, user_id) values ($1, $2)`, [thread, member]);
  ok('banned user cannot re-join', !!err && /banned/i.test(err));
  err = await fails(`insert into posts (author_id, thread_id, body) values ($1, $2, 'sneaky')`, [member, thread]);
  ok('banned user still cannot post after the row is gone', !!err);
  ok('banned user can appeal the Thread ban',
    (await one('select my_moderation() j', [])).j.actions.some((a) => a.action === 'ban' && a.can_appeal));

  await as(owner);
  await c.query(`select thread_mod_action($1, 'unban', $2, 'Second chance')`, [thread, member]);
  await as(member);
  err = await fails(`insert into thread_members (thread_id, user_id) values ($1, $2)`, [thread, member]);
  ok('after unban the user can join again', err === null);

  console.log('Admin-only RPCs');
  await as(outsider);
  for (const q of [
    'select admin_report_queue()',
    'select admin_stats()',
    `select admin_find_users('test')`,
    `select admin_user_detail('${member}')`,
    `select admin_user_action('${member}', 'ban', 'because')`,
    `select admin_audit_log()`,
    `select admin_appeals()`,
  ]) {
    ok(`non-admin refused: ${q.slice(7, 30)}`, !!(await fails(q)));
  }
  let fn = await fails(`select apply_strike($1, 'x', null, true)`, [member]);
  ok('apply_strike is not callable by members', !!fn);

  console.log('Reports + explicit severity');
  await as(outsider);
  const spamPost = (await one(`insert into posts (author_id, body) values ($1, 'x') returning id`, [outsider])).id; // own content, used below
  await as(spammer);
  const sp1 = (await one(`insert into posts (author_id, body) values ($1, 'buy my course') returning id`, [spammer])).id;
  await as(outsider);
  const rep = (await one(`insert into reports (reporter_id, target_type, target_id, reason, status) values ($1, 'post', $2, 'Spam or scam', 'actioned') returning id, status`, [outsider, sp1]));
  ok('B-38: reports are always filed as open', rep.status === 'open');
  await as(admin);
  const queue = (await one('select admin_report_queue() q')).q;
  const item = queue.find((q) => q.target_id === sp1);
  ok('queue shows preview, reporter count and reasons', item?.info?.preview === 'buy my course' && item.reporter_count === 1 && item.reasons[0].reason === 'Spam or scam');
  const res = (await one(`select moderate($1, 'remove_strike', 'Spam or scam') r`, [rep.id])).r;
  const sp = await one('select banned, muted_until from profiles where id = $1', [spammer]);
  ok('"Spam or scam" + remove_strike = strike 1 (warning), NOT a ban', res.strike_level === 1 && sp.banned === false);
  ok('content tombstoned with the reason', /Removed by Shipyard moderators: Spam or scam/.test((await one('select body from posts where id = $1', [sp1])).body));
  ok('report closed', (await one('select status from reports where id = $1', [rep.id])).status === 'actioned');
  await as(spammer);
  ok('strike notification links to /appeals', (await one(`select href from notifications where user_id = $1 and icon = 'shield' and text like 'Warning (strike 1 of 4)%' order by created_at desc limit 1`, [spammer]))?.href === '/appeals');
  await as(admin);

  console.log('Strike ladder');
  const l2 = (await one(`select admin_user_action($1, 'strike', 'Second offence') r`, [spammer])).r.strike_level;
  const p2 = await one('select muted_until > now() m, coalesce(suspended_until > now(), false) s, banned from profiles where id = $1', [spammer]);
  ok('strike 2 = 24 h mute', l2 === 2 && p2.m && !p2.s && !p2.banned);
  const l3 = (await one(`select admin_user_action($1, 'strike', 'Third offence') r`, [spammer])).r.strike_level;
  const p3 = await one(`select suspended_until > now() + interval '6 days' s, banned from profiles where id = $1`, [spammer]);
  ok('strike 3 = 7-day suspension', l3 === 3 && p3.s && !p3.banned);
  const l4 = (await one(`select admin_user_action($1, 'strike', 'Fourth offence') r`, [spammer])).r.strike_level;
  ok('strike 4 = ban', l4 === 4 && (await one('select banned from profiles where id = $1', [spammer])).banned === true);
  ok('every action is in the audit log', (await one(`select admin_audit_log(50, null, $1) j`, [spammer])).j.length >= 4);

  console.log('Appeals');
  await as(spammer);
  const mine = (await one('select my_moderation() j')).j;
  const first = mine.actions.find((a) => a.action === 'remove_strike');
  ok('member sees their actions with reasons (no moderator name)', !!first && first.reason === 'Spam or scam' && !('actor_name' in first));
  err = await fails(`select appeal($1, 'short')`, [first.id]);
  ok('appeal needs a real message', !!err);
  const appealId = (await one(`select appeal($1, 'This was a genuine post about my own free course.') id`, [first.id])).id;
  ok('appeal filed', !!appealId);
  err = await fails(`select appeal($1, 'Trying a second time to appeal this.')`, [first.id]);
  ok('only one appeal per action', !!err && /already appealed/i.test(err));
  await as(outsider);
  err = await fails(`select appeal($1, 'Not my action but let me try.')`, [first.id]);
  ok('cannot appeal someone else\'s action', !!err);

  await as(admin);
  err = await fails(`select admin_decide_appeal($1, 'approve', '')`, [appealId]);
  ok('decision needs a note', !!err);
  await c.query(`select admin_decide_appeal($1, 'approve', 'Looks legitimate, restored.')`, [appealId]);
  ok('approve restores the content', (await one('select body from posts where id = $1', [sp1])).body === 'buy my course');
  ok('approve voids the strike', (await one('select reversed from strikes where action_id = $1', [first.id])).reversed === true);
  ok('appeal marked overturned with note', (await one('select status, note from appeals where id = $1', [appealId])).status === 'overturned');
  err = await fails(`select admin_decide_appeal($1, 'reject', 'again')`, [appealId]);
  ok('cannot decide twice', !!err);

  console.log('Misc');
  await as(member);
  const n = (await one('select thread_online_count($1) n', [thread])).n;
  ok(`thread_online_count is a real number (${n})`, Number.isInteger(n));
  ok('members cannot read the raw audit log', (await one('select count(*)::int n from moderation_actions')).n === 0);
  console.log('Interview Vault reports (0015)');
  await asOwner();
  const vaultAuthor = await makeUser('vaulter');
  const vid = (await one(`insert into vault_entries (author_id, company, role, tips, is_anonymous) values ($1, 'Acme', 'SDE-1', 'dm me on telegram for answers', true) returning id`, [vaultAuthor])).id;
  await as(member);
  await c.query(`select report_vault_entry($1, 'Spam or scam')`, [vid]);
  await as(admin);
  const vq = (await one('select admin_report_queue() q')).q.find((x) => x.target_type === 'vault_entry' && x.target_id === vid);
  ok('vault report shows in the admin queue with a preview and the real author', vq?.info?.title === 'Acme · SDE-1' && vq?.author_username?.startsWith('t_vaulter'));
  await c.query(`select moderate($1, 'remove_strike', 'Spam or scam')`, [vq.report_id]);
  await asOwner();
  ok('remove hides the vault entry and strikes the author',
    (await one('select hidden from vault_entries where id = $1', [vid])).hidden === true &&
    (await one('select count(*)::int n from strikes where user_id = $1', [vaultAuthor])).n === 1);
  void spamPost;
  void fn;
} catch (e) {
  failed = true;
  console.error('ERROR', e.message);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? '\nFAILED' : '\nAll moderation checks passed');
process.exitCode = failed ? 1 : 0;
