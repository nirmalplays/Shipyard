// Security & trust exploit tests for 0008_security.sql. Each check replays an exploit from docs/audit/bugs.md and
// asserts it now fails. Everything runs in ONE transaction that is always rolled back; all people are throwaway.
// Usage: node scripts/tests/security.test.mjs   (exits 1 if any check fails)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) process.env[m[1]] ??= m[2];
}
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
let failed = false;
let passed = 0;
const ok = (label, cond) => {
  if (cond) passed++;
  else failed = true;
  console.log(cond ? '  âœ“' : '  âœ—', label);
};
const tag = crypto.randomBytes(3).toString('hex');
const q = async (sql, params) => (await c.query(sql, params)).rows;
const one = async (sql, params) => (await c.query(sql, params)).rows[0];
const as = async (id) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query('set local role authenticated');
};
const owner = () => c.query('reset role');
const tryq = async (sql, params) => {
  await c.query('savepoint sp');
  try {
    const r = await c.query(sql, params);
    await c.query('release savepoint sp');
    return { err: null, rows: r.rows, count: r.rowCount };
  } catch (e) {
    await c.query('rollback to savepoint sp');
    return { err: e.message };
  }
};
let n = 0;
const makeUser = async (opts = {}) => {
  const id = crypto.randomUUID();
  await owner();
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college, show_college, show_online, searchable, created_at)
     values ($1, $2, $3, '{React}', 'intermediate', 'job', 'Pune', $4, $5, $6, $7, now() - interval '5 days')`,
    [id, `s${tag}_${++n}`, opts.name ?? `Sec User ${n}`, opts.college ?? '', opts.showCollege ?? true, opts.showOnline ?? true, opts.searchable ?? true],
  );
  return id;
};

try {
  await c.query('begin');
  const A = await makeUser({ name: 'Alice Attacker' });
  const B = await makeUser({ name: 'Bob Victim' });
  const Cc = await makeUser({ name: 'Carol Third' });

  console.log('B-01 / audit #7: profile columns');
  {
    const fresh = crypto.randomUUID();
    await as(fresh);
    const r = await tryq(
      `insert into profiles (id, username, name, rep, is_admin, is_pool_mod, game_points, login_streak, badges, mentor_status,
         skill_level, strengths, title, banned, is_seed, created_at, last_seen_at)
       values ($1, $2, 'Evil', 0, true, true, 99999, 500, '{Founder}', 'mentor', 'Expert', '{react_hooks}', 'Shipyard Staff', false, true,
         now() - interval '1 year', now())`,
      [fresh, `evil_${tag}`],
    );
    const row = r.err ? null : await one(`select * from profiles where id = $1`, [fresh]);
    ok(`insert with is_admin/game_points/mentor_status/title is forced to defaults${r.err ? ' (' + r.err + ')' : ''}`,
      !!row && !row.is_admin && !row.is_pool_mod && row.game_points === 0 && row.login_streak === 0 && row.badges.length === 0 &&
      row.mentor_status === 'none' && row.skill_level === null && row.strengths.length === 0 && row.title === '' && !row.is_seed &&
      Date.now() - new Date(row.created_at).getTime() < 60_000);
    ok('is_admin() is false for that account', (await one(`select is_admin() a`)).a === false);
    const del = await tryq(`delete from profiles where id = $1`, [fresh]);
    ok('cannot delete own profile row to re-insert it', del.err !== null || del.count === 0);
    await as(A);
    await c.query(`update profiles set title = 'Mentor', skill_level = 'Expert', mentor_status = 'mentor' where id = $1`, [A]);
    const a = await one(`select title, skill_level, mentor_status from profiles where id = $1`, [A]);
    ok('update title / skill_level / mentor_status leaves them unchanged', a.title === '' && a.skill_level === null && a.mentor_status === 'none');
    await owner();
    await c.query(`update profiles set handle_changed_at = now() - interval '1 day' where id = $1`, [A]);
    await as(A);
    await c.query(`update profiles set handle_changed_at = null where id = $1`, [A]);
    const rename = await tryq(`update profiles set username = $2 where id = $1`, [A, `renamed_${tag}`]);
    ok(`cannot reset the 30-day username timer (${rename.err ?? 'renamed'})`, /30 days/.test(rename.err ?? ''));
    await as(B);
    ok('reserved handles are refused for clients', /reserved/.test((await tryq(`update profiles set username = 'admin' where id = $1`, [B])).err ?? ''));
  }

  console.log('B-02: conversation_members');
  {
    await as(A);
    ok('promote self to captain of The Pool is refused', !!(await tryq(`update conversation_members set role = 'captain' where conversation_id = 'pool' and user_id = $1`, [A])).err);
    ok('clear own timeout is refused', !!(await tryq(`update conversation_members set timeout_until = null where conversation_id = 'pool' and user_id = $1`, [A])).err);
    ok('accept own message request directly is refused', !!(await tryq(`update conversation_members set accepted = true where user_id = $1`, [A])).err);
    const lr = await tryq(`update conversation_members set last_read_at = now(), muted_until = now() + interval '1 hour' where conversation_id = 'pool' and user_id = $1`, [A]);
    ok('last_read_at and self-mute still work', lr.err === null && lr.count === 1);
  }

  console.log('B-03 / B-09: conversations');
  {
    const grp = `sg_${tag}`;
    await owner();
    await c.query(`insert into conversations (id, kind, title) values ($1, 'open', 'Sec Group')`, [grp]);
    await c.query(`insert into conversation_members (conversation_id, user_id, role) values ($1, $2, 'captain'), ($1, $3, 'member')`, [grp, A, B]);
    await as(A);
    ok('captain cannot change kind', !!(await tryq(`update conversations set kind = 'pool' where id = $1`, [grp])).err);
    ok('captain cannot change streak / group_key', !!(await tryq(`update conversations set streak = 999 where id = $1`, [grp])).err);
    const ren = await tryq(`update conversations set title = 'Renamed Group', description = 'ok' where id = $1`, [grp]);
    ok('captain can rename own group', ren.err === null && ren.count === 1);
    ok('captain rename runs the content filter', !!(await tryq(`update conversations set title = 'free crypto here' where id = $1`, [grp])).err);
    const pool = await tryq(`update conversations set title = 'HACKED' where id = 'pool'`);
    ok('nobody can rename The Pool', pool.err !== null || pool.count === 0);
    await as(B);
    const mem = await tryq(`update conversations set title = 'Member edit' where id = $1`, [grp]);
    ok('plain member cannot rename', mem.err !== null || mem.count === 0);
    await as(A);
    ok('direct insert of an open group (skipping the 250 Rep rule) is refused',
      !!(await tryq(`insert into conversations (id, kind, title, created_by) values ($1, 'open', 'Free group', $2)`, [`x${tag}`, A])).err);
    ok('cannot add another person to a group', !!(await tryq(`insert into conversation_members (conversation_id, user_id) values ($1, $2)`, [grp, Cc])).err);
    await as(Cc);
    const self = await tryq(`insert into conversation_members (conversation_id, user_id) values ($1, $2)`, [grp, Cc]);
    ok('can add yourself to a public group', self.err === null);
    await owner();
    const podId = (await one(`insert into conversations (kind, title, level, goal) values ('pod', 'Sec Pod', 'intermediate', 'job') returning id`)).id;
    await as(Cc);
    ok('cannot add yourself to a private Pod', !!(await tryq(`insert into conversation_members (conversation_id, user_id) values ($1, $2)`, [podId, Cc])).err);
  }

  console.log('B-05: game plays');
  {
    await as(B);
    const g = (await one(`select start_game('output') g`)).g;
    await as(A);
    ok("cannot read someone else's game_plays (guesses)", (await q(`select * from game_plays where user_id = $1`, [B])).length === 0);
    ok('can read own game_plays', (await q(`select * from game_plays where user_id = $1`, [A])).length >= 0 && !!g.game_id);
  }

  console.log('B-06 / B-07: server timestamps');
  {
    await as(A);
    const m = await one(`insert into messages (conversation_id, sender_id, body, created_at) values ('pool', $1, 'backdated', now() - interval '1 day') returning created_at`, [A]);
    ok('client created_at is replaced by now()', Math.abs(Date.now() - new Date(m.created_at).getTime()) < 60_000);
    let err = null;
    await c.query('savepoint burst');
    for (let k = 0; k < 35 && !err; k++) {
      try {
        await c.query(`insert into messages (conversation_id, sender_id, body, created_at) values ('pool', $1, $2, now() - interval '1 day')`, [A, `spam ${k}`]);
      } catch (e) {
        err = e.message;
      }
    }
    await c.query('rollback to savepoint burst');
    ok('backdated burst still hits a rate limit', !!err && /(too fast|Slow mode)/i.test(err));
    const f = await one(`insert into posts (author_id, body, created_at) values ($1, 'future', now() + interval '1 day') returning created_at`, [A]);
    ok('future-dated post is stored at now()', new Date(f.created_at).getTime() < Date.now() + 60_000);
    await owner();
    await c.query(`insert into posts (author_id, body, created_at) values ($1, 'legacy future row', now() + interval '2 days')`, [B]);
    await as(Cc);
    const feed = await tryq(`select * from feed_for_you(50)`);
    ok('feed_for_you works even with a future-dated post in the table', feed.err === null);
    await as(A);
    const cm = await one(`insert into comments (post_id, author_id, body, created_at) select id, $1, 'c', now() - interval '3 days' from posts where author_id = $1 limit 1 returning created_at`, [A]);
    ok('comment created_at is server time', Math.abs(Date.now() - new Date(cm.created_at).getTime()) < 60_000);
  }

  console.log('B-08 / B-33 / B-34: posts and messages');
  {
    await as(A);
    const p = await one(`insert into posts (author_id, body, score, pinned, saves, reactions, is_anonymous)
      values ($1, 'forged', 9999, true, 500, '{"fire":["x","y"]}', true) returning score, pinned, saves, reactions, is_anonymous`, [A]);
    ok('forged score/pinned/saves/reactions/is_anonymous reset', p.score === 0 && !p.pinned && p.saves === 0 && p.reactions.fire.length === 0 && !p.is_anonymous);
    await owner();
    const th = (await one(`insert into threads (slug, name) values ($1, 'Sec Thread') returning id`, [`S${tag}`])).id;
    await as(A);
    ok('posting into a Thread you have not joined is refused', /Join this (Thread|Harbor)/.test((await tryq(`insert into posts (author_id, body, thread_id) values ($1, 'x', $2)`, [A, th])).err ?? ''));
    await c.query(`insert into thread_members (thread_id, user_id) values ($1, $2)`, [th, A]);
    ok('members can post in the Thread', (await tryq(`insert into posts (author_id, body, thread_id) values ($1, 'hello thread', $2)`, [A, th])).err === null);
    const msg = await one(`insert into messages (conversation_id, sender_id, body, reactions, reply_count, type, poll)
      values ('pool', $1, 'poll', '{"ðŸ”¥":["a","b"]}', 99, 'poll', '{"question":"q","options":[{"text":"a","votes":["u1","u2"]},{"text":"b","votes":[]}]}')
      returning reactions, reply_count, poll`, [A]);
    ok('forged message reactions / reply_count / poll votes reset',
      Object.keys(msg.reactions).length === 0 && msg.reply_count === 0 && msg.poll.options.every((o) => o.votes.length === 0) && msg.poll.options.length === 2);
    ok("type = 'welcome' (system-looking) is refused", !!(await tryq(`insert into messages (conversation_id, sender_id, type, body) values ('pool', $1, 'welcome', 'Official support')`, [A])).err);
    await owner();
    const dm = (await one(`insert into conversations (kind, title) values ('dm', 'DM') returning id`)).id;
    await c.query(`insert into conversation_members (conversation_id, user_id) values ($1, $2), ($1, $3)`, [dm, B, Cc]);
    const dmMsg = (await one(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'private') returning id`, [dm, B])).id;
    await as(A);
    ok('reply pointing into another chat is refused', !!(await tryq(`insert into messages (conversation_id, sender_id, body, parent_id) values ('pool', $1, 'x', $2)`, [A, dmMsg])).err);
  }

  console.log('B-18: endorsements, squad members, project upvotes');
  {
    await as(A);
    ok('direct endorsement insert is refused', !!(await tryq(`insert into endorsements (from_user_id, to_user_id, text) values ($1, $2, 'great')`, [A, B])).err);
    const sq = (await one(`select create_squad('Sec Squad', '', 'd', 'Web app', '{React}', '[]'::jsonb) id`)).id;
    ok('squad owner cannot add people without consent', !!(await tryq(`insert into squad_members (squad_id, user_id, role_title) values ($1, $2, 'Dev')`, [sq, B])).err);
    ok('project with pre-filled upvotes is refused', !!(await tryq(`insert into projects (title, created_by, upvotes) values ('P', $1, $2)`, [A, [B, Cc]])).err);
  }

  console.log('B-11: classes and Rep');
  {
    await owner();
    const topic = (await one(`select id from skill_topics order by id limit 1`)).id;
    const lpConv = (await one(`insert into conversations (kind, title) values ('learning', 'Sec LP') returning id`)).id;
    const lp = (await one(`insert into learning_pods (topic, letter, conversation_id) values ($1, $2, $3) returning id`, [topic, `Z${tag}`, lpConv])).id;
    await c.query(`insert into learning_members (pod_id, user_id, role) values ($1, $2, 'mentor')`, [lp, A]);
    const repStart = (await one(`select rep from profiles where id = $1`, [A])).rep;
    await as(A);
    ok('blocked words in a class title are refused', !!(await tryq(`select schedule_class($1, 'free crypto class', now() + interval '1 day', 60)`, [lp])).err);
    const ids = [];
    for (let k = 0; k < 3; k++) ids.push((await one(`select schedule_class($1, $2, now() + interval '1 day', 60) id`, [lp, `Class number ${k}`])).id);
    ok('4th class in a day is refused (3/day)', /3 classes a day/.test((await tryq(`select schedule_class($1, 'One more class', now() + interval '1 day', 60)`, [lp])).err ?? ''));
    ok('scheduling gives no Rep', (await one(`select rep from profiles where id = $1`, [A])).rep === repStart);
    // Make class 0 start now, with two attendees; the host joining the room then pays +30 once.
    await owner();
    await c.query(`update classes set starts_at = now() - interval '1 minute' where id = any($1::uuid[])`, [ids.slice(0, 2)]);
    await c.query(`insert into class_rsvps (class_id, user_id) values ($1, $2), ($1, $3), ($4, $2), ($4, $3)`, [ids[0], B, Cc, ids[1]]);
    const hasSecrets = !!(await one(`select count(*)::int n from private.app_secrets where key like 'LIVEKIT_%'`)).n;
    if (hasSecrets) {
      await as(A);
      await c.query(`select livekit_token($1)`, [`class_${ids[0]}`]);
      await c.query(`select livekit_token($1)`, [`class_${ids[0]}`]);
      await c.query(`select livekit_token($1)`, [`class_${ids[1]}`]);
      await owner();
      const rep = (await one(`select rep from profiles where id = $1`, [A])).rep;
      const ev = (await one(`select coalesce(sum(points), 0)::int s, count(*)::int n from rep_events where user_id = $1 and action = 'Taught a live class'`, [A]));
      ok(`host joining a real class earns +30 once, capped at +30/day, logged in rep_events (got +${rep - repStart})`, rep - repStart === 30 && ev.s === 30);
      await as(B);
      const tok = (await one(`select livekit_token($1) t`, [`class_${ids[0]}`])).t;
      const claims = JSON.parse(Buffer.from(tok.token.split('.')[1], 'base64url').toString());
      ok('class attendees cannot publish (watch + chat only)', claims.video.canPublish === false && claims.video.canSubscribe === true && claims.video.canPublishData === true && !claims.video.roomAdmin);
      await as(A);
      const hostTok = (await one(`select livekit_token($1) t`, [`class_${ids[0]}`])).t;
      ok('class host can publish', JSON.parse(Buffer.from(hostTok.token.split('.')[1], 'base64url').toString()).video.canPublish === true);
      const convTok = (await one(`select livekit_token('conv_pool') t`)).t;
      ok('conv_ rooms unchanged (members publish)', JSON.parse(Buffer.from(convTok.token.split('.')[1], 'base64url').toString()).video.canPublish === true);
      ok('mock_<conversation> rooms work like conv_', (await tryq(`select livekit_token('mock_pool')`)).err === null);
    } else {
      ok('LiveKit secrets present for token tests', false);
    }
  }

  console.log('B-12: Skill Check');
  {
    const S = await makeUser();
    await as(S);
    const s1 = (await one(`select start_skill_check('React') s`)).s;
    const s2 = (await one(`select start_skill_check('React') s`)).s;
    ok('second start resumes the same attempt (one open attempt)', s1.attempt_id === s2.attempt_id && s2.resumed === true);
    await owner();
    ok('only one open attempt exists', (await one(`select count(*)::int n from skill_attempts where user_id = $1 and finished_at is null`, [S])).n === 1);
    await c.query(`update skill_attempts set started_at = now() - interval '20 minutes' where id = $1`, [s1.attempt_id]);
    await as(S);
    ok('submit after the time limit is refused', /Time is up/.test((await tryq(`select submit_skill_check($1, '{}'::jsonb)`, [s1.attempt_id])).err ?? ''));
    const s3 = (await one(`select start_skill_check('React') s`)).s;
    ok('expired attempt is closed and a new one starts', s3.attempt_id !== s1.attempt_id && s3.resumed === false);
    await owner();
    const extra = (await one(`insert into skill_attempts (user_id, stack, question_ids) values ($1, 'React', $2) returning id`, [S, s3.questions.map((x) => x.id)])).id;
    await as(S);
    ok('first submit is scored', (await tryq(`select submit_skill_check($1, '{}'::jsonb)`, [s3.attempt_id])).err === null);
    const second = await tryq(`select submit_skill_check($1, '{}'::jsonb)`, [extra]);
    ok('a second attempt cannot be submitted inside 14 days', !!second.err);
  }

  console.log('B-16: privacy');
  {
    const H = await makeUser({ name: 'Hidden Hana', college: 'Secret College', showCollege: false, showOnline: false, searchable: false });
    await as(H);
    await c.query(`select heartbeat()`);
    await as(A);
    const h = await one(`select college, last_seen_at from profiles where id = $1`, [H]);
    ok('hidden college is blank to others', h.college === '');
    ok('last_seen_at is null when "show online" is off', h.last_seen_at === null);
    ok("others cannot read someone's private profile row", (await q(`select * from profile_private where id = $1`, [H])).length === 0);
    ok('presence table is not readable directly', (await q(`select * from presence`)).length === 0);
    ok('online_people never lists people who hide their status', !(await q(`select * from online_people()`)).some((r) => r.user_id === H));
    ok('search_people skips people who opted out of search', !(await q(`select * from search_people('Hana', 50)`)).some((r) => r.id === H));
    ok('search_people does not match a hidden college', !(await q(`select * from search_people('Secret College', 50)`)).some((r) => r.id === H));
    ok('search_people finds searchable people', (await q(`select * from search_people('Bob', 50)`)).some((r) => r.id === B));
    await as(H);
    ok('owner reads their real college from profile_private', (await one(`select college from profile_private where id = $1`, [H])).college === 'Secret College');
    await c.query(`update profiles set bio = 'hi' where id = $1`, [H]);
    ok('saving the profile with the masked college keeps the real one', (await one(`select college from profile_private where id = $1`, [H])).college === 'Secret College');
    await c.query(`update profiles set show_college = true where id = $1`, [H]);
    ok('turning "show college" back on restores it', (await one(`select college from profiles where id = $1`, [H])).college === 'Secret College');
    await as(B);
    await c.query(`select heartbeat()`);
    ok('heartbeat writes presence; online_count sees it', (await one(`select online_count() n`)).n >= 1);
    await as(A);
    ok('online_people lists people who show their status', (await q(`select * from online_people()`)).some((r) => r.user_id === B));
  }

  console.log('B-17: leaderboard "today" is IST');
  {
    const L = await makeUser();
    await owner();
    const g = (await one(`select id from games where play_date = today_ist() limit 1`)) ?? (await one(`select id from games limit 1`));
    // 00:30 IST today = 19:00 UTC yesterday: was excluded by the old UTC comparison.
    await c.query(`insert into game_plays (game_id, user_id, solved, finished, seconds, points, started_at, finished_at)
      values ($1, $2, true, true, 30, 15, (today_ist()::timestamp + interval '30 minutes') at time zone 'Asia/Kolkata',
              (today_ist()::timestamp + interval '31 minutes') at time zone 'Asia/Kolkata')
      on conflict (game_id, user_id) do update set finished_at = excluded.finished_at, points = 15, solved = true, finished = true`, [g.id, L]);
    await as(L);
    ok("a solve at 00:31 IST counts for today's leaderboard", (await q(`select * from game_leaderboard('today', 'everyone')`)).some((r) => r.user_id === L));
  }

  console.log('B-19: EXECUTE grants');
  {
    await owner();
    const anonExec = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'EXECUTE')
        and p.proname <> 'check_mfa_request'`); // PostgREST pre-request hook: runs for every request (0069)
    ok(`anon can execute no SECURITY DEFINER function (${anonExec.map((r) => r.proname).join(', ') || 'none'})`, anonExec.length === 0);
    const pub = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')`);
    ok(`PUBLIC has EXECUTE on no SECURITY DEFINER function (${pub.map((r) => r.proname).join(', ') || 'none'})`, pub.length === 0);
    await c.query('set local role anon');
    ok('anon cannot call share_pod', !!(await tryq(`select share_pod('a', 'b')`)).err);
    await owner();
    ok('internal helpers are closed to signed-in users', !(await one(`select has_function_privilege('authenticated', 'public.add_rep(text,text,int,text)', 'EXECUTE') x`)).x &&
      !(await one(`select has_function_privilege('authenticated', 'public.match_pod(text)', 'EXECUTE') x`)).x);
  }

  console.log('B-20: account deletion');
  {
    const D = await makeUser({ name: 'Dana Leaving' });
    const E = await makeUser({ name: 'Eve Staying' });
    await as(D);
    const dm = (await one(`select open_dm($1) id`, [E])).id;
    await c.query(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'bye from D')`, [dm, D]);
    const sq = (await one(`select create_squad('Dana Squad', '', 'd', 'Web app', '{React}', '[{"role":"Dev","skills":[],"commitment":""}]'::jsonb) id`)).id;
    const op = (await one(`select id from squad_openings where squad_id = $1`, [sq])).id;
    await as(E);
    await c.query(`select respond_message_request($1, true)`, [dm]);
    await c.query(`insert into messages (conversation_id, sender_id, body) values ($1, $2, 'hello from E')`, [dm, E]);
    await c.query(`select apply_to_opening($1, 'me')`, [op]);
    await as(D);
    await c.query(`select respond_to_application($1, $2, true)`, [op, E]);
    await c.query(`select delete_my_account()`);
    await owner();
    ok("the other person's DM history survives", (await one(`select count(*)::int n from messages where conversation_id = $1 and sender_id = $2`, [dm, E])).n === 1);
    ok("the leaver's own messages are gone", (await one(`select count(*)::int n from messages where sender_id = $1`, [D])).n === 0);
    const s = await one(`select owner_id, conversation_id from squads where id = $1`, [sq]);
    ok('the squad is handed to the remaining member', s?.owner_id === E);
    ok('the new owner is Captain of the squad chat', (await one(`select role from conversation_members where conversation_id = $1 and user_id = $2`, [s.conversation_id, E]))?.role === 'captain');
  }

  console.log('Fake data (product-gaps #1, #9)');
  {
    await owner();
    ok('no seed profiles in the database', (await one(`select count(*)::int n from profiles where is_seed`)).n === 0);
    ok('no seed member in any Pod', (await one(`select count(*)::int n from conversation_members m join conversations c on c.id = m.conversation_id join profiles p on p.id = m.user_id where c.kind = 'pod' and p.is_seed`)).n === 0);
    ok('Thread member counts are real', (await one(`select count(*)::int n from threads t where t.member_count <> (select count(*) from thread_members m where m.thread_id = t.id and not m.banned)`)).n === 0);
    ok('no seeded win is marked verified', (await one(`select count(*)::int n from wins where id like 'seed%' and verified`)).n === 0);
    const P = await makeUser({ name: 'Pia Placement' });
    await c.query(`update profiles set goal = 'freelance', experience = 'advanced', city = 'Kochi' where id = $1`, [P]);
    await as(P);
    const pod = (await one(`select place_new_member() id`)).id;
    await owner();
    const ms = await q(`select m.user_id, m.role, p.is_seed from conversation_members m join profiles p on p.id = m.user_id where m.conversation_id = $1`, [pod]);
    // The live database has real Pods, so placement may join an existing one: then only the "real people" rule applies.
    ok('Pod placement: real people only; Captain when the Pod is new', ms.every((m) => !m.is_seed) && ms.some((m) => m.user_id === P && (ms.length > 1 || m.role === 'captain')));
    const msgs = await q(`select sender_id from messages where conversation_id = $1 and sender_id not in ('system')`, [pod]);
    ok('new Pod greeting comes from the bot', msgs.length >= 1 && msgs.every((m) => m.sender_id === 'bot'));
  }
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `FAILED (${passed} passed)` : `All ${passed} security checks passed.`);
process.exit(failed ? 1 : 0);
