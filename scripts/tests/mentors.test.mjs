// Pod mentors (0099) + Skill Check pull (0100). One transaction on the live DB, rolled back.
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
const cert = async (uid, topic, pct) => { await asOwner(); await c.query(`insert into skill_certs (user_id, topic, pct, best_pct) values ($1, $2, $3, $3) on conflict (user_id, topic) do update set pct = excluded.pct, best_pct = greatest(skill_certs.best_pct, excluded.pct), taken_at = now()`, [uid, topic, pct]); };
const mentorOf = async (pod) => (await one(`select mentor_id, mentor_acting from learning_pods where id = $1`, [pod]));
try {
  await c.query('begin');
  const [a, b, d, e] = [await newUser('Asha'), await newUser('Bala'), await newUser('Devi'), await newUser('Esha')];
  // a fresh learning Pod for a topic with a bank
  const pod = (await one(`select public._open_learning_pod('sql') id`)).id;
  await c.query(`select public._staff($1, $2, 'learner')`, [pod, a]);
  let m = await mentorOf(pod);
  ok('first member becomes acting mentor (no zero-mentor Pods)', m.mentor_id === a && m.mentor_acting === true);
  await c.query(`select public._staff($1, $2, 'learner')`, [pod, b]);
  await c.query(`select public._staff($1, $2, 'learner')`, [pod, d]);
  await c.query(`select public._staff($1, $2, 'learner')`, [pod, e]);
  // first certificate: reward + offer to the top scorer
  const before = await one(`select rep, streak_freezes from profiles where id = $1`, [b]);
  await cert(b, 'sql', 82);
  const after = await one(`select rep, streak_freezes from profiles where id = $1`, [b]);
  ok('first certificate: +100 Rep and a streak freeze', after.rep === before.rep + 100 && after.streak_freezes === before.streak_freezes + 1);
  ok('first certificate: Verified badge', !!(await one(`select 1 x from user_badges where user_id = $1 and badge_id = 'verified_skill'`, [b])));
  ok('verified shout-out win (no % by default)', !!(await one(`select 1 x from wins where user_id = $1 and text = 'Got verified in SQL and databases on the Skill Check.'`, [b])));
  ok('top certified member gets the mentor offer', !!(await one(`select 1 x from pod_mentor_offers where pod_id = $1 and user_id = $2 and status = 'pending'`, [pod, b])));
  // someone else certifies higher while b's offer is pending: b keeps the pending offer (one at a time)
  await cert(d, 'sql', 95);
  await asUser(b);
  const offers = (await one(`select my_mentor_offers() o`)).o;
  ok('offer shows in my_mentor_offers', offers.length === 1 && offers[0].pod_id === pod);
  await c.query(`select respond_mentor_offer($1, false)`, [pod]);
  await asOwner();
  ok('decline passes the offer to the next best (Devi 95)', !!(await one(`select 1 x from pod_mentor_offers where pod_id = $1 and user_id = $2 and status = 'pending'`, [pod, d])));
  await asUser(d);
  await c.query(`select respond_mentor_offer($1, true)`, [pod]);
  await asOwner();
  m = await mentorOf(pod);
  const aRole = (await one(`select role from learning_members where pod_id = $1 and user_id = $2`, [pod, a])).role;
  ok('accept moves the seat; acting mentor steps down to learner', m.mentor_id === d && !m.mentor_acting && aRole === 'learner');
  // declined members are re-offered only with a better score; certified mentor challenged only at +5
  await cert(e, 'sql', 97);
  ok('certified mentor not challenged by +2', !(await one(`select 1 x from pod_mentor_offers where pod_id = $1 and user_id = $2`, [pod, e])));
  await cert(e, 'sql', 100);
  ok('challenged at +5 or more', !!(await one(`select 1 x from pod_mentor_offers where pod_id = $1 and user_id = $2 and status = 'pending'`, [pod, e])));
  // verified Pod: 3 of 4 certified
  ok('half verified -> Verified Pod', !!(await one(`select verified_at from learning_pods where id = $1`, [pod])).verified_at);
  // mentor leaves -> never zero
  await c.query(`delete from learning_members where pod_id = $1 and user_id = $2`, [pod, d]);
  m = await mentorOf(pod);
  ok('mentor leaves -> someone else takes the seat', !!m.mentor_id && m.mentor_id !== d);
  // score privacy
  await asUser(a);
  const vs = (await one(`select verified_skills($1) v`, [e])).v;
  ok('verified skills hide % by default', vs.length === 1 && vs[0].pct === null);
  ok('raw certificate rows of others are hidden', (await one(`select count(*)::int n from skill_certs where user_id = $1`, [e])).n === 0);
  await asOwner();
  await c.query(`update profiles set show_cert_scores = true where id = $1`, [e]);
  await asUser(a);
  ok('shown when the member chooses to', (await one(`select verified_skills($1) v`, [e])).v[0].pct === 100);
  const lb = (await one(`select pod_leaderboard($1) l`, [pod])).l;
  ok('Pod leaderboard lists verified members, best first', lb.length === 2 && lb[0].id === e && lb[0].pct === 100 && lb[1].id === b && lb[1].pct === null);
  // fit needs a certificate
  await asOwner();
  const opp = (await one(`insert into opportunities (type, title, org_name, description, skills, poster_id, status) values ('internship','SQL intern','Acme','x', '{SQL}', $1, 'open') returning id`, [b])).id;
  const z = await newUser('Zara', '{SQL}');
  await asUser(z);
  const f0 = (await one(`select opportunity_fit($1) f`, [opp])).f;
  ok('fit is unknown without a certificate (estimate kept)', f0.score === null && f0.verified === false && f0.estimate === 60);
  await asUser(e);
  ok('fit is real with one', (await one(`select opportunity_fit($1) f`, [opp])).f.score === 100);
  // classes: study Pod captain schedules, members propose, chat votes
  await asOwner();
  const conv = (await one(`insert into conversations (kind, title) values ('pod', 'Test Pod') returning id`)).id;
  await c.query(`insert into conversation_members (conversation_id, user_id, role) values ($1, $2, 'captain'), ($1, $3, 'member'), ($1, $4, 'member'), ($1, $5, 'member')`, [conv, a, b, d, e]);
  await asUser(a);
  ok('captain has direct rights', (await one(`select class_rights($1) r`, [conv])).r === 'direct');
  const cls = (await one(`select schedule_chat_class($1, 'SQL joins live', now() + interval '2 days', 45) id`, [conv])).id;
  ok('captain schedules a peer class', (await one(`select peer from classes where id = $1`, [cls])).peer === true);
  await asUser(b);
  ok('quiet member cannot propose', (await one(`select class_rights($1) r`, [conv])).r === null);
  ok('member cannot schedule directly', !!(await err(`select schedule_chat_class($1, 'Nope', now() + interval '2 days', 45)`, [conv])));
  await asOwner();
  for (let i = 0; i < 3; i++) await c.query(`insert into messages (id, conversation_id, sender_id, body) values ($1, $2, $3, 'hi')`, ['m_t' + i + Date.now(), conv, b]);
  await asUser(b);
  ok('active member can propose', (await one(`select class_rights($1) r`, [conv])).r === 'propose');
  const pid = (await one(`select propose_class($1, 'Window functions', now() + interval '3 days', 60) id`, [conv])).id;
  await asOwner();
  const msg = (await one(`select message_id from class_proposals where id = $1`, [pid])).message_id;
  await asUser(d); await c.query(`select vote_poll($1, 0)`, [msg]);
  await asUser(e); await c.query(`select vote_poll($1, 0)`, [msg]);
  await asOwner();
  await c.query(`update class_proposals set closes_at = now() - interval '1 minute' where id = $1`, [pid]);
  await c.query(`select public._close_class_proposals()`);
  const pr = await one(`select status, class_id from class_proposals where id = $1`, [pid]);
  ok('3 yes votes -> peer class scheduled, voters RSVPed', pr.status === 'passed' && (await one(`select count(*)::int n from class_rsvps where class_id = $1`, [pr.class_id])).n === 3);
  const outsider = await newUser('Out');
  await asUser(outsider);
  ok('study Pod classes are hidden from outsiders', (await one(`select count(*)::int n from classes where conversation_id = $1`, [conv])).n === 0);
  // ranking ignores peer classes
  await asOwner();
  await c.query(`update classes set starts_at = now() - interval '2 hours' where id = $1`, [cls]);
  await c.query(`insert into class_rsvps (class_id, user_id) values ($1, $2) on conflict do nothing`, [cls, b]);
  await asUser(b);
  await c.query(`select rate_mentor('class', $1, 2)`, [cls]);
  const s = (await one(`select mentor_rating_summary($1) s`, [a])).s;
  ok('peer class rating is kept out of the mentor ranking', Number(s.count) === 0);
  // groups: no Rep gate
  await asOwner();
  await c.query(`update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where id::text = $1`, [a]);
} catch (x) {
  failed++;
  console.error(x);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `${failed} mentor check(s) failed.` : 'All mentor checks passed.');
process.exit(failed ? 1 : 0);
