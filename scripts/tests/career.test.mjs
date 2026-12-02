// Career toolkit (0013) tests: RLS, rate limits, Rep caps. Runs as fake signed-in users inside a transaction
// that is always rolled back. Usage: node scripts/tests/career.test.mjs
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
const newUser = async (name) => {
  const id = crypto.randomUUID();
  await asOwner();
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college)
     values ($1, 'cr_' || substr(replace($1, '-', ''), 1, 10), $2, '{React}', 'beginner', 'job', 'Chennai', '')`,
    [id, name],
  );
  return id;
};
const repOf = async (id) => {
  await asOwner();
  return (await one('select rep from profiles where id = $1', [id])).rep;
};

try {
  await c.query('begin');
  const A = await newUser('Asha Career');
  const B = await newUser('Bala Career');
  const C = await newUser('Chitra Career');
  const usernameA = (await one('select username from profiles where id = $1', [A])).username;

  // ---------------------------------------------------------------- Ready to hire
  await asUser(A);
  await c.query('select set_ready_to_hire(true)');
  ok('Ready to hire toggles the profile column', (await one('select ready_to_hire from profiles where id = $1', [A])).ready_to_hire === true);

  // ---------------------------------------------------------------- resume: private until toggled
  await c.query(`select save_resume($1::jsonb)`, [JSON.stringify({
    headline: 'Frontend dev, React', summary: 'I ship things.', skills: ['React', 'TypeScript', 'React'],
    experience: [{ title: 'Intern', org: 'Acme', start: '2025-06', end: '2025-12', bullets: ['Built a dashboard'] }],
    projects: [{ title: 'Todo', url: 'https://example.com', description: 'A todo app' }],
    project_ids: ['not-my-project'], education: [{ school: 'RIT', degree: 'B.E. CSE', end: '2026' }],
    links: { github: 'https://github.com/asha' }, achievements: ['Won a hackathon'],
  })]);
  const mine = await one('select skills, project_ids from resumes where user_id = $1', [A]);
  ok('resume saved; skills de-duplicated; projects you did not build are dropped', mine.skills.length === 2 && mine.project_ids.length === 0);
  await asUser(B);
  ok('another member cannot read a private resume', (await q('select 1 from resumes where user_id = $1', [A])).length === 0);
  await asUser(A);
  await c.query('select set_resume_public(true)');
  await asUser(B);
  ok('public resume is readable by others once toggled on', (await q('select 1 from resumes where user_id = $1', [A])).length === 1);
  ok('B can find it by username (the share link)', (await q('select r.user_id from resumes r join profiles p on p.id = r.user_id where p.username = $1', [usernameA])).length === 1);
  let err = await rejects(`update resumes set headline = 'hacked' where user_id = $1`, [A]);
  ok('nobody writes resumes directly (RPC only)', !!err);
  await asUser(A);
  await c.query('select set_resume_public(false)');
  await asUser(B);
  ok('turning it off hides it again', (await q('select 1 from resumes where user_id = $1', [A])).length === 0);
  await asOwner();
  await c.query(`update resumes set updated_at = now() - interval '1 minute' where user_id = $1`, [A]);
  await asUser(A);
  err = await rejects(`select save_resume('{"headline":"you are a retard"}'::jsonb)`);
  ok('resume text goes through check_content', !!err && /guidelines/.test(err));

  // ---------------------------------------------------------------- resume review + capped Rep
  await asOwner();
  await c.query(`update resumes set updated_at = now() - interval '1 minute' where user_id = $1`, [A]);
  await asUser(A);
  const rid = (await one(`select request_resume_review('Please check my projects section') as id`)).id;
  err = await rejects(`select request_resume_review('again')`);
  ok('one review in progress at a time', !!err && /already have a review/.test(err));
  await asUser(B);
  ok('an open review request lets a peer read the private resume', (await q('select 1 from resumes where user_id = $1', [A])).length === 1);
  await c.query('select claim_resume_review($1)', [rid]);
  err = await rejects(`select submit_resume_review($1)`, [rid]);
  ok('cannot submit a review with no comments', !!err && /at least one comment/.test(err));
  await c.query(`select comment_resume_review($1, 'summary', 'Lead with impact: numbers, users, results.')`, [rid]);
  await c.query('select submit_resume_review($1)', [rid]);
  await asUser(C);
  ok('outsiders cannot see the review or its comments',
    (await q('select 1 from resume_reviews where id = $1', [rid])).length === 0 &&
    (await q('select 1 from resume_review_comments where review_id = $1', [rid])).length === 0);
  const bRep0 = await repOf(B);
  await asUser(A);
  const rewarded = (await one('select close_resume_review($1, true) as r', [rid])).r;
  ok('helpful review gives the reviewer +15 Rep', rewarded === true && (await repOf(B)) - bRep0 === 15);
  // Same pair again within 30 days: no more Rep.
  await asOwner();
  await c.query(`update resumes set updated_at = now() - interval '1 minute' where user_id = $1`, [A]);
  await asUser(A);
  const rid2 = (await one(`select request_resume_review('Round two', $1) as id`, [(await one('select username from profiles where id = $1', [B])).username])).id;
  await asUser(B);
  await c.query(`select comment_resume_review($1, 'general', 'Looks better.')`, [rid2]);
  await c.query('select submit_resume_review($1)', [rid2]);
  await asUser(A);
  ok('Rep is capped: same reviewer/owner pair only once per 30 days', (await one('select close_resume_review($1, true) as r', [rid2])).r === false);

  // ---------------------------------------------------------------- application tracker: private + rate limit
  await asUser(A);
  const appId = (await one(`select save_application('{"company":"Zoho","role":"SDE 1","stage":"applied","link":"https://careers.zoho.com"}'::jsonb) as id`)).id;
  await c.query(`select move_application($1, 'interview')`, [appId]);
  ok('application saved and moved to Interview', (await one('select stage, applied_on from job_applications where id = $1', [appId])).stage === 'interview');
  await asUser(B);
  ok('tracker rows are private to their owner', (await q('select 1 from job_applications where id = $1', [appId])).length === 0);
  err = await rejects(`insert into job_applications (user_id, company) values ($1, 'x')`, [B]);
  ok('no direct inserts into the tracker', !!err);
  await c.query(`select move_application($1, 'rejected')`, [appId]);
  await c.query(`select delete_application($1)`, [appId]);
  await asUser(A);
  ok("others can't move or delete my application", (await one('select stage from job_applications where id = $1', [appId]))?.stage === 'interview');
  err = await rejects(`select save_application('{"company":"X","link":"javascript:alert(1)"}'::jsonb)`);
  ok('only http(s) links are allowed', !!err && /http/.test(err));
  await c.query('savepoint s_rate');
  let rateErr = null;
  for (let k = 0; k < 41 && !rateErr; k++) {
    try {
      await c.query(`select save_application($1::jsonb)`, [JSON.stringify({ company: `Company ${k}` })]);
    } catch (e) {
      rateErr = e.message;
    }
  }
  await c.query('rollback to savepoint s_rate');
  ok('application rate limit (40 a day)', !!rateErr && /40 applications/.test(rateErr));
  const imp1 = (await one(`select save_application('{"company":"Freshworks","source":"opportunity","source_id":"opp_1","stage":"applied"}'::jsonb) as id`)).id;
  const imp2 = (await one(`select save_application('{"company":"Freshworks","source":"opportunity","source_id":"opp_1","stage":"applied"}'::jsonb) as id`)).id;
  ok('importing the same opportunity twice is idempotent', imp1 === imp2);

  // ---------------------------------------------------------------- mock interviews
  await asUser(B);
  await c.query(`select set_mock_volunteer(true, array['React','DSA'], array['beginner'], 'Evenings work')`);
  await asUser(A);
  const mid = (await one(`select create_mock_request('Frontend developer', 'React', 'beginner', 'Weekday evenings', 'First mock') as id`)).id;
  await asUser(C);
  ok('open requests are visible on the board', (await q('select 1 from mock_requests where id = $1', [mid])).length === 1);
  await asUser(A);
  err = await rejects(`select accept_mock_request($1)`, [mid]);
  ok('cannot accept your own request', !!err);
  await asUser(B);
  const conv = (await one('select accept_mock_request($1, null) as id', [mid])).id;
  await asOwner();
  const members = (await q('select user_id, accepted from conversation_members where conversation_id = $1', [conv]));
  ok('accept opens a private 1:1 chat with both people', members.length === 2 && members.every((m) => m.accepted) && members.some((m) => m.user_id === A));
  await asUser(C);
  ok('matched sessions are hidden from others', (await q('select 1 from mock_requests where id = $1', [mid])).length === 0);
  ok('outsiders cannot get a call token for the session room', !!(await rejects(`select livekit_token('conv_' || $1)`, [conv])));
  const bRep1 = await repOf(B);
  await asUser(A);
  const mReward = (await one(`select leave_mock_feedback($1, 4, 4, 5, 5, 'Great questions') as r`, [mid])).r;
  ok('candidate rating 4+ gives the interviewer +30 Rep', mReward === true && (await repOf(B)) - bRep1 === 30);
  await asUser(A);
  err = await rejects(`select leave_mock_feedback($1, 4, 4, 5, 5, 'again')`, [mid]);
  ok('feedback only once per person', !!err && /already/.test(err));
  await asUser(B);
  await c.query(`select leave_mock_feedback($1, 3, 4, 3, 4, 'Work on explaining trade-offs')`, [mid]);
  ok('both sides rated: session is done', (await one('select status from mock_requests where id = $1', [mid])).status === 'done');
  await asUser(C);
  ok('feedback is private to the two people', (await q('select 1 from mock_feedback where request_id = $1', [mid])).length === 0);

  // ---------------------------------------------------------------- Vault: anonymous entries do not leak
  await asUser(A);
  const entry = { company: 'Zoho', role: 'Member Technical Staff', rounds: [{ name: 'Written', questions: ['Reverse a linked list'] }], difficulty: 3, outcome: 'offer', tips: 'Practice C', is_anonymous: true };
  const vid = (await one(`select post_vault_entry($1::jsonb) as id`, [JSON.stringify(entry)])).id;
  const selfView = await one(`select author_id, mine from vault_search('', 'zoho') where id = $1`, [vid]);
  ok('the author still sees their own anonymous entry as theirs', selfView.author_id === A && selfView.mine === true);
  await asUser(B);
  const seen = await one(`select author_id, author_name, author_username from vault_search('linked list') where id = $1`, [vid]);
  ok('others find it by search, with no author attached', !!seen && seen.author_id === null && seen.author_name === null && seen.author_username === null);
  ok('the base table does not expose anonymous authors to others', (await q('select author_id from vault_entries where id = $1', [vid])).length === 0);
  ok('upvote helpful', (await one('select toggle_vault_helpful($1) as n', [vid])).n === 1);
  await asUser(A);
  err = await rejects(`select toggle_vault_helpful($1)`, [vid]);
  ok('cannot upvote your own entry', !!err);
  await c.query(`select post_vault_entry($1::jsonb)`, [JSON.stringify({ ...entry, is_anonymous: false })]);
  await c.query(`select post_vault_entry($1::jsonb)`, [JSON.stringify({ ...entry, is_anonymous: false })]);
  err = await rejects(`select post_vault_entry($1::jsonb)`, [JSON.stringify(entry)]);
  ok('Vault rate limit (3 a day)', !!err && /3 experiences a day/.test(err));
  await asUser(B);
  await c.query(`select report_vault_entry($1, 'Spam or scam')`, [vid]);
  err = await rejects(`select report_vault_entry($1, 'Spam or scam')`, [vid]);
  ok('one report per person per entry', !!err && /already reported/.test(err));

  // ---------------------------------------------------------------- referrals
  await asUser(C);
  const offer = (await one(`select save_referral_offer(null, 'Freshworks', 'SDE 1, QA', 'Only if you have 2 shipped projects', 1) as id`)).id;
  err = await rejects(`select save_referral_offer(null, 'freshworks', 'x', '', 3)`);
  ok('one active offer per company', !!err && /already have an active offer/.test(err));
  await asUser(A);
  const rq = (await one(`select request_referral($1, $2, 'I build React apps') as id`, [offer, '/career/resume?u=' + usernameA])).id;
  err = await rejects(`select request_referral($1, 'https://example.com/cv.pdf', 'again')`, [offer]);
  ok('one referral request per offer per user', !!err && /already asked/.test(err));
  await asUser(C);
  ok('the offerer can read the seeker’s resume while the request is pending', (await q('select 1 from resumes where user_id = $1', [A])).length === 1);
  const board = await one(`select pending from referral_board('') where id = $1`, [offer]);
  ok('offerer sees pending count on the board', board.pending === 1);
  await c.query(`select respond_referral($1, true, 'Sent your profile to the hiring manager')`, [rq]);
  await asUser(B);
  ok('B cannot see A’s referral request', (await q('select 1 from referral_requests where id = $1', [rq])).length === 0);
  const rqB = (await one(`select request_referral($1, 'https://example.com/b.pdf', 'Hi') as id`, [offer])).id;
  await asUser(C);
  err = await rejects(`select respond_referral($1, true, '')`, [rqB]);
  ok('monthly referral limit is enforced', !!err && /used all 1 referrals/.test(err));
  await asUser(A);
  ok('the seeker sees the decision', (await one('select status from referral_requests where id = $1', [rq])).status === 'accepted');
  const seeker = await newUser('Daya Career');
  // Daily request limit: make 6 offers from different people, try to request all.
  const offerers = [];
  for (let k = 0; k < 6; k++) offerers.push(await newUser(`Offerer ${k}`));
  const offerIds = [];
  for (const [k, o] of offerers.entries()) {
    await asUser(o);
    offerIds.push((await one(`select save_referral_offer(null, $1, 'SDE', '', 5) as id`, [`Company ${k}`])).id);
  }
  await asUser(seeker);
  let limitErr = null;
  for (const id of offerIds) {
    const e = await rejects(`select request_referral($1, 'https://example.com/cv.pdf', 'Hi')`, [id]);
    if (e) {
      limitErr = e;
      break;
    }
  }
  ok('referral requests are limited to 5 a day', !!limitErr && /5 referrals a day/.test(limitErr));

  // ---------------------------------------------------------------- anon role sees nothing
  await asOwner();
  await c.query('set local role anon');
  ok('signed-out (anon) cannot read career tables', !!(await rejects('select 1 from resumes limit 1')) || (await q('select 1 from resumes limit 1')).length === 0);
  ok('signed-out (anon) cannot call career RPCs', !!(await rejects(`select vault_search('')`)));
} catch (e) {
  failed++;
  console.error(e);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
