// Smoke-tests the RPCs and RLS as fake signed-in users inside ONE transaction that is always rolled back.
// Self-contained: every person, group, squad, Thread and post it needs is created inside the transaction
// (the live database has only real members, so nothing here depends on seed data).
// Usage: npm run db:test   (exits 1 if any check fails)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const uid = crypto.randomUUID();
let failed = false;
let passed = 0;
const ok = (label, cond) => {
  if (cond) passed++;
  else failed = true;
  console.log(cond ? '  âœ“' : '  âœ—', label);
};
const tag = crypto.randomBytes(3).toString('hex');
const asUser = async (id) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query('set local role authenticated');
};
const asOwner = () => c.query('reset role');
/** Creates a real-looking (non-seed) member as the database owner. */
const makeUser = async (name, opts = {}) => {
  const id = crypto.randomUUID();
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now() - interval '3 days')`,
    [id, `t${tag}_${name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 10)}`, name, opts.stack ?? '{React}', opts.level ?? 'intermediate',
     opts.goal ?? 'job', opts.city ?? 'Pune', opts.college ?? ''],
  );
  return id;
};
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

try {
  await c.query('begin');
  // ---- fixtures (as the owner) ----
  const u2 = await makeUser('Fixture Two');
  const u3 = await makeUser('Fixture Three');
  const u4 = await makeUser('Fixture Four');
  const u5 = await makeUser('Fixture Five');
  const grp = `tg_${tag}`;
  await c.query(`insert into conversations (id, kind, title, description) values ($1, 'open', 'Test Group', 'fixture')`, [grp]);
  await c.query(`insert into conversation_members (conversation_id, user_id) values ($1, $2)`, [grp, u2]);
  await c.query(`insert into messages (conversation_id, sender_id, type, body, code, lang) values ($1, $2, 'code', 'look', 'let x = 1', 'ts')`, [grp, u2]);
  const squadConv = `ts_${tag}`;
  await c.query(`insert into conversations (id, kind, title) values ($1, 'squad', 'Fixture Squad')`, [squadConv]);
  await c.query(`insert into conversation_members (conversation_id, user_id, role) values ($1, $2, 'captain')`, [squadConv, u2]);
  await c.query(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'squad secret')`, [squadConv, u2]);
  const fixSquad = (await c.query(`insert into squads (name, owner_id, conversation_id) values ('Fixture Squad', $1, $2) returning id`, [u2, squadConv])).rows[0].id;
  await c.query(`insert into squad_members (squad_id, user_id, role_title) values ($1, $2, 'Founder')`, [fixSquad, u2]);
  const opening = (await c.query(`insert into squad_openings (squad_id, role_needed) values ($1, 'Designer') returning id`, [fixSquad])).rows[0].id;
  const thread = (await c.query(`insert into threads (slug, name, description) values ($1, 'Fixture', 'fixture') returning id`, [`T${tag}`])).rows[0].id;
  await c.query(`insert into thread_members (thread_id, user_id) values ($1, $2), ($1, $3)`, [thread, u2, u3]);
  const fixPost = (await c.query(`insert into posts (author_id, body, thread_id, title) values ($1, 'Fixture post about React hooks', $2, 'Hooks') returning id`, [u2, thread])).rows[0].id;
  await c.query(`insert into posts (author_id, body) values ($1, 'Another React post')`, [u3]);

  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college)
     values ($1, 'test_' || substr($1, 1, 8), 'Test User', '{React,Node.js}', 'beginner', 'job', 'Chennai', 'RIT Chennai')`,
    [uid],
  );
  await asUser(uid);

  // ---- placement: a Pod with the real person only (no seed members) ----
  const pod = (await c.query('select place_new_member() as id')).rows[0].id;
  const groups = (await c.query('select c.kind, c.title from conversation_members m join conversations c on c.id = m.conversation_id where m.user_id = $1 order by c.kind', [uid])).rows;
  ok(`placed in ${groups.length} spaces: ${groups.map((g) => g.title).join(' | ')}`, groups.length === 5 && groups.some((g) => g.kind === 'pool') && groups.some((g) => g.kind === 'pod'));
  await asOwner();
  const podMembers = (await c.query('select m.user_id, m.role, p.is_seed from conversation_members m join profiles p on p.id = m.user_id where m.conversation_id = $1', [pod])).rows;
  ok(`pod has ${podMembers.length} real member(s) and no seed members`, podMembers.length >= 1 && podMembers.length <= 12 && podMembers.every((m) => !m.is_seed) && podMembers.some((m) => m.user_id === uid));
  ok('pod has exactly one Captain, a real member', podMembers.filter((m) => m.role === 'captain').length === 1);
  const welcome = (await c.query(`select sender_id from messages where conversation_id = $1 and body like '%Test%' and sender_id not in ('system')`, [pod])).rows;
  ok('welcome comes from the Shipyard bot, not a person', welcome.length === 1 && welcome[0].sender_id === 'bot');
  await asUser(uid);

  await c.query(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'hi all')`, [pod, uid]);
  ok('can send in own pod', true);
  ok('cannot send as someone else', !!(await rejects(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'spoof')`, [pod, u2])));

  await c.query(`select join_group($1)`, [grp]);
  const msg = (await c.query(`select id from messages where conversation_id = $1 and type = 'code' limit 1`, [grp])).rows[0].id;
  await c.query(`select toggle_message_reaction($1, 'ðŸ”¥')`, [msg]);
  const r = (await c.query('select reactions from messages where id = $1', [msg])).rows[0].reactions;
  ok('message reaction toggled on', r['ðŸ”¥'].includes(uid));

  await c.query(`select toggle_post_reaction($1, 'fire')`, [fixPost]);
  const pr = (await c.query('select reactions from posts where id = $1', [fixPost])).rows[0].reactions;
  ok('post reaction', pr.fire.includes(uid));

  const dm = (await c.query(`select open_dm($1) as id`, [u2])).rows[0].id;
  const dm2 = (await c.query(`select open_dm($1) as id`, [u2])).rows[0].id;
  ok('open_dm is idempotent', dm === dm2);
  ok('reads public group messages', !!(await c.query(`select id from messages where conversation_id = $1 limit 1`, [grp])).rows[0]);
  ok('Rookie cannot create a group', !!(await rejects(`select create_group('x', '', '')`)));
  ok('non-member cannot read squad chat', (await c.query(`select count(*)::int n from messages where conversation_id = $1`, [squadConv])).rows[0].n === 0);

  // ---- build module ----
  const sid = (
    await c.query(`select create_squad('Test Squad', 'ðŸ§ª', 'testing things', 'Web app', '{React}',
      '[{"role":"Designer","skills":["UI/UX"],"commitment":"3 hrs/week"}]'::jsonb) as id`)
  ).rows[0].id;
  const sq = (await c.query('select * from squads where id = $1', [sid])).rows[0];
  const sqTasks = (await c.query('select count(*)::int n from tasks where squad_id = $1', [sid])).rows[0].n;
  const inChat = (await c.query('select count(*)::int n from conversation_members where conversation_id = $1 and user_id = $2', [sq.conversation_id, uid])).rows[0].n;
  ok('create_squad: squad + chat + 2 starter tasks', sqTasks === 2 && inChat === 1);
  const task = (await c.query('select id from tasks where squad_id = $1 limit 1', [sid])).rows[0].id;
  await c.query(`update tasks set status = 'doing' where id = $1`, [task]);
  ok('moving a task flips squad to building', (await c.query('select status from squads where id = $1', [sid])).rows[0].status === 'building');
  await c.query(`select apply_to_opening($1, 'hi!')`, [opening]);
  const appRow = (await c.query(`select status from squad_applications where opening_id = $1 and user_id = $2`, [opening, uid])).rows[0];
  ok('apply_to_opening creates a pending application', appRow?.status === 'pending');
  ok('non-owner cannot accept applications', !!(await rejects(`select respond_to_application($1, $2, true)`, [opening, uid])));
  ok('cannot endorse yourself', !!(await rejects(`select endorse($1, $2, 'me!')`, [sid, uid])));
  const repBefore = (await c.query('select rep from profiles where id = $1', [uid])).rows[0].rep;
  const pid = (
    await c.query(`select publish_project(jsonb_build_object('squad_id', $1::text, 'title', 'Test Project', 'tagline', 't',
      'stack', '["React"]'::jsonb, 'contributors', jsonb_build_array(jsonb_build_object('user_id', $2::text, 'role', 'Lead'),
      jsonb_build_object('user_id', $3::text, 'role', 'not a member')))) as id`, [sid, uid, u2])
  ).rows[0].id;
  const repAfter = (await c.query('select rep from profiles where id = $1', [uid])).rows[0].rep;
  const contribs = (await c.query('select user_id from project_contributors where project_id = $1', [pid])).rows.map((x) => x.user_id);
  ok('publish_project: +100 Rep, non-members not credited', repAfter - repBefore === 100 && contribs.length === 1);
  ok('publish_project: squad shipped + ship log posted',
    (await c.query('select status from squads where id = $1', [sid])).rows[0].status === 'shipped' &&
    (await c.query('select count(*)::int n from posts where project_id = $1', [pid])).rows[0].n === 1);
  await c.query('select toggle_project_upvote($1)', [pid]);
  ok('project upvote', (await c.query('select upvotes from projects where id = $1', [pid])).rows[0].upvotes.includes(uid));

  // ---- trust & safety ----
  let err = await rejects(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'you are a retard')`, [pod, uid]);
  ok(`slur blocked ("${err?.slice(0, 40)}â€¦")`, !!err && /guidelines/.test(err));
  err = await rejects(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'join my group t.me/freejobs')`, [pod, uid]);
  ok('group-invite / short links blocked', !!err && /Shortened links/.test(err));
  err = await rejects(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'Retargeting ads are interesting')`, [pod, uid]);
  ok('whole-word match only (no false positive on "Retargeting")', err === null);
  ok('spam phrase in post blocked', !!(await rejects(`insert into posts (author_id, body) values ($1, 'Earn money fast!!! DM me')`, [uid])));
  let rateErr = null;
  await c.query('savepoint s_rate');
  for (let k = 0; k < 35 && !rateErr; k++) {
    try {
      await c.query(`insert into messages (conversation_id, sender_id, body) values ($1, $2, $3)`, [pod, uid, `msg ${k}`]);
    } catch (e) {
      rateErr = e.message;
    }
  }
  await c.query('rollback to savepoint s_rate');
  ok('message rate limit (30/min)', !!rateErr && /too fast/.test(rateErr));
  ok('cannot make yourself admin', !!(await rejects(`update profiles set is_admin = true where id = $1`, [uid])));
  ok('non-admin cannot read moderation queue', /admins only/.test((await rejects(`select * from moderation_queue()`)) ?? ''));

  // Become admin (as the owner), report a message, remove it.
  await asOwner();
  await c.query('update profiles set is_admin = true where id = $1', [uid]);
  await c.query(`insert into conversation_members (conversation_id, user_id) values ($1, $2) on conflict do nothing`, [pod, u2]);
  const badMsg = (await c.query(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'borderline message') returning id`, [pod, u2])).rows[0].id;
  await asUser(uid);
  await c.query(`insert into reports (reporter_id, target_type, target_id, reason) values ($1, 'message', $2, 'Spam or scam')`, [uid, badMsg]);
  const queue = (await c.query('select * from moderation_queue()')).rows;
  const item = queue.find((q) => q.target_id === badMsg);
  ok('admin sees report with content preview', item?.preview === 'borderline message' && item?.author_name === 'Fixture Two');
  await asOwner();
  await c.query(`update profiles set rep = 100 where id = $1`, [u2]);
  await asUser(uid);
  await c.query(`select moderate($1, 'remove_strike')`, [item.id]);
  const gone = (await c.query(`select count(*)::int n from messages where id = $1 and body = 'borderline message'`, [badMsg])).rows[0].n === 0;
  const u2RepAfter = (await c.query(`select rep from profiles where id = $1`, [u2])).rows[0].rep;
  ok('remove + strike: content removed, -50 Rep, report closed', gone && u2RepAfter === 50 &&
    (await c.query('select status from reports where target_id = $1', [badMsg])).rows[0].status === 'actioned');
  await asOwner();
  ok('remove also gives the author a strike and an audit-log entry',
    (await c.query(`select count(*)::int n from strikes where user_id = $1`, [u2])).rows[0].n >= 1 &&
    (await c.query(`select count(*)::int n from moderation_actions where target_id = $1 and action = 'remove_strike'`, [badMsg])).rows[0].n === 1);
  await c.query('update profiles set is_admin = false where id = $1', [uid]);
  await asUser(uid);

  // ---- v1: The Pool, handles, friends, message requests, Threads, games, streaks ----
  ok('new member auto-joins The Pool with a welcome line',
    (await c.query(`select count(*)::int n from conversation_members where conversation_id = 'pool' and user_id = $1`, [uid])).rows[0].n === 1 &&
    (await c.query(`select count(*)::int n from messages where conversation_id = 'pool' and type = 'welcome' and body like 'Say hi to Test User%'`)).rows[0].n === 1);
  err = await rejects(`insert into messages (conversation_id, sender_id, body) values ('pool', $1, 'see https://example.com')`, [uid]);
  ok('accounts under 24 h old cannot post links', !!err && /24 hours/.test(err));
  await c.query(`insert into messages (conversation_id, sender_id, body, tag) values ('pool', $1, 'hello pool', 'help')`, [uid]);
  ok('can post to The Pool with a tag', true);
  err = await rejects(`update profiles set username = 'Bad Name!' where id = $1`, [uid]);
  ok('invalid username rejected', !!err && /3-20 characters/.test(err));
  err = await rejects(`update profiles set rep = 99999, game_points = 999 where id = $1`, [uid]);
  ok('members cannot edit their own Rep or points', err === null &&
    (await c.query('select rep from profiles where id = $1', [uid])).rows[0].rep < 99999);

  const fr = (await c.query(`select send_friend_request($1) as s`, [u3])).rows[0].s;
  ok('friend request sent (pending)', fr === 'pending');
  await asOwner();
  ok('friend request notifies the other person',
    (await c.query(`select count(*)::int n from notifications where user_id = $1 and text like 'Test User sent you a friend request%'`, [u3])).rows[0].n === 1);
  await c.query(`update profiles set who_can_dm = 'friends' where id = $1`, [u4]);
  await asUser(uid);
  err = await rejects(`select open_dm($1)`, [u4]);
  ok('privacy: friends-only DMs refuse non-friends', !!err && /only accepts messages from friends/.test(err));
  const reqDm = (await c.query(`select open_dm($1) as id`, [u5])).rows[0].id;
  ok('DM to a non-friend outside my Pod lands in their Requests', (await c.query(`select accepted from conversation_members where conversation_id = $1 and user_id = $2`, [reqDm, u5])).rows[0].accepted === false);

  err = await rejects(`select create_thread('NewThread', 'New', 'desc', '')`);
  ok('Threads: accounts under 24 h cannot create', !!err && /24 hours/.test(err));
  const after = (await c.query(`select vote_post($1, 1) as s`, [fixPost])).rows[0].s;
  ok('upvote raises the post score', after === (await c.query('select score from posts where id = $1', [fixPost])).rows[0].score && after >= 1);

  const g = (await c.query(`select start_game('stackle') as g`)).rows[0].g;
  ok('start_game returns the puzzle without the answer', g.game_id && g.answer == null);
  const word = (await c.query(`select answer from game_answers where game_id = $1`, [g.game_id]).catch(() => ({ rows: [] }))).rows[0];
  ok('clients cannot read game answers', !word);
  const miss = (await c.query(`select stackle_guess($1, 'ZZZZZ') as r`, [g.game_id])).rows[0].r;
  ok('stackle scores a guess server-side', miss.marks === 'xxxxx' && miss.done === false);
  const o = (await c.query(`select start_game('output') as g`)).rows[0].g;
  await asOwner();
  const ans = (await c.query(`select answer from game_answers where game_id = $1`, [o.game_id])).rows[0].answer;
  // started_at is now(); the server flags solves under 3 s, so backdate the start to test scoring.
  await c.query(`update game_plays set started_at = now() - interval '20 seconds' where game_id = $1 and user_id = $2`, [o.game_id, uid]);
  await asUser(uid);
  const res = (await c.query(`select answer_game($1, $2) as r`, [o.game_id, ans])).rows[0].r;
  ok(`output answered correctly â†’ ${res.points} points`, res.correct === true && res.points >= 10);
  err = await rejects(`select answer_game($1, '0')`, [o.game_id]);
  ok('one attempt per game per day', !!err && /One attempt/.test(err));
  const lb = (await c.query(`select * from game_leaderboard('today', 'everyone')`)).rows;
  ok('leaderboard includes todayâ€™s solve', lb.some((x) => x.user_id === uid));
  const hb = (await c.query(`select heartbeat() as h`)).rows[0].h;
  ok('heartbeat starts the login streak', hb.login_streak >= 1);
  ok('online count includes me', (await c.query(`select online_count('pool') as n`)).rows[0].n >= 1);

  // ---- Pod matching (0005/0008): similar people share a Pod, different goals don't.
  const newUser = async (stack, level, goal, city, college = '') => {
    const id = crypto.randomUUID();
    await asOwner();
    await c.query(
      `insert into profiles (id, username, name, stack, experience, goal, city, college) values ($1, 'm_' || substr($1, 1, 8), 'Match Tester', $2, $3, $4, $5, $6)`,
      [id, stack, level, goal, city, college],
    );
    await asUser(id);
    return id;
  };
  const twin = await newUser('{React,Node.js}', 'beginner', 'job', 'Chennai', 'RIT Chennai');
  await asOwner();
  const cand = (await c.query(`select * from pod_candidates($1) order by level_pts + stack_pts + local_pts + activity_pts + size_pts + cohort_pts desc limit 1`, [twin])).rows[0];
  await asUser(twin);
  const twinPod = (await c.query('select place_new_member() as id')).rows[0].id;
  ok(`similar member joins the same Pod (fit ${cand ? Math.round(+cand.level_pts + +cand.stack_pts + +cand.local_pts + +cand.activity_pts + +cand.size_pts + +cand.cohort_pts) : 0}/100)`, twinPod === pod);
  await newUser('{Flutter}', 'advanced', 'freelance', 'Pune');
  const otherPod = (await c.query('select place_new_member() as id')).rows[0].id;
  ok('different goal and level gets a different Pod', otherPod !== pod);
  await asOwner();
  const otherMeta = (await c.query(`select goal, level from conversations where id = $1`, [otherPod])).rows[0];
  const otherSize = (await c.query('select count(*)::int n from conversation_members where conversation_id = $1', [otherPod])).rows[0].n;
  // A brand-new Pod is labelled with the member's goal and level; joining an existing (live) Pod keeps its labels.
  ok('new Pod is labelled with the member goal and level', otherSize > 1 || (otherMeta.goal === 'freelance' && otherMeta.level === 'advanced'));

  // ---- For you feed (0005)
  await asUser(uid);
  const feed = (await c.query(`select * from feed_for_you(50)`)).rows;
  ok(`For you feed returns ${feed.length} ranked posts with reasons`, feed.length > 0 && feed.every((x) => x.reason) && +feed[0].rank_score >= +feed[feed.length - 1].rank_score);
  const hideId = feed[0].post_id;
  await c.query(`select feed_feedback_add('hide_post', $1)`, [hideId]);
  ok('"Not interested" hides the post', !(await c.query(`select * from feed_for_you(50)`)).rows.some((x) => x.post_id === hideId));
  const author = (await c.query(`select author_id from posts where id = $1`, [feed[1]?.post_id ?? hideId])).rows[0].author_id;
  await c.query(`insert into blocks (blocker_id, blocked_id) values ($1, $2) on conflict do nothing`, [uid, author]);
  ok('blocked authors never appear', !(await c.query(`select p.author_id from feed_for_you(50) f join posts p on p.id = f.post_id`)).rows.some((x) => x.author_id === author));

  // ---- Skill Check â†’ Skill Pod â†’ Learning Pods â†’ mentors â†’ classes (0006/0008)
  await asUser(uid);
  const sc = (await c.query(`select start_skill_check('React') as s`)).rows[0].s;
  ok(`Skill Check gives ${sc.questions.length} questions without answers`, sc.questions.length === 10 && sc.questions.every((qq) => !('answer' in qq)));
  await asOwner();
  const key = (await c.query(`select question_id, answer from skill_answers where question_id = any($1)`, [sc.questions.map((qq) => qq.id)])).rows;
  await asUser(uid);
  const answers = Object.fromEntries(sc.questions.map((qq) => {
    const right = key.find((k) => k.question_id === qq.id).answer;
    return [qq.id, ['dsa_arrays', 'git'].includes(qq.topic) ? (right + 1) % 4 : right];
  }));
  const res2 = (await c.query(`select submit_skill_check($1, $2) as r`, [sc.attempt_id, JSON.stringify(answers)])).rows[0].r;
  ok(`Skill Check scored: ${res2.level}, ${res2.correct}/${res2.total}, strong in ${res2.strengths.join(', ') || '-'}, weak in ${res2.weak.join(', ') || '-'}`, !!res2.level && res2.total === 10);
  ok('joined a Skill Pod for stack and level', !!(await c.query(`select 1 from conversation_members m join conversations cv on cv.id = m.conversation_id where m.user_id = $1 and cv.kind = 'skill'`, [uid])).rowCount);
  ok('retake is blocked for 14 days', /retake/i.test((await rejects(`select start_skill_check('React')`, [])) ?? ''));
  const curve = (await c.query(`select set_learning_curve(true) as r`)).rows[0].r;
  ok(`learning curve joins Learning Pods for weak topics (${curve.length})`, curve.length > 0 && curve.every((x) => x.status === 'joined' || x.status === 'waitlisted'));
  const lpId = curve.find((x) => x.pod_id)?.pod_id;
  ok('learner is in the Learning Pod chat', !!lpId && !!(await c.query(`select 1 from learning_members where pod_id = $1 and user_id = $2 and role = 'learner'`, [lpId, uid])).rowCount);
  const lpTopic = (await c.query(`select topic from learning_pods where id = $1`, [lpId])).rows[0].topic;
  const mentorId = await newUser('{React}', 'advanced', 'job', 'Chennai');
  await asOwner();
  await c.query(`update learning_pods set mentor_id = null where id = $1`, [lpId]);
  await c.query(`update profiles set rep = 900, skill_level = 'Expert', strengths = array[$2]::text[] where id = $1`, [mentorId, lpTopic]);
  // Since 0093 mentoring needs a certified Skill Check score of 85%+ in the topic.
  await c.query(`insert into skill_certs (user_id, topic, pct, best_pct) values ($1, $2, 92, 92) on conflict (user_id, topic) do update set pct = 92, best_pct = 92, taken_at = now()`, [mentorId, lpTopic]);
  await asUser(mentorId);
  const offer = (await c.query(`select offer_mentor(array[$1]) as r`, [lpTopic])).rows[0].r;
  ok(`mentor offer assigns role: ${offer[0].role}`, offer[0].role === 'mentor');
  ok('Learning Pod now has a mentor', (await c.query(`select mentor_id from learning_pods where id = $1`, [lpId])).rows[0].mentor_id === mentorId);
  const repMentor = (await c.query(`select rep from profiles where id = $1`, [mentorId])).rows[0].rep;
  const cls = (await c.query(`select schedule_class($1, 'Hooks, slowly', now() + interval '2 days', 60) as id`, [lpId])).rows[0].id;
  ok('mentor schedules a class (no Rep for just scheduling)', !!cls && (await c.query(`select rep from profiles where id = $1`, [mentorId])).rows[0].rep === repMentor);
  await asOwner();
  ok('class is announced in The Pool', !!(await c.query(`select 1 from messages where conversation_id = 'pool' and body like 'Live class: "Hooks, slowly"%'`)).rowCount);
  ok('learner is notified about the class', !!(await c.query(`select 1 from notifications where user_id = $1 and text like '%Hooks, slowly%'`, [uid])).rowCount);
  await newUser('{React}', 'beginner', 'job', 'Pune');
  await c.query(`select join_learning(null, $1)`, [lpId]);
  const learnerErr = await rejects(`select schedule_class($1, 'x class', now() + interval '1 day', 60)`, [lpId]);
  ok(`learners cannot schedule classes (${learnerErr ?? 'it was allowed'})`, /Only the mentor|Propose a class/.test(learnerErr ?? ''));
  ok('clients cannot read Skill Check answers', !(await c.query(`select * from skill_answers limit 1`).catch(() => ({ rows: [] }))).rows.length);

  // ---- LiveKit tokens signed in the database (0007/0008)
  await asUser(uid);
  const tok = (await c.query(`select livekit_token($1) as t`, ['class_' + cls])).rows[0].t;
  await asOwner();
  const secret = (await c.query(`select value from private.app_secrets where key = 'LIVEKIT_API_SECRET'`)).rows[0]?.value;
  const [h, b, s] = tok.token.split('.');
  const expect = crypto.createHmac('sha256', secret).update(`${h}.${b}`).digest('base64url');
  const claims = JSON.parse(Buffer.from(b, 'base64url').toString());
  ok('LiveKit token is correctly signed for the class room', s === expect && claims.video.room === 'class_' + cls && claims.sub === uid);
  await asUser(uid);
  ok('outsiders cannot get a token for a private chat', !!(await rejects(`select livekit_token('conv_' || $1)`, [otherPod])));
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `FAILED (${passed} passed)` : `All ${passed} checks passed.`);
process.exit(failed ? 1 : 0);
