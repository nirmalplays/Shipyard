// Opportunities (0009): posting validation, rate limit, scam auto-flag, report auto-hide, RLS, private applies,
// comments, hackathon teams, match notifications, admin moderation.
// Runs as throwaway users inside one transaction that is ROLLED BACK. Usage: node scripts/tests/opportunities.test.mjs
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
  console.log(cond ? '  ✓' : '  ✗', label);
  if (!cond) failed++;
};
let sp = 0;
/** Runs a query that must fail; returns the error message (or null if it unexpectedly succeeded). */
async function fails(sql, params) {
  const name = `s${++sp}`;
  await c.query(`savepoint ${name}`);
  try {
    await c.query(sql, params);
    await c.query(`release savepoint ${name}`);
    return null;
  } catch (e) {
    await c.query(`rollback to savepoint ${name}`);
    return e.message;
  }
}
async function as(uid) {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })]);
  await c.query('set local role authenticated');
}
async function asAdminDb() {
  await c.query('reset role');
}
async function mkUser(tag, { days = 10, rep = 0, stack = '{React,Node.js}', admin = false } = {}) {
  const id = crypto.randomUUID();
  await asAdminDb();
  await c.query(
    `insert into profiles (id, username, name, stack, created_at, rep, is_admin)
     values ($1, 'oq_' || substr(replace($1, '-', ''), 1, 12), $2, $3, now() - make_interval(days => $4), $5, $6)`,
    [id, `Opp ${tag}`, stack, days, rep, admin],
  );
  return id;
}
const base = (o = {}) => ({
  type: 'internship',
  title: 'Frontend intern (React)',
  org_name: 'Acme Labs',
  org_website: 'https://acmelabs.dev',
  description: 'Build dashboards in React with our small team. Mentorship, real code reviews, 3 months, remote friendly.',
  skills: ['React', 'TypeScript'],
  city: '',
  work_mode: 'remote',
  comp_min: 10000,
  comp_max: 15000,
  currency: 'INR',
  comp_unit: 'month',
  experience: 'fresher',
  apply_url: 'https://acmelabs.dev/careers/intern',
  ...o,
});
const post = async (o, id = null) => (await c.query('select post_opportunity($1::jsonb, $2) r', [JSON.stringify(o), id])).rows[0].r;
const see = async (id) => (await c.query('select count(*)::int n from opportunities where id = $1', [id])).rows[0].n === 1;
const feedOne = async (id) => (await c.query('select * from opportunity_feed(p_id => $1)', [id])).rows[0];

try {
  await c.query('begin');
  const poster = await mkUser('poster', { days: 3 });
  const fresh = await mkUser('fresh', { days: 0 });
  const viewer = await mkUser('viewer', { stack: '{React,TypeScript}' });
  const r1 = await mkUser('r1');
  const r2 = await mkUser('r2');
  const r3 = await mkUser('r3');
  const newbie = await mkUser('newbie', { days: 0 });
  const admin = await mkUser('admin', { admin: true });

  console.log('posting + validation');
  await as(fresh);
  ok('account under 24 h cannot post', /24 hours/.test(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base())])));
  await as(poster);
  ok('pay range or "unpaid" is required', /pay or stipend/.test(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base({ comp_min: null, comp_max: null }))])));
  ok('apply link or email is required', /apply link/.test(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base({ apply_url: null }))])));
  ok('apply link must be a full https link', /full link/.test(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base({ apply_url: 'acme.dev' }))])));
  ok('short description refused', /40 characters/.test(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base({ description: 'Short.' }))])));
  ok('hackathon needs dates', /start and an end/.test(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base({ type: 'hackathon' }))])));
  ok('t.me links refused by check_content', !!(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base({ apply_url: 'https://t.me/acmehr' }))])));

  const clean = await post(base());
  ok(`clean post is open (flags ${JSON.stringify(clean.flags)})`, clean.status === 'open' && clean.flags.length === 0);
  const noFee = await post(base({ title: 'Hackathon: Build for Bharat', type: 'hackathon', comp_min: 50000, comp_max: 50000, comp_unit: 'prize', starts_at: new Date(Date.now() + 5 * 864e5).toISOString(), ends_at: new Date(Date.now() + 7 * 864e5).toISOString(), team_max: 4, description: 'A 48 hour online hackathon. No registration fee, open to every student. Prizes for the top 3 teams.' }));
  ok('"No registration fee" is not flagged', noFee.status === 'open');

  console.log('scam auto-flag');
  const fee = await post(base({ title: 'Data entry intern', description: 'Selected candidates must pay a registration fee of Rs 499 before joining. Work from anywhere.' }));
  ok(`registration fee → review ${JSON.stringify(fee.flags)}`, fee.status === 'review' && fee.flags.includes('asks_payment'));
  const tg = await post(base({ title: 'React developer wanted', description: 'Message our HR on Telegram @acmehr to get the job details and start today itself.' }));
  ok(`Telegram-only contact → review ${JSON.stringify(tg.flags)}`, tg.status === 'review' && tg.flags.includes('messenger_contact'));
  const brand = await post(base({ title: 'Google SDE fresher hiring', org_name: 'Google', org_website: null, apply_url: null, apply_email: 'google.hr.india@gmail.com' }));
  ok(`big company + gmail → review ${JSON.stringify(brand.flags)}`, brand.status === 'review' && brand.flags.includes('personal_email_brand'));
  ok('6th post in a day is rate limited', /5 opportunities a day/.test(await fails('select post_opportunity($1::jsonb)', [JSON.stringify(base({ title: 'One more' }))])));
  const crypto2 = await (async () => {
    await as(r1);
    return post(base({ type: 'gig', title: 'Crypto trading assistant', description: 'Manage a USDT trading account for our clients. Daily payout guaranteed, no experience needed at all.', comp_unit: 'project' }));
  })();
  ok(`crypto gig → review ${JSON.stringify(crypto2.flags)}`, crypto2.status === 'review' && crypto2.flags.includes('crypto'));
  const pay = await post(base({ title: 'Remote typing intern', comp_min: 200000, comp_max: 300000 }));
  ok(`unrealistic intern stipend → review ${JSON.stringify(pay.flags)}`, pay.status === 'review' && pay.flags.includes('unrealistic_pay'));
  const edited = await (async () => {
    await as(poster);
    return post(base({ description: 'Build dashboards in React. A refundable security deposit of Rs 2000 is required to receive the laptop.' }), clean.id);
  })();
  ok('editing scam words into an open post sends it to review', edited.status === 'review');

  console.log('RLS: review posts');
  await as(viewer);
  ok('others cannot see a review post (table)', !(await see(fee.id)));
  ok('others cannot see a review post (feed by id)', !(await feedOne(fee.id)));
  ok('others see the open hackathon', await see(noFee.id));
  await as(poster);
  const mine = await feedOne(fee.id);
  ok('poster sees own review post with flags', mine?.status === 'review' && mine.risk_flags.includes('asks_payment'));
  await as(admin);
  ok('admin sees review post', await see(fee.id));
  const queue = (await c.query(`select id from opportunity_feed(p_scope => 'review')`)).rows.map((r) => r.id);
  ok('admin review queue lists it', queue.includes(fee.id));
  await c.query(`select moderate_opportunity($1, 'approve')`, [tg.id]);
  await as(viewer);
  ok('approved post becomes visible', await see(tg.id));

  console.log('reports → auto-hide');
  await as(poster);
  ok('cannot report own post', /own post/.test(await fails(`select report_opportunity($1, 'Asks for money')`, [noFee.id])));
  for (const u of [r1, r2]) {
    await as(u);
    await c.query(`select report_opportunity($1, 'Asks for money')`, [noFee.id]);
  }
  await as(r1);
  ok('duplicate report refused', /already reported/.test(await fails(`select report_opportunity($1, 'again')`, [noFee.id])));
  await as(newbie);
  await c.query(`select report_opportunity($1, 'Fake')`, [noFee.id]);
  await as(viewer);
  ok('2 real reports + 1 brand-new account: still visible', await see(noFee.id));
  await as(r3);
  await c.query(`select report_opportunity($1, 'Fake company')`, [noFee.id]);
  await as(viewer);
  ok('3rd distinct report hides it from others', !(await see(noFee.id)));
  await as(poster);
  ok('poster still sees it as hidden', (await feedOne(noFee.id))?.status === 'hidden');
  ok('hidden post cannot be edited', /under moderation/.test(await fails('select post_opportunity($1::jsonb, $2)', [JSON.stringify(base()), noFee.id])));

  console.log('engagement: applies private, saves, comments');
  await as(viewer);
  await c.query(`select mark_opportunity_applied($1, 'applied')`, [tg.id]);
  await c.query(`select save_opportunity($1, true)`, [tg.id]);
  const mineApplies = (await c.query('select * from my_opportunity_applies()')).rows;
  ok('my_opportunity_applies returns my apply', mineApplies.length === 1 && mineApplies[0].opportunity_id === tg.id && mineApplies[0].status === 'applied');
  await c.query(`select mark_opportunity_applied($1, 'interview')`, [tg.id]);
  ok('tracker status update', (await c.query('select status from my_opportunity_applies()')).rows[0].status === 'interview');
  const vf = await feedOne(tg.id);
  ok(`feed: saved + my_apply + match ${vf.match}%`, vf.saved && vf.my_apply === 'interview' && vf.match === 100);
  await as(r2);
  ok('applies are private to their owner', (await c.query('select count(*)::int n from opportunity_applies where opportunity_id = $1', [tg.id])).rows[0].n === 0);
  ok('saves are private to their owner', (await c.query('select count(*)::int n from opportunity_saves where opportunity_id = $1', [tg.id])).rows[0].n === 0);
  ok('applicant count is real (1)', (await feedOne(tg.id)).applicants === 1);
  ok('poster trust info', (await c.query('select opportunity_poster_trust($1) t', [poster])).rows[0].t.account_days === 3);
  await c.query(`select comment_opportunity($1, 'Is this open to 2025 graduates?')`, [tg.id]);
  ok('comment saved', (await feedOne(tg.id)).comments === 1);
  ok('comment pushing to WhatsApp is refused', /Telegram, WhatsApp/.test(await fails(`select comment_opportunity($1, 'msg me on whatsapp for the real job')`, [tg.id])));
  ok('comment asking for a fee is refused', !!(await fails(`select comment_opportunity($1, 'You need to pay a registration fee of Rs 300 first')`, [tg.id])));
  await as(newbie);
  ok('cannot comment on a hidden post', !!(await fails(`select comment_opportunity($1, 'hello there')`, [noFee.id])));

  console.log('hackathon teams');
  await as(admin);
  await c.query(`select moderate_opportunity($1, 'approve')`, [noFee.id]);
  await as(r1);
  const team = (await c.query(`select create_hackathon_team($1, 'Night Owls', 'Need a backend dev', '{Node.js}', 3) id`, [noFee.id])).rows[0].id;
  await as(r2);
  await c.query(`select request_join_team($1, 'I do Node + Postgres')`, [team]);
  await as(r1);
  const teams = (await c.query('select * from hackathon_teams($1)', [noFee.id])).rows;
  ok('leader sees the pending request', teams[0].requests.length === 1);
  await c.query('select respond_team_request($1, $2, true)', [team, r2]);
  await as(r3);
  const t2 = (await c.query('select * from hackathon_teams($1)', [noFee.id])).rows[0];
  ok('team has 2 members; others don\'t see requests', t2.members.length === 2 && t2.requests.length === 0);
  ok('team only on hackathons', !!(await fails(`select create_hackathon_team($1, 'X team', '', '{}', 3)`, [tg.id])));

  console.log('notifications + moderation');
  await asAdminDb();
  const before = (await c.query(`select count(*)::int n from notifications where user_id = $1 and href = '/opportunities/' || $2`, [viewer, noFee.id])).rows[0].n;
  ok('approve notified the matching member (viewer)', before === 1);
  const trusted = await mkUser('trusted', { days: 30, rep: 100 });
  await as(trusted);
  const tp = await post(base({ title: 'Junior React developer', type: 'job', comp_min: 25000, comp_max: 40000 }));
  await asAdminDb();
  ok('trusted poster: matches notified right away', (await c.query(`select count(*)::int n from notifications where user_id = $1 and href = '/opportunities/' || $2`, [viewer, tp.id])).rows[0].n === 1);
  const cap = (await c.query(`select count(*)::int n from opportunity_notifications where user_id = $1`, [viewer])).rows[0].n;
  ok(`per-user daily cap respected (${cap} ≤ 3)`, cap <= 3);
  await as(admin);
  await c.query(`select moderate_opportunity($1, 'remove', 'Asked applicants for money')`, [tg.id]);
  await asAdminDb();
  ok('removed: applicant got a safety alert', (await c.query(`select count(*)::int n from notifications where user_id = $1 and text like 'Safety alert%'`, [viewer])).rows[0].n === 1);
  ok('removed: poster got a strike', (await c.query('select count(*)::int n from strikes where user_id = $1', [poster])).rows[0].n === 1);
  await as(viewer);
  ok('removed post invisible to others', !(await see(tg.id)));
  ok('tracker keeps removed post with status', (await c.query('select opportunity_status from my_opportunity_applies()')).rows[0].opportunity_status === 'removed');
  await as(viewer);
  ok('non-admin cannot moderate', /admins only/.test(await fails(`select moderate_opportunity($1, 'approve')`, [fee.id])));
  await as(poster);
  await c.query(`update opportunities set status = 'open', verified_org = true where id = $1`, [fee.id]);
  ok('RLS: poster cannot self-approve via table update', (await feedOne(fee.id)).status === 'review');
  await asAdminDb();
  ok('expiry job runs', typeof (await c.query('select opportunities_job() n')).rows[0].n === 'number');
} catch (e) {
  console.error('ERROR', e.message);
  failed++;
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exitCode = failed ? 1 : 0;
