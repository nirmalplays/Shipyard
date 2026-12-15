// Learning Pod governance (0016) tests: who mentors a public Pod, hand-over, private Pods. Runs as fake signed-in
// users inside a transaction that is always rolled back. Usage: node scripts/tests/pods.test.mjs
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
const q = async (sql, params) => (await c.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
const rejects = async (sql, params) => {
  try {
    await c.query('savepoint s_t');
    await c.query(sql, params);
    await c.query('release savepoint s_t');
    return null;
  } catch (e) {
    await c.query('rollback to savepoint s_t');
    return e.message;
  }
};
const asUser = async (id) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query('set local role authenticated');
};
const asOwner = () => c.query('reset role');
const newUser = async (name, extra = {}) => {
  const id = crypto.randomUUID();
  await asOwner();
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
     values ($1, 'pd_' || substr(replace($1, '-', ''), 1, 10), $2, '{Python}', 'beginner', 'job', 'Chennai', '', now() - interval '3 days')`,
    [id, name],
  );
  await c.query(`update profiles set rep = $2, skill_level = $3, strengths = $4 where id = $1`, [id, extra.rep ?? 0, extra.level ?? null, extra.strengths ?? '{}']);
  // Since 0093 eligibility comes from a certified Skill Check, not self-reported strengths: "strong" = a 90% cert.
  for (const t of extra.strengths ?? []) {
    await c.query(`insert into skill_certs (user_id, topic, pct, best_pct) values ($1, $2, 90, 90) on conflict (user_id, topic) do update set pct = 90, best_pct = 90, taken_at = now()`, [id, t]);
  }
  await c.query(`insert into presence (user_id, last_seen_at) values ($1, now()) on conflict (user_id) do update set last_seen_at = now()`, [id]);
  return id;
};

try {
  await c.query('begin');
  await asOwner();
  // A topic of our own so real Pods are never touched.
  await c.query(`insert into skill_topics (id, name, stacks) values ('zz_test_topic', 'Test Topic', '{Python}') on conflict do nothing`);
  const T = 'zz_test_topic';
  const mentor = await newUser('Meera Mentor', { rep: 500, level: 'Expert', strengths: [T] });
  const backup = await newUser('Bharath Backup', { rep: 400, level: 'Shipper', strengths: [T] });
  const strongNewbie = await newUser('Sana Sub', { rep: 50, level: 'Builder', strengths: [T] });
  const learner = await newUser('Lalitha Learner');
  const outsider = await newUser('Omar Outsider');

  // ---------------------------------------------------------------- public Pod: opens without a mentor, says who runs it
  await asUser(learner);
  const j = (await one(`select join_learning($1, null) as r`, [T])).r;
  const pod = j.pod_id;
  ok('first learner opens a public Pod for the topic', j.status === 'joined' && !!pod);
  await asOwner();
  let lp = await one('select * from learning_pods where id = $1', [pod]);
  ok('no eligible mentor yet: seat is empty', lp.mentor_id === null && lp.visibility === 'public');
  ok('Pod chat says the Shipyard team moderates until a mentor joins',
    (await one(`select count(*)::int n from messages where conversation_id = $1 and body like 'This Pod is looking for a mentor.%'`, [lp.conversation_id])).n === 1);

  // ---------------------------------------------------------------- eligibility: Rep + Skill Check level + strength
  await asUser(strongNewbie);
  const sub = (await one(`select offer_mentor($1) as r`, [[T]])).r;
  ok('strong but under 300 Rep becomes a sub-mentor, not the mentor', sub[0].role === 'submentor');
  await asUser(mentor);
  const m1 = (await one(`select offer_mentor($1) as r`, [[T]])).r;
  await asOwner();
  lp = await one('select * from learning_pods where id = $1', [pod]);
  ok('eligible member who offers becomes the mentor of the open seat', m1[0].role === 'mentor' && lp.mentor_id === mentor);
  await asUser(backup);
  await c.query(`select offer_mentor($1)`, [[T]]);
  await asOwner();
  ok('a second eligible offer does not replace a working mentor', (await one('select mentor_id from learning_pods where id = $1', [pod])).mentor_id === mentor);

  // ---------------------------------------------------------------- nobody can appoint themselves
  await asUser(outsider);
  ok('members cannot set mentor_id directly', !!(await rejects(`update learning_pods set mentor_id = $1 where id = $2`, [outsider, pod]))
    || (await (async () => { await asOwner(); return (await one('select mentor_id from learning_pods where id = $1', [pod])).mentor_id === mentor; })()));
  await asUser(outsider);
  ok('internal hand-over functions are not callable by members', /permission denied/.test((await rejects(`select _fill_mentor($1)`, [pod])) ?? ''));

  // ---------------------------------------------------------------- mentor leaves: hand-over
  await asUser(mentor);
  await c.query(`select leave_learning($1)`, [pod]);
  await asOwner();
  lp = await one('select * from learning_pods where id = $1', [pod]);
  if (process.env.DEBUG_PODS) console.log(lp, await q(`select o.user_id, _mentor_eligible(o.user_id, o.topic) el, (select last_seen_at from presence where user_id=o.user_id) seen from mentor_offers o where topic=$1`, [T]), await q('select user_id, role from learning_members where pod_id=$1', [pod]));
  ok('when the mentor leaves, the next eligible person takes over', lp.mentor_id === backup);

  // ---------------------------------------------------------------- inactive 14 days: nightly job hands over
  await c.query(`update presence set last_seen_at = now() - interval '20 days' where user_id = $1`, [backup]);
  await c.query(`update profiles set rep = 600 where id = $1`, [strongNewbie]);
  await c.query(`update profiles set skill_level = 'Shipper' where id = $1`, [strongNewbie]);
  await c.query('select learning_governance_job()');
  lp = await one('select * from learning_pods where id = $1', [pod]);
  ok('inactive mentor steps down and an eligible sub-mentor is promoted', lp.mentor_id === strongNewbie);
  ok('the inactive mentor is told why',
    (await one(`select count(*)::int n from notifications where user_id = $1 and text like 'You were away for 14 days%'`, [backup])).n === 1);

  // ---------------------------------------------------------------- private Pods
  const owner = await newUser('Priya Private');
  const friend = await newUser('Faiz Friend');
  await asUser(owner);
  const created = (await one(`select create_private_pod($1, 'Weekend Python grind') as r`, [T])).r;
  const priv = created.pod_id;
  ok('any member can start a private Pod and gets an invite code', !!priv && /^[0-9A-F]{8}$/.test(created.code));
  await asUser(outsider);
  ok('private Pods are invisible to non-members', (await q('select id from learning_pods where id = $1', [priv])).length === 0);
  ok('private Pod chat is not readable by non-members', (await q('select id from conversations where id = $1', [created.conversation_id])).length === 0);
  ok('cannot join a private Pod by id without the code', /invite code/.test((await rejects(`select join_learning(null, $1)`, [priv])) ?? ''));
  ok('wrong code is refused', /doesn.t match/.test((await rejects(`select join_private_pod('ZZZZZZZZ')`)) ?? ''));
  await asUser(friend);
  const jp = (await one(`select join_private_pod($1) as r`, [created.code.toLowerCase()])).r;
  ok('the right code (any case) lets a member in', jp.status === 'joined');
  ok('members can see their private Pod', (await q('select id from learning_pods where id = $1', [priv])).length === 1);
  ok('topic auto-join never drops people into a private Pod', (await one(`select join_learning($1, null) as r`, [T])).r.pod_id !== priv);

  // classes in a private Pod: owner can teach, no community-wide announcement, no Rep
  await asUser(owner);
  const before = (await one(`select count(*)::int n from messages where conversation_id = 'pool' and body like 'Live class:%Weekend%'`)).n;
  const cls = (await one(`select schedule_class($1, 'Weekend recursion drill', now() + interval '1 day', 60) as id`, [priv])).id;
  ok('private Pod owner can schedule a class', !!cls);
  await asOwner();
  ok('private classes are not announced in The Pool',
    (await one(`select count(*)::int n from messages where conversation_id = 'pool' and body like 'Live class:%recursion drill%'`)).n === before);
  await asUser(outsider);
  ok('private classes are hidden from non-members', (await q('select id from classes where id = $1', [cls])).length === 0);
  ok('Explore never lists private classes', !(await q('select class_id from explore_classes(50)')).some((r) => r.class_id === cls));
  ok('non-members cannot get a call token for a private class', /can.t join this room|not configured/i.test((await rejects(`select livekit_token($1)`, ['class_' + cls])) ?? ''));
  await asOwner();
  await c.query(`update classes set host_joined_at = now() where id = $1`, [cls]);
  await c.query(`insert into class_rsvps (class_id, user_id) values ($1, $2), ($1, $3) on conflict do nothing`, [cls, friend, learner]);
  ok('private Pod classes never pay out mentor Rep', (await one(`select _award_class_rep($1) as r`, [cls])).r === false);

  // owner tools
  await asUser(friend);
  ok('members cannot use owner tools', /Only the Pod owner/.test((await rejects(`select manage_private_pod($1, 'new_code')`, [priv])) ?? ''));
  await asUser(owner);
  const nc = (await one(`select manage_private_pod($1, 'new_code') as r`, [priv])).r;
  ok('owner can rotate the invite code', nc.code && nc.code !== created.code);
  await c.query(`select manage_private_pod($1, 'remove', $2)`, [priv, friend]);
  await asOwner();
  ok('owner can remove a member', (await one('select count(*)::int n from learning_members where pod_id = $1 and user_id = $2', [priv, friend])).n === 0);
  await asUser(owner);
  ok('owner cannot remove themselves (use leave)', !!(await rejects(`select manage_private_pod($1, 'remove', $2)`, [priv, owner])));
  ok('owners do not earn mentor status from private Pods',
    (await one(`select mentor_status from profiles where id = $1`, [owner])).mentor_status === 'none');

  // owner leaves an empty Pod: it closes
  await c.query(`select leave_learning($1)`, [priv]);
  await asOwner();
  ok('owner leaving an empty private Pod closes it', (await one('select count(*)::int n from learning_pods where id = $1', [priv])).n === 0);

  // limits
  await asUser(outsider);
  for (const n of [1, 2, 3]) await c.query(`select create_private_pod($1, $2)`, [T, `Study ${n}`]);
  ok('3 private Pods per owner', /own 3 private Pods/.test((await rejects(`select create_private_pod($1, 'Study 4')`, [T])) ?? ''));
  const fresh = crypto.randomUUID();
  await asOwner();
  await c.query(`insert into profiles (id, username, name, stack, experience, goal, city, college) values ($1, 'pd_fresh_' || substr(replace($1,'-',''),1,6), 'Fresh', '{}', 'beginner', 'job', 'Chennai', '')`, [fresh]);
  await asUser(fresh);
  ok('accounts under 24 hours cannot start private Pods', /after 24 hours/.test((await rejects(`select create_private_pod($1, 'Too soon')`, [T])) ?? ''));
} catch (e) {
  failed++;
  console.error('  ✗ crashed:', e.message);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} pod governance check(s) failed.` : '\nAll pod governance checks passed.');
process.exit(failed ? 1 : 0);
