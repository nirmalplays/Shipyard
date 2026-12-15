// Rewards (0010): badges, ranks, cosmetics, leaderboards, ambassadors. Runs as throwaway users inside one
// transaction that is always rolled back. Usage: node scripts/tests/rewards.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import pg from 'pg';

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
const q = async (sql, params) => (await c.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
const asAdmin = () => c.query('reset role');
const asUser = async (id) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query('set local role authenticated');
};
const rejects = async (sql, params) => {
  try {
    await c.query('savepoint s');
    await c.query(sql, params);
    await c.query('release savepoint s');
    return null;
  } catch (e) {
    await c.query('rollback to savepoint s');
    return e.message;
  }
};
const newUser = async (name, opts = {}) => {
  const id = crypto.randomUUID();
  await asAdmin();
  await c.query(
    `insert into profiles (id, username, name, stack, college, created_at, last_seen_at) values ($1, $2, $3, '{React}', $4, $5, $6)`,
    [id, 'rw_' + id.slice(0, 8), name, opts.college ?? 'Test Institute of Rewards', opts.createdAt ?? new Date(), opts.lastSeen ?? new Date()],
  );
  return id;
};

try {
  await c.query('begin');
  const A = await newUser('Ambassador Amy');
  const B = await newUser('Helper Hari');
  const ADMIN = await newUser('Admin Ada');
  await asAdmin();
  await c.query('update profiles set is_admin = true where id = $1', [ADMIN]);

  // ---- pure rules
  const ranks = await one(`select rank_for(249, 0) a, rank_for(250, 0) b, rank_for(1000, 0) c, rank_for(3000, 0) d, rank_for(3000, 1) e`);
  ok(`rank_for: ${Object.values(ranks).join(' / ')}`, ranks.a === 'Rookie' && ranks.b === 'Silver' && ranks.c === 'Gold' && ranks.d === 'Gold' && ranks.e === 'Elite');
  const tiers = await one(`select ambassador_tier_for(24, 2, 0) a, ambassador_tier_for(25, 1, 0) b, ambassador_tier_for(25, 2, 0) c,
    ambassador_tier_for(75, 5, 21) d, ambassador_tier_for(75, 5, 20) e, ambassador_tier_for(200, 10, 6) f, ambassador_tier_for(200, 10, 5) g`);
  ok(`ambassador benchmarks: ${Object.values(tiers).join(' / ')}`,
    tiers.a === 'ambassador' && tiers.b === 'ambassador' && tiers.c === 'bronze' && tiers.d === 'bronze' && tiers.e === 'silver' && tiers.f === 'silver' && tiers.g === 'gold');
  const mt = await one(`select mentor_tier_for('submentor', false, 0, 0) a, mentor_tier_for('mentor', false, 2, 50) b, mentor_tier_for('mentor', false, 3, 10) c, mentor_tier_for('mentor', false, 6, 50) d, mentor_tier_for('none', true, 0, 0) e`);
  ok(`mentor tiers: ${Object.values(mt).join(' / ')}`, mt.a === 'submentor' && mt.b === 'mentor' && mt.c === 'gold' && mt.d === 'master' && mt.e === 'submentor');

  // ---- no self-awarding
  await asUser(A);
  ok('cannot insert own badges', !!(await rejects(`insert into user_badges (user_id, badge_id) values ($1, 'rank_elite')`, [A])));
  ok('cannot insert own cosmetics', !!(await rejects(`insert into user_cosmetics (user_id, cosmetic_id) values ($1, 'frame_elite')`, [A])));
  await c.query(`update profiles set equipped_frame = 'frame_elite', title = 'Shipyard Team', badges = '{Elite}', pro_until = now() + interval '1 year', ambassador_tier = 'gold' where id = $1`, [A]);
  const pr = await one('select equipped_frame, title, badges, pro_until, ambassador_tier from profiles where id = $1', [A]);
  ok('direct profile writes to frame/title/badges/Pro/tier are ignored', pr.equipped_frame === null && pr.title === '' && pr.badges.length === 0 && pr.pro_until === null && pr.ambassador_tier === null);
  ok('cannot call evaluate_badges directly', /permission denied/.test((await rejects(`select evaluate_badges($1)`, [A])) ?? ''));
  ok('non-admin cannot grant badges', /Admins only/.test((await rejects(`select admin_grant_badge($1, 'rank_elite')`, [A])) ?? ''));
  ok('non-admin cannot grant Pro', /Admins only/.test((await rejects(`select admin_grant_pro($1, 30, 'me')`, [A])) ?? ''));

  // ---- equip validation
  // Frames and effects are free for everyone now; titles are what stays locked (e.g. staff-only titles).
  const lockedTitle = (await one(`select id from cosmetics where type = 'title' and unlock_kind = 'admin' order by sort limit 1`))?.id;
  ok('cannot equip a locked title', !!lockedTitle && /haven't unlocked/.test((await rejects(`select equip_cosmetic('title', $1)`, [lockedTitle])) ?? ''));
  ok('cannot equip into the wrong slot', !!(await rejects(`select equip_cosmetic('avatar_frame', 'cover_grid')`)));
  await c.query(`select equip_cosmetic('profile_cover', 'cover_grid')`);
  ok('default cover can be equipped', (await one('select equipped_cover from profiles where id = $1', [A])).equipped_cover === 'cover_grid');

  // ---- awarding from real data
  await asAdmin();
  await c.query('update profiles set login_streak = 7, best_login_streak = 7 where id = $1', [A]);
  ok('7-day streak awards the badge and the Bronze Ring', !!(await one(`select 1 x from user_badges where user_id = $1 and badge_id = 'streak_7'`, [A])) &&
    !!(await one(`select 1 x from user_cosmetics where user_id = $1 and cosmetic_id = 'frame_bronze'`, [A])));
  ok('profiles.badges stays in sync (legacy name)', (await one('select badges from profiles where id = $1', [A])).badges.includes('7-day streak'));
  await asUser(A);
  await c.query(`select equip_cosmetic('avatar_frame', 'frame_bronze')`);
  ok('earned frame can be equipped', (await one('select equipped_frame from profiles where id = $1', [A])).equipped_frame === 'frame_bronze');
  const post = (await one(`insert into posts (author_id, body) values ($1, 'How do I memoise a selector?') returning id`, [A])).id;
  ok('first post awards First Post + a notification', !!(await one(`select 1 x from user_badges where user_id = $1 and badge_id = 'first_post'`, [A])) &&
    !!(await one(`select 1 x from notifications where user_id = $1 and text like 'Badge unlocked: First Post%'`, [A])));
  await c.query(`select toggle_post_reaction($1, 'helpful')`, [post]);
  ok('your own Helpful reaction does not count', !(await one(`select 1 x from user_badges where user_id = $1 and badge_id = 'first_helpful'`, [A])));
  await asUser(B);
  await c.query(`select toggle_post_reaction($1, 'helpful')`, [post]);
  ok('a Helpful from someone else awards First Helpful', !!(await one(`select 1 x from user_badges where user_id = $1 and badge_id = 'first_helpful'`, [A])));

  // ---- ambassadors: apply, approve, codes, referrals, events, benchmark tiers
  await asUser(A);
  ok('application needs a real reason', /30 to 800/.test((await rejects(`select apply_ambassador('Test Institute of Rewards', 'pls')`)) ?? ''));
  const app = (await one(`select apply_ambassador('Test Institute of Rewards', 'I run the coding club and can host weekly build nights on campus.') id`)).id;
  ok('second pending application refused', /being reviewed/.test((await rejects(`select apply_ambassador('X College', 'I run the coding club and can host weekly build nights on campus.')`)) ?? ''));
  ok('applicant cannot approve themselves', /Admins only/.test((await rejects(`select review_ambassador($1, true)`, [app])) ?? ''));
  await asUser(ADMIN);
  ok('admin sees the application', (await one('select ambassador_admin() a')).a.applications.some((x) => x.id === app));
  await c.query(`select review_ambassador($1, true)`, [app]);
  await asUser(A);
  let me = (await one('select my_ambassador() m')).m;
  ok(`approved: ${me.codes.length} invite codes, tier ${me.ambassador?.tier}`, me.status === 'active' && me.codes.length === 50 && me.ambassador.tier === 'ambassador');
  ok('base ambassador gets the badge and the title, not the banner', !!(await one(`select 1 x from user_badges where user_id = $1 and badge_id = 'ambassador'`, [A])) &&
    !!(await one(`select 1 x from user_cosmetics where user_id = $1 and cosmetic_id = 'title_ambassador'`, [A])) &&
    !(await one(`select 1 x from user_cosmetics where user_id = $1 and cosmetic_id = 'banner_amb_bronze'`, [A])));
  await c.query(`select equip_cosmetic('title', 'title_ambassador')`);
  ok('equipping a title sets the profile title', (await one('select title from profiles where id = $1', [A])).title === 'Campus Ambassador');

  const code = me.codes[0].code;
  ok('cannot redeem your own code', /own code/.test((await rejects(`select redeem_invite_code($1)`, [code])) ?? ''));
  const D = await newUser('New Dev');
  await asUser(D);
  await c.query(`select redeem_invite_code($1)`, [code]);
  ok('new member redeems a code → referral recorded', !!(await one(`select 1 x from referrals where referred_id = $1 and referrer_id = $2`, [D, A])));
  ok('a code works once per member', /already used/.test((await rejects(`select redeem_invite_code($1)`, [me.codes[1].code])) ?? ''));
  const OLD = await newUser('Old Member', { createdAt: new Date(Date.now() - 30 * 86400_000) });
  await asUser(OLD);
  ok('old accounts cannot redeem codes', /first 14 days/.test((await rejects(`select redeem_invite_code($1)`, [me.codes[2].code])) ?? ''));

  // 25 referred members who joined 20 days ago and are still active today.
  await asAdmin();
  for (let i = 0; i < 25; i++) {
    const r = await newUser(`Referred ${i}`, { createdAt: new Date(Date.now() - 20 * 86400_000), lastSeen: new Date() });
    await c.query(`insert into referrals (referred_id, referrer_id, code) values ($1, $2, null)`, [r, A]);
  }
  const repBefore = (await one('select rep from profiles where id = $1', [A])).rep;
  const job = (await one('select rewards_nightly_job() j')).j;
  const repAfter = (await one('select rep from profiles where id = $1', [A])).rep;
  ok(`nightly job activates 14-day referrals (+10 Rep each): ${job.referrals_activated}, Rep +${repAfter - repBefore}`, job.referrals_activated >= 25 && repAfter - repBefore === 250);
  ok('25 active referrals but 0 events is still not Bronze', (await one('select tier from ambassadors where user_id = $1', [A])).tier === 'ambassador');

  await asUser(A);
  const today = (await one(`select today_ist()::text d`)).d;
  ok('events must have happened', /already happened/.test((await rejects(`select log_ambassador_event('Future meetup', today_ist() + 3, 10)`)) ?? ''));
  const e1 = (await one(`select log_ambassador_event('Build night #1', $1::date, 40, 'https://example.com/e1') id`, [today])).id;
  const e2 = (await one(`select log_ambassador_event('Mock interview evening', $1::date, 25) id`, [today])).id;
  ok('ambassador cannot verify their own event', /Admins only/.test((await rejects(`select verify_ambassador_event($1, true)`, [e1])) ?? ''));
  await asUser(ADMIN);
  await c.query(`select verify_ambassador_event($1, true)`, [e1]);
  ok('1 verified event: still not Bronze', (await one('select tier from ambassadors where user_id = $1', [A])).tier === 'ambassador');
  await c.query(`select verify_ambassador_event($1, true)`, [e2]);
  const amb = await one('select a.tier, p.ambassador_tier, p.pro_until > now() pro from ambassadors a join profiles p on p.id = a.user_id where a.user_id = $1', [A]);
  ok(`25 active + 2 events → Bronze (${amb.tier}), Pro granted`, amb.tier === 'bronze' && amb.ambassador_tier === 'bronze' && amb.pro === true);
  ok('Bronze unlocks the Bronze banner and badge', !!(await one(`select 1 x from user_cosmetics where user_id = $1 and cosmetic_id = 'banner_amb_bronze'`, [A])) &&
    !!(await one(`select 1 x from user_badges where user_id = $1 and badge_id = 'ambassador_bronze'`, [A])));
  await asUser(A);
  ok('Silver Ambassador frame cannot be equipped', !!(await rejects(`select equip_cosmetic('avatar_frame', 'frame_amb_silver')`)));

  // ---- leaderboards, profile, badge board, activity
  const rep = await q(`select * from leaderboard('rep', 'all', 'everyone', 50)`);
  ok('Rep leaderboard (all time) includes the ambassador with real Rep', rep.some((r) => r.user_id === A && Number(r.score) === repAfter));
  const week = await q(`select * from leaderboard('rep', 'week', 'everyone', 50)`);
  ok('Rep leaderboard (week) sums real rep_events', week.some((r) => r.user_id === A && Number(r.score) >= 250));
  const helpers = await q(`select * from leaderboard('helpers', 'all', 'everyone', 50)`);
  ok('Helpers leaderboard counts the Helpful post', helpers.some((r) => r.user_id === A && Number(r.score) === 1));
  const ambs = await q(`select * from leaderboard('ambassadors', 'season', 'everyone', 50)`);
  ok('Ambassador leaderboard shows active referrals', ambs.some((r) => r.user_id === A && Number(r.score) === 25));
  const colleges = await q(`select * from college_leaderboard('all')`);
  ok('College leaderboard sums member Rep', colleges.some((r) => r.college === 'Test Institute of Rewards' && Number(r.score) >= 250 && r.mine));
  const rp = (await one('select reward_profile($1) p', [A])).p;
  ok(`reward_profile: ${rp.rank} → ${rp.next_rank}, ${rp.need_rep} Rep to go, ${rp.badges} badges`, rp.rank === 'Silver' && rp.next_rank === 'Gold' && rp.need_rep === 1000 - repAfter);
  const board = (await one('select badge_board($1) b', [A])).b;
  ok('badge board lists earned and locked badges with progress', board.some((b) => b.id === 'first_post' && b.earned_at) && board.some((b) => b.id === 'helper_10' && !b.earned_at && Number(b.current) === 1 && b.target === 10));
  const cos = (await one('select my_cosmetics() c')).c;
  ok('my_cosmetics marks owned + equipped', cos.some((x) => x.id === 'frame_bronze' && x.owned && x.equipped) && cos.some((x) => x.id === 'frame_elite' && !x.owned));
  await asUser(B);
  const act = await q(`select * from activity_days($1, 30)`, [A]);
  ok('activity heatmap has real activity for the post day', act.some((r) => Number(r.n) >= 1));
  const actD = await q(`select * from activity_days($1, 30)`, [D]);
  ok('no invented activity for a member who did nothing', actD.length === 0);
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
process.exit(failed ? 1 : 0);
