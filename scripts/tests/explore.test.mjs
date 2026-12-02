// Explore & Social (0011_explore.sql): discovery RPCs, ranking, privacy and social notifications.
// Runs inside one transaction as fake users and always ROLLS BACK. Usage: node scripts/tests/explore.test.mjs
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
let failed = false;
let passed = 0;
const ok = (label, cond) => {
  console.log(cond ? '  ✓' : '  ✗', label);
  if (cond) passed++;
  else failed = true;
};
const tag = crypto.randomBytes(3).toString('hex');
const asUser = async (id) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query('set local role authenticated');
};
const asAdmin = () => c.query('reset role');
let sp = 0;
const rejects = async (sql, args) => {
  const name = `sp${++sp}`;
  await c.query(`savepoint ${name}`);
  try {
    await c.query(sql, args);
    await c.query(`release savepoint ${name}`);
    return null;
  } catch (e) {
    await c.query(`rollback to savepoint ${name}`);
    return e.message;
  }
};
const mk = async (label, opts = {}) => {
  const id = crypto.randomUUID();
  await c.query(
    `insert into profiles (id, username, name, stack, experience, goal, city, college, searchable, is_seed, status_tag)
     values ($1, $2, $3, $4, 'beginner', $5, $6, $7, $8, $9, $10)`,
    [
      id,
      `x${tag}_${label}`.toLowerCase().slice(0, 20),
      `Zq${tag} ${label}`,
      opts.stack ?? '{React}',
      opts.goal ?? 'job',
      opts.city ?? 'Chennai',
      opts.college ?? 'RIT Chennai',
      opts.searchable ?? true,
      opts.seed ?? false,
      opts.status ?? 'Open to work',
    ],
  );
  return id;
};

try {
  await c.query('begin');
  const me = await mk('me', { stack: '{React,Node.js}' });
  const match = await mk('match', { stack: '{React,Node.js}' });
  const followed = await mk('followed');
  const iBlocked = await mk('iblocked');
  const blocksMe = await mk('blocksme');
  const hidden = await mk('hidden', { searchable: false });
  const seed = await mk('seed', { seed: true });
  const far = await mk('far', { stack: '{Go}', city: 'Delhi', college: 'Other', goal: 'freelance', status: 'Grinding' });
  await c.query(`insert into blocks (blocker_id, blocked_id) values ($1, $2), ($3, $1)`, [me, iBlocked, blocksMe]);

  // ---- follow notification (trigger) + suggestions exclusions
  await asUser(me);
  await c.query(`insert into follows (follower_id, following_id) values ($1, $2)`, [me, followed]);
  await asAdmin();
  const note = (await c.query(`select icon, href from notifications where user_id = $1 and text like '%started following you%'`, [followed])).rows;
  ok('following someone notifies them (user-plus, links to the follower)', note.length === 1 && note[0].icon === 'user-plus' && note[0].href === `/profile/${me}`);
  await c.query(`delete from follows where follower_id = $1 and following_id = $2`, [me, followed]);
  await c.query(`insert into follows (follower_id, following_id) values ($1, $2)`, [me, followed]);
  const again = (await c.query(`select count(*)::int n from notifications where user_id = $1 and text like '%started following you%'`, [followed])).rows[0].n;
  ok('unfollow + refollow does not spam a second notification the same day', again === 1);

  await asUser(me);
  const sugg = (await c.query(`select * from explore_people(p_q => $1, p_limit => 100)`, [`Zq${tag}`])).rows;
  const ids = new Set(sugg.map((r) => r.id));
  ok('suggestions include a real member with the same stack', ids.has(match));
  ok('suggestions exclude yourself', !ids.has(me));
  ok('suggestions exclude people you already follow', !ids.has(followed));
  ok('suggestions exclude people you blocked', !ids.has(iBlocked));
  ok('suggestions exclude people who blocked you', !ids.has(blocksMe));
  ok('suggestions exclude members with searchable = false', !ids.has(hidden));
  ok('suggestions exclude seed profiles', !ids.has(seed));
  const mRow = sugg.find((r) => r.id === match);
  const fRow = sugg.find((r) => r.id === far);
  ok(`same stack/college/city ranks above a stranger (${mRow?.score} > ${fRow?.score})`, mRow && fRow && Number(mRow.score) > Number(fRow.score));
  ok(`reason is explained ("${mRow?.reason}")`, /Also/.test(mRow?.reason ?? ''));

  const dir = (await c.query(`select id, following from explore_people(p_q => $1, p_suggest => false, p_limit => 100)`, [`Zq${tag}`])).rows;
  ok('directory mode includes followed people, flagged as following', dir.some((r) => r.id === followed && r.following));
  ok('directory mode still hides non-searchable and blocked members', !dir.some((r) => [hidden, iBlocked, blocksMe, seed].includes(r.id)));
  const goFilter = (await c.query(`select id from explore_people(p_q => $1, p_stack => 'go', p_suggest => false)`, [`Zq${tag}`])).rows;
  ok('stack filter (case-insensitive)', goFilter.length === 1 && goFilter[0].id === far);
  const openOnly = (await c.query(`select id from explore_people(p_q => $1, p_open => true, p_suggest => false)`, [`Zq${tag}`])).rows;
  ok('open-to-work filter', !openOnly.some((r) => r.id === far) && openOnly.some((r) => r.id === match));
  const wild = (await c.query(`select count(*)::int n from explore_people(p_q => '%', p_suggest => false)`)).rows[0].n;
  ok('LIKE wildcards in the query are escaped', wild === 0);

  // ---- trending posts ordering
  await asAdmin();
  const post = async (author, title, score, saves, ageDays = 0) => {
    const id = `p_${tag}_${title}`;
    await c.query(`insert into posts (id, author_id, title, body, created_at) values ($1, $2, $3, 'body', now() - make_interval(days => $4))`, [id, author, `T${tag} ${title}`, ageDays]);
    await c.query(`update posts set score = $2, saves = $3 where id = $1`, [id, score, saves]);
    return id;
  };
  const p5 = await post(match, 'five', 5, 0);
  const p7 = await post(match, 'seven', 1, 3); // 1 + 2*3 = 7
  const p0 = await post(match, 'zero', 0, 0);
  const pOld = await post(match, 'old', 50, 0, 10);
  const pBlocked = await post(iBlocked, 'blocked', 100, 0);
  await c.query(`insert into comments (post_id, author_id, body) values ($1, $2, 'nice'), ($1, $3, 'yes')`, [p0, far, followed]); // 0 + 1.5*2 = 3
  await asUser(me);
  const week = (await c.query(`select post_id, trend_score from trending_posts(7, 100)`)).rows.map((r) => r.post_id);
  const mine = week.filter((id) => [p5, p7, p0, pOld, pBlocked].includes(id));
  ok(`trending orders by engagement (${mine.map((x) => x.split('_').pop()).join(' > ')})`, mine.join() === [p7, p5, p0].join());
  ok('posts older than the window are not in this week', !week.includes(pOld));
  ok('posts by blocked members are not trending for you', !week.includes(pBlocked));
  const month = (await c.query(`select post_id from trending_posts(30, 200)`)).rows.map((r) => r.post_id);
  ok('the month window includes the 10-day-old post first', month.includes(pOld) && month.indexOf(pOld) < month.indexOf(p7));

  // ---- trending threads
  await asAdmin();
  const hot = (await c.query(`insert into threads (slug, name, created_by, created_at) values ($1, $1, $2, now() - interval '30 days') returning id`, [`hot${tag}`, match])).rows[0].id;
  const cold = (await c.query(`insert into threads (slug, name, created_by, created_at) values ($1, $1, $2, now() - interval '30 days') returning id`, [`cold${tag}`, match])).rows[0].id;
  await c.query(`insert into thread_members (thread_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'member'), ($1, $4, 'member')`, [hot, match, far, followed]);
  await c.query(`insert into thread_members (thread_id, user_id, role, joined_at) values ($1, $2, 'owner', now() - interval '20 days')`, [cold, match]);
  await c.query(`update posts set thread_id = $1 where id = $2`, [hot, p5]);
  await asUser(me);
  const tt = (await c.query(`select thread_id, new_members, posts_week, joined from trending_threads(500)`)).rows;
  const hi = tt.findIndex((r) => r.thread_id === hot);
  const ci = tt.findIndex((r) => r.thread_id === cold);
  ok(`Thread with new members + posts this week ranks above a quiet one (${hi} < ${ci})`, hi >= 0 && ci >= 0 && hi < ci);
  ok('trending Thread counts are real (3 new members, 1 post)', Number(tt[hi].new_members) === 3 && Number(tt[hi].posts_week) === 1 && tt[hi].joined === false);

  // ---- categories
  const catErr = await rejects(`select set_thread_category($1, 'career')`, [hot]);
  ok(`non-owners cannot change a Thread category (${catErr})`, !!catErr);
  await asUser(match);
  await c.query(`select set_thread_category($1, 'career')`, [hot]);
  ok('owner sets the category', (await c.query(`select category from threads where id = $1`, [hot])).rows[0].category === 'career');
  ok('unknown categories are refused', !!(await rejects(`select set_thread_category($1, 'memes')`, [hot])));
  const careerOnly = (await c.query(`select thread_id from trending_threads(500, 'career')`)).rows.map((r) => r.thread_id);
  ok('category filter on trending Threads', careerOnly.includes(hot) && !careerOnly.includes(cold));

  // ---- rising builders
  await asAdmin();
  await c.query(`insert into rep_events (user_id, action, points) values ($1, 'test', 40), ($2, 'test', 90), ($3, 'test', 99)`, [match, hidden, seed]);
  await asUser(me);
  const rising = (await c.query(`select user_id, gained from rising_builders(50)`)).rows;
  ok('rising builders shows Rep gained this week', rising.some((r) => r.user_id === match && Number(r.gained) >= 40));
  ok('rising builders hides non-searchable and seed members', !rising.some((r) => r.user_id === hidden || r.user_id === seed));

  // ---- classes with real RSVP counts
  await asAdmin();
  const topic = (await c.query(`select id from skill_topics limit 1`)).rows[0]?.id;
  if (topic) {
    const cls = (await c.query(`insert into classes (topic, title, host_id, starts_at, minutes) values ($1, $2, $3, now() + interval '2 hours', 60) returning id`, [topic, `Class ${tag}`, match])).rows[0].id;
    await c.query(`insert into class_rsvps (class_id, user_id) values ($1, $2), ($1, $3)`, [cls, me, far]);
    await asUser(me);
    const cl = (await c.query(`select * from explore_classes(50) where class_id = $1`, [cls])).rows[0];
    ok('upcoming class listed with the real RSVP count and my RSVP', cl && Number(cl.going) === 2 && cl.attending === true && cl.live === false);
  } else ok('skill_topics present for the class test', false);

  // ---- open squads
  await asAdmin();
  const sq = (await c.query(`insert into squads (name, owner_id, stack) values ($1, $2, '{React}') returning id`, [`Sq${tag}`, match])).rows[0].id;
  const sqSeed = (await c.query(`insert into squads (name, owner_id) values ($1, $2) returning id`, [`SqSeed${tag}`, seed])).rows[0].id;
  await c.query(`insert into squad_openings (squad_id, role_needed, skills) values ($1, 'Frontend', '{React}'), ($2, 'Anything', '{}')`, [sq, sqSeed]);
  await asUser(me);
  const squads = (await c.query(`select squad_id, openings, match from open_squads(50)`)).rows;
  const s1 = squads.find((r) => r.squad_id === sq);
  ok('open squads lists a real squad with its open role', s1 && s1.openings.length === 1 && s1.openings[0].role === 'Frontend' && Number(s1.match) > 0);
  ok('squads owned by seed profiles are not listed', !squads.some((r) => r.squad_id === sqSeed));

  // ---- search + pulse
  const res = (await c.query(`select explore_search($1, 10) as r`, [`Zq${tag}`])).rows[0].r;
  const pIds = res.people.map((p) => p.id);
  ok('search finds people', pIds.includes(match));
  ok('search hides non-searchable, blocked and seed members', ![hidden, iBlocked, blocksMe, seed].some((x) => pIds.includes(x)));
  const res2 = (await c.query(`select explore_search($1, 10) as r`, [`T${tag}`])).rows[0].r;
  ok('search finds posts but not posts by blocked members', res2.posts.some((p) => p.id === p5) && !res2.posts.some((p) => p.id === pBlocked));
  const res3 = (await c.query(`select explore_search($1, 10) as r`, [`hot${tag}`])).rows[0].r;
  ok('search finds Threads', res3.threads.some((t) => t.id === hot));
  const short = (await c.query(`select explore_search('a') as r`)).rows[0].r;
  ok('one-letter searches return nothing', short.people.length === 0 && short.posts.length === 0);
  const pulse = (await c.query(`select explore_pulse() as p`)).rows[0].p;
  ok(`pulse returns real counts (posts this week: ${pulse.posts_week})`, Number(pulse.posts_week) >= 3 && 'online' in pulse);

  // ---- cheer notification
  await asAdmin();
  const win = (await c.query(`insert into wins (user_id, type, text) values ($1, 'job', 'Got hired at a startup') returning id`, [match])).rows[0].id;
  await asUser(me);
  await c.query(`select toggle_win_cheer($1)`, [win]);
  await c.query(`select toggle_win_cheer($1)`, [win]);
  await c.query(`select toggle_win_cheer($1)`, [win]);
  await asAdmin();
  const cheers = (await c.query(`select count(*)::int n from notifications where user_id = $1 and icon = 'party-popper'`, [match])).rows[0].n;
  ok('a cheer notifies the winner once (re-cheering does not spam)', cheers === 1);

  // ---- grants
  await c.query(`set local role anon`);
  ok('anon cannot call explore RPCs', !!(await rejects(`select * from explore_people()`)));
  await asUser(me);
  ok('internal helper explore_blocked is not callable by clients', !!(await rejects(`select explore_blocked('a', 'b')`)));
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(`${passed} passed${failed ? ', FAILURES above' : ''}`);
process.exit(failed ? 1 : 0);
