// Career tracks (0027) tests: enroll, progress, submission routing to a mentor, no self-approval, RLS.
// Throwaway users in a transaction that is always rolled back.
// Usage: node scripts/tests/tracks.test.mjs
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
const user = async (name, extra = {}) => {
  const id = crypto.randomUUID();
  await owner();
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
     values ($1, 'tk_' || substr(replace($1,'-',''),1,10), $2, '{React}', 'beginner', 'job', 'Chennai', '', now() - interval '5 days')`,
    [id, name],
  );
  if (extra.mentor) {
    await c.query(`update profiles set rep = 500, skill_level = 'Shipper', strengths = $2 where id = $1`, [id, extra.mentor]);
  }
  if (extra.admin) await c.query('update profiles set is_admin = true where id = $1', [id]);
  return id;
};
const stepId = async (track, kind, n = 0) => (await one('select id from track_steps where track_id = $1 and kind = $2 order by position offset $3 limit 1', [track, kind, n])).id;
const detail = async (track) => (await one('select track_detail($1) j', [track])).j;

try {
  await c.query('begin');
  const mentorA = await user('Pod Mentor', { mentor: '{react_hooks}' });
  const learner = await user('Learner One');
  const learner2 = await user('Learner Two');
  const outsider = await user('Outsider');

  // a public React Pod run by mentorA that the learner belongs to
  const conv = (await one(`insert into conversations (kind, title, emoji, description, group_key, max_size, streak, best_streak, last_active_date)
    values ('learning', 'React Test Pod', '', 'test', 'learning:react_hooks:ZZ', 28, 1, 1, current_date) returning id`)).id;
  const pod = (await one(`insert into learning_pods (topic, letter, conversation_id, mentor_id) values ('react_hooks', 'ZZ', $1, $2) returning id`, [conv, mentorA])).id;
  await c.query(`insert into learning_members (pod_id, user_id, role) values ($1, $2, 'mentor'), ($1, $3, 'learner')`, [pod, mentorA, learner]);

  // ---- curriculum is there
  await as(learner);
  const list = (await one('select my_tracks() j')).j;
  const ids = list.map((t) => t.id);
  ok('seeded tracks include React, Java, C++, Python and DSA', ['js_react', 'java', 'cpp', 'python', 'dsa'].every((t) => ids.includes(t)));
  ok('every track has 8 to 14 steps', list.every((t) => t.steps >= 8 && t.steps <= 14));
  ok('nothing is enrolled yet', list.every((t) => !t.enrolled && t.done === 0));
  ok('every step links to a free resource', (await detail('js_react')).steps.every((s) => /^https:\/\//.test(s.resource_url) && s.resource_source));

  // ---- enroll + progress
  ok('cannot mark a step done before enrolling', /Start the track first/.test((await rejects('select complete_step($1)', [await stepId('js_react', 'learn')])) ?? ''));
  await c.query(`select enroll_track('js_react')`);
  await c.query(`select enroll_track('js_react')`);
  ok('enrolling twice is harmless', (await one('select count(*)::int n from track_enrollments where user_id = $1', [learner])).n === 1);
  ok('unknown track is rejected', /Track not found/.test((await rejects(`select enroll_track('nope')`)) ?? ''));
  const l1 = await stepId('js_react', 'learn', 0);
  await c.query('select complete_step($1)', [l1]);
  await c.query('select complete_step($1)', [l1]);
  let mine = (await one('select my_tracks() j')).j.find((t) => t.id === 'js_react');
  ok('completing a learn step counts once', mine.done === 1 && mine.enrolled);
  ok('track detail shows the step as done', (await detail('js_react')).steps.find((s) => s.id === l1).status === 'done');
  const task = await stepId('js_react', 'task', 0);
  ok('task steps cannot be ticked off without review', /Submit your work/.test((await rejects('select complete_step($1)', [task])) ?? ''));
  ok('learn steps cannot be submitted', /marked done/.test((await rejects(`select submit_step($1, 'https://github.com/x/y')`, [l1])) ?? ''));
  ok('submission needs a real link', /Paste a link/.test((await rejects(`select submit_step($1, 'not a link')`, [task])) ?? ''));
  ok('javascript: links are refused', /Paste a link/.test((await rejects(`select submit_step($1, 'javascript:alert(1)')`, [task])) ?? ''));

  // ---- routing: pod mentor first
  const sub = (await one(`select submit_step($1, 'https://github.com/learner/filter-list') j`, [task])).j;
  ok('submission is assigned a reviewer', sub.reviewer_assigned === true);
  await owner();
  const row = await one('select * from step_progress where id = $1', [sub.progress_id]);
  ok('React task goes to the mentor of the member\'s public React Pod', row.reviewer_id === mentorA && row.status === 'submitted');
  ok('the reviewer is notified', (await one(`select count(*)::int n from notifications where user_id = $1 and text like '%submitted%'`, [mentorA])).n === 1);
  await as(learner);
  ok('cannot resubmit while under review', /Already submitted/.test((await rejects(`select submit_step($1, 'https://github.com/learner/again')`, [task])) ?? ''));

  // ---- no self-approval, no bystanders
  ok('a member cannot approve their own work', /own work/.test((await rejects('select review_step($1, true, null)', [sub.progress_id])) ?? ''));
  ok('the queue never lists your own work', (await one('select mentor_review_queue() j')).j.length === 0);
  await as(outsider);
  ok('someone else cannot review it', /isn't assigned/.test((await rejects('select review_step($1, true, null)', [sub.progress_id])) ?? ''));
  ok('an outsider cannot see the submission (RLS)', (await q('select 1 from step_progress where id = $1', [sub.progress_id])).length === 0);
  ok('an outsider cannot see another member\'s enrollment (RLS)', (await q('select 1 from track_enrollments where user_id = $1', [learner])).length === 0);
  ok('clients cannot write progress directly', !!(await rejects(`insert into step_progress (user_id, step_id, status) values ($1, $2, 'approved')`, [outsider, task])));
  ok('clients cannot edit the curriculum', !!(await rejects(`update track_steps set title = 'x'`)));
  ok('clients cannot call the reviewer picker', !!(await rejects(`select _pick_reviewer($1, 'js_react')`, [learner])));

  // ---- review: changes requested, resubmit, approve
  await as(mentorA);
  const queue = (await one('select mentor_review_queue() j')).j;
  ok('mentor sees it in the review queue', queue.length === 1 && queue[0].progress_id === sub.progress_id && queue[0].member.id === learner);
  ok('mentor can read the submission (RLS)', (await q('select 1 from step_progress where id = $1', [sub.progress_id])).length === 1);
  ok('rejecting needs feedback', /what to change/.test((await rejects('select review_step($1, false, $2)', [sub.progress_id, ''])) ?? ''));
  await c.query('select review_step($1, false, $2)', [sub.progress_id, 'Add the checkbox filter and push the code.']);
  await as(learner);
  let st = (await detail('js_react')).steps.find((s) => s.id === task);
  ok('learner sees changes requested with feedback and the reviewer', st.status === 'changes_requested' && /checkbox/.test(st.feedback) && st.reviewer.id === mentorA);
  await c.query(`select submit_step($1, 'https://github.com/learner/filter-list-v2')`, [task]);
  await as(mentorA);
  await c.query('select review_step($1, true, $2)', [sub.progress_id, 'Great work.']);
  ok('a decided review cannot be decided twice', /already reviewed/.test((await rejects('select review_step($1, false, $2)', [sub.progress_id, 'Changed my mind'])) ?? ''));
  await owner();
  const repRows = await q(`select points from rep_events where user_id = $1 and action = 'Career track step approved'`, [learner]);
  ok('approval pays Rep exactly once', repRows.length === 1 && repRows[0].points === 10);
  await as(learner);
  st = (await detail('js_react')).steps.find((s) => s.id === task);
  ok('approved step shows approved with the mentor\'s feedback', st.status === 'approved' && st.feedback === 'Great work.');
  ok('approved work cannot be resubmitted', /already approved/.test((await rejects(`select submit_step($1, 'https://github.com/learner/x')`, [task])) ?? ''));

  // ---- fallback routing for topics without a Pod
  await as(learner2);
  await c.query(`select enroll_track('python')`);
  const pyTask = await stepId('python', 'task', 0);
  const sub2 = (await one(`select submit_step($1, 'https://gist.github.com/l2/abc') j`, [pyTask])).j;
  await owner();
  const row2 = await one('select reviewer_id from step_progress where id = $1', [sub2.progress_id]);
  ok('without a Pod the work goes to an eligible mentor or admin, never the submitter',
    row2.reviewer_id !== null && row2.reviewer_id !== learner2);
  await as(learner2);
  ok('another member does not see a mentor review queue', (await one('select mentor_review_queue() j')).j.length === 0);

  // ---- finishing a track pays the bonus once
  await as(learner2);
  await c.query(`select enroll_track('dsa')`);
  await owner();
  await c.query(
    `insert into step_progress (user_id, step_id, status) select $1, id, 'done' from track_steps where track_id = 'dsa' and kind = 'learn'`,
    [learner2],
  );
  await c.query(
    `insert into step_progress (user_id, step_id, status, rep_awarded) select $1, id, 'approved', true from track_steps where track_id = 'dsa' and kind <> 'learn'`,
    [learner2],
  );
  await as(learner2);
  await c.query('select complete_step($1)', [(await one(`select id from track_steps where track_id = 'dsa' and kind = 'learn' limit 1`)).id]);
  await c.query('select complete_step($1)', [(await one(`select id from track_steps where track_id = 'dsa' and kind = 'learn' limit 1`)).id]);
  const done = (await one('select my_tracks() j')).j.find((t) => t.id === 'dsa');
  ok('finished track is marked completed', done.completed && done.done === done.steps);
  await owner();
  ok('track completion bonus is paid once', (await one(`select count(*)::int n from rep_events where user_id = $1 and action = 'Finished a career track'`, [learner2])).n === 1);
} catch (e) {
  failed++;
  console.error('  ✗ crashed:', e.message);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} tracks check(s) failed.` : '\nAll tracks checks passed.');
process.exit(failed ? 1 : 0);
