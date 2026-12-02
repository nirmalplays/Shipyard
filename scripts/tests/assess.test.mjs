// Assessments, topic Pods and admin media (0030). Throwaway users in a transaction that is always rolled back.
// Usage: node scripts/tests/assess.test.mjs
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
const svc = async () => {
  await c.query('reset role');
  await c.query('set local role service_role');
};
const user = async (name, extra = {}) => {
  const id = crypto.randomUUID();
  await owner();
  await c.query(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [id, `asx_${id.slice(0, 8)}@example.com`]);
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
     values ($1, 'asx_' || substr(replace($1,'-',''),1,10), $2, '{React}', 'beginner', 'job', 'Chennai', '', now() - interval '5 days')`,
    [id, name],
  );
  if (extra.admin) await c.query('update profiles set is_admin = true where id = $1', [id]);
  return id;
};

try {
  await c.query('begin');
  const admin = await user('Asx Admin', { admin: true });
  const m1 = await user('Asx One');
  const m2 = await user('Asx Two');

  // ---- topic catalogue
  const n = await one(`select count(*)::int n from skill_topics where id in ('c_lang','cpp','websockets','web3','html','css','api_design','typescript')`);
  ok('catalogue has C, C++, WebSockets, Web3, HTML, CSS, APIs, TypeScript', n.n === 8);

  // ---- service-only RPCs
  await as(m1);
  ok('members cannot call assess_begin', /permission denied/.test((await rejects(`select assess_begin($1, 'skill', '{cpp}')`, [m1])) ?? ''));
  ok('members cannot read sessions', (await q(`select * from assess_sessions`)).length === 0);
  await svc();
  const b = (await one(`select assess_begin($1, 'skill', '{cpp,websockets}') r`, [m1])).r;
  ok('begin returns topic names', b.topics?.length === 2 && b.topics.some((t) => t.name === 'C++'));
  ok('begin rejects 4 topics', /one to three/.test((await rejects(`select assess_begin($1, 'skill', '{cpp,c_lang,go,rust}')`, [m1])) ?? ''));
  ok('begin rejects unknown topics', /Unknown topic/.test((await rejects(`select assess_begin($1, 'skill', '{nope}')`, [m1])) ?? ''));
  const qs = [
    ...Array.from({ length: 5 }, (_, i) => ({
      id: 'm' + i, type: 'mcq', topic: 'cpp', difficulty: 'hard', prompt: `Q${i} ${crypto.randomUUID()}`, code: '',
      options: ['a', 'b', 'c', 'd'], answer: 1, explanation: 'x', points: 1, origin: 'ai',
    })),
    { id: 's1', type: 'short', topic: 'websockets', difficulty: 'hard', prompt: 'Why?', code: '', rubric: ['r'], model_answer: 'secret model', explanation: '', points: 2 },
  ];
  const t = (await one(`select assess_store($1, 'skill', '{cpp,websockets}', $2::jsonb, 'ai', 2400) r`, [m1, JSON.stringify(qs)])).r;
  ok('stored test has 6 questions', t.questions.length === 6);
  ok('client copy hides answers, rubrics and model answers', !/"answer"|secret model|"rubric"/.test(JSON.stringify(t.questions)));
  ok('AI multiple choice goes into the pool', (await one(`select count(*)::int n from assess_pool where item->>'prompt' like 'Q0 %'`)).n === 1);
  const again = (await one(`select assess_begin($1, 'skill', '{cpp}') r`, [m1])).r;
  ok('an open test resumes', again.resume?.session_id === t.session_id);
  const bank = (await one(`select assess_bank($1, '{cpp}', 3) r`, [m2])).r;
  ok('bank serves pool questions with answers (service side)', bank.length >= 1 && bank[0].answer !== undefined);

  // ---- finish a Skill Check: level, strengths, Pod seats
  const fin = (await one(`select assess_finish($1, $2, '{}'::jsonb, '{"pct":72}'::jsonb, 72, 'Shipper', '{cpp}', '{websockets}') r`, [m1, t.session_id])).r;
  ok('finish seats the member in a Pod per topic', fin.pods.length === 2);
  const prof = await one(`select skill_level, strengths, weak_topics, last_skill_check from profiles where id = $1`, [m1]);
  ok('profile gets level, strengths and weak topics', prof.skill_level === 'Shipper' && prof.strengths.includes('cpp') && prof.weak_topics.includes('websockets') && !!prof.last_skill_check);
  ok('cannot submit twice', /already submitted/.test((await rejects(`select assess_finish($1, $2, '{}'::jsonb, '{}'::jsonb, 1, 'Explorer', '{}', '{}')`, [m1, t.session_id])) ?? ''));
  ok('Skill Check cooldown is 14 days', /retake the Skill Check/.test((await rejects(`select assess_begin($1, 'skill', '{cpp}')`, [m1])) ?? ''));
  ok('practice stays open', !!(await one(`select assess_begin($1, 'practice', '{cpp}') r`, [m1])).r.topics);
  await as(m1);
  const mine = (await one(`select my_assessments() r`)).r;
  ok('member sees their history', mine.length === 1 && Number(mine[0].score) === 72);
  const rev = (await one(`select my_assessment($1) r`, [t.session_id])).r;
  ok('after submit the review includes answers', rev.finished && rev.questions[0].answer === 1);

  // ---- topic Pods: random seat, 50 active cap
  await owner();
  const pod = (await one(`select l.id from learning_members m join learning_pods l on l.id = m.pod_id where m.user_id = $1 and l.topic = 'cpp'`, [m1])).id;
  ok('new topic Pods hold 150', (await one(`select max_learners from learning_pods where id = $1`, [pod])).max_learners === 150);
  await as(m2);
  const j = (await one(`select join_learning('cpp', null) r`)).r;
  ok('second member joins the same C++ Pod (room left)', j.pod_id === pod);
  const j2 = (await one(`select join_learning('cpp', null) r`)).r;
  ok('joining again keeps the same seat', j2.pod_id === pod);
  const fill = [];
  for (let i = 0; i < 49; i++) fill.push(await user('Asx Fill ' + i));
  await owner();
  for (const id of [...fill, m1, m2]) {
    await c.query(`insert into learning_members (pod_id, user_id, role) values ($1, $2, 'learner') on conflict do nothing`, [pod, id]);
    await c.query(`insert into presence (user_id, last_seen_at) values ($1, now()) on conflict (user_id) do update set last_seen_at = now()`, [id]);
  }
  ok('Pod counts 50+ active learners', (await one(`select _pod_active($1) n`, [pod])).n >= 50);
  const late = await user('Asx Late');
  await as(late);
  const j3 = (await one(`select join_learning('cpp', null) r`)).r;
  ok('a full Pod sends newcomers to another Pod', !!j3.pod_id && j3.pod_id !== pod);
  const late2 = await user('Asx Late Two');
  await as(late2);
  const j4 = (await one(`select join_learning(null, $1) r`, [pod])).r;
  ok('asking for a full Pod by id seats you elsewhere', j4.moved === true && j4.pod_id !== pod);
  await owner();
  await c.query(`update presence set last_seen_at = now() - interval '30 days' where user_id = any($1)`, [fill.slice(0, 20)]);
  ok('inactive members free active seats', (await one(`select _pod_active($1) n`, [pod])).n < 50);
  await c.query(`update presence set last_seen_at = now() - interval '60 days' where user_id = $1`, [fill[0]]);
  const job = (await one(`select topic_pods_job() r`)).r;
  ok('nightly job frees long-inactive seats', job.freed >= 1);
  ok('freed member is out of the Pod', !(await one(`select 1 x from learning_members where pod_id = $1 and user_id = $2`, [pod, fill[0]])));

  // ---- admin media
  await as(admin);
  const media = JSON.stringify([{ kind: 'image', path: `${admin}/posts/a.jpg` }]);
  const nn = (await one(`select admin_notify('user', $1, 'Hello with a photo', null, $2::jsonb) n`, [m2, media])).n;
  ok('admin notification with a photo', nn === 1);
  await owner();
  ok('notification stores media', (await one(`select media from notifications where user_id = $1 and text = 'Hello with a photo'`, [m2])).media[0].kind === 'image');
  await as(admin);
  ok('media from someone else is rejected', /own account/.test((await rejects(`select admin_notify('user', $1, 'Hello again', null, $2::jsonb)`, [m2, JSON.stringify([{ kind: 'image', path: `${m1}/x.jpg` }])])) ?? ''));
  ok('one video only', /One video/.test((await rejects(`select admin_notify('everyone', null, 'Two vids', null, $1::jsonb)`, [JSON.stringify([{ kind: 'video', path: `${admin}/a.mp4` }, { kind: 'image', path: `${admin}/b.jpg` }])])) ?? ''));
  const pid = (await one(`select admin_announce('announcement', 'Big launch day', 'Details', null, false, $1::jsonb) id`, [media])).id;
  await owner();
  ok('announcement post carries the media', (await one(`select media from posts where id = $1`, [pid])).media.length === 1);
  await as(m1);
  ok('members cannot send notifications', /Admins only/.test((await rejects(`select admin_notify('everyone', null, 'spam spam', null, null)`)) ?? ''));
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exitCode = failed ? 1 : 0;
