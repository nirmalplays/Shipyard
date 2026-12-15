// Admin tools (0019-0023) tests: IP capture and network bans, ads targeting and counting, announcements, overview,
// admins own every cosmetic. Throwaway users in a transaction that is always rolled back.
// Usage: node scripts/tests/admin.test.mjs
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
const as = async (id, ip) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query(`select set_config('request.headers', $1, true)`, [JSON.stringify(ip ? { 'cf-connecting-ip': ip, 'x-forwarded-for': `${ip}, 10.0.0.1` } : {})]);
  await c.query('set local role authenticated');
};
const owner = () => c.query('reset role');
const user = async (name, extra = {}) => {
  const id = crypto.randomUUID();
  await owner();
  await c.query(`insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
    values ($1, 'ad_' || substr(replace($1,'-',''),1,10), $2, $3, 'beginner', 'job', $4, '', now() - interval '5 days')`, [id, name, extra.stack ?? '{React}', extra.city ?? 'Chennai']);
  if (extra.admin) await c.query('update profiles set is_admin = true where id = $1', [id]);
  return id;
};

try {
  await c.query('begin');
  const admin = await user('Admin Test', { admin: true });
  const bad = await user('Bad Actor');
  const other = await user('Other Member', { stack: '{Python}', city: 'Pune' });

  // ---- IP capture + ban
  await as(bad, '203.0.113.9');
  await c.query(`insert into posts (author_id, type, body) values ($1, 'text', 'hello')`, [bad]);
  await as(admin, '198.51.100.1');
  const ips = (await one('select admin_member_ips($1) j', [bad])).j;
  ok('the server records the member\'s IP on posting', ips.some((x) => x.ip === '203.0.113.9'));
  await as(bad, '203.0.113.9');
  ok('members cannot list IPs', /Admins only/.test((await rejects('select admin_member_ips($1)', [bad])) ?? ''));
  ok('members cannot ban IPs', /Admins only/.test((await rejects(`select admin_ban_ip('1.1.1.1', 'x')`)) ?? ''));
  await as(admin, '198.51.100.1');
  await c.query(`select admin_ban_ip('203.0.113.9', 'spam ring', null)`);
  ok('admin bans the network', (await one('select admin_banned_ips() j')).j.some((x) => x.ip === '203.0.113.9'));
  await as(bad, '203.0.113.9');
  ok('a banned network cannot post', /network has been blocked/.test((await rejects(`insert into posts (author_id, type, body) values ($1, 'text', 'again')`, [bad])) ?? ''));
  ok('a banned network cannot send messages either', /network has been blocked/.test((await rejects(`insert into messages (conversation_id, sender_id, body) values ('pool', $1, 'hi')`, [bad])) ?? ''));
  await as(bad, '192.0.2.50');
  ok('the same account from another network is not caught by the IP ban (use an account ban for that)', !(await rejects(`insert into posts (author_id, type, body) values ($1, 'text', 'from home')`, [bad])));
  await as(admin, '198.51.100.1');
  await c.query(`select admin_unban_ip('203.0.113.9')`);
  await as(bad, '203.0.113.9');
  ok('unban restores access', !(await rejects(`insert into posts (author_id, type, body) values ($1, 'text', 'back')`, [bad])));

  // ---- ads
  await as(admin, '198.51.100.1');
  const otherName = (await one('select username from profiles where id = $1', [other])).username;
  const adAll = (await one(`select admin_save_ad($1::jsonb) id`, [JSON.stringify({ advertiser: 'Acme', headline: 'Acme is hiring interns', cta_url: 'https://acme.example', partner_username: otherName })])).id;
  const adReact = (await one(`select admin_save_ad($1::jsonb) id`, [JSON.stringify({ advertiser: 'ReactConf', headline: 'React meetup', target_stacks: ['React'] })])).id;
  await as(bad, '192.0.2.50');
  ok('members cannot create ads', /Admins only/.test((await rejects(`select admin_save_ad('{"advertiser":"x","headline":"yyyy"}'::jsonb)`)) ?? ''));
  const forBad = (await one('select ads_for_me() j')).j;
  ok('a React dev sees the everyone-ad and the React-targeted ad', forBad.some((a) => a.id === adAll) && forBad.some((a) => a.id === adReact));
  ok('collab ads carry the partner creator', forBad.find((a) => a.id === adAll)?.partner_username === otherName);
  await as(other, '192.0.2.77');
  const forOther = (await one('select ads_for_me() j')).j;
  ok('targeting: a Python dev in Pune does not get the React ad', forOther.some((a) => a.id === adAll) && !forOther.some((a) => a.id === adReact));
  await as(bad, '192.0.2.50');
  await c.query(`select record_ad_event($1, 'view')`, [adAll]);
  await c.query(`select record_ad_event($1, 'view')`, [adAll]);
  await c.query(`select record_ad_event($1, 'click')`, [adAll]);
  await owner();
  const st = await one('select impressions, clicks from ad_campaigns where id = $1', [adAll]);
  ok('one impression per member per day, clicks counted', st.impressions === 1 && st.clicks === 1);
  await as(admin, '198.51.100.1');
  await c.query(`select admin_set_ad_status($1, 'paused')`, [adAll]);
  await as(bad, '192.0.2.50');
  ok('paused ads stop showing', !(await one('select ads_for_me() j')).j.some((a) => a.id === adAll));

  // ---- announcements, overview, cosmetics
  await as(admin, '198.51.100.1');
  const ann = (await one(`select admin_announce('hackathon', 'Shipyard Hack Week', 'Build something in 7 days', 'shipyard.dev/hack', true) id`)).id;
  await owner();
  const post = await one('select pinned, flair, link from posts where id = $1', [ann]);
  ok('announcement is a pinned, labelled post with a normalised link', post.pinned && post.flair === 'Hackathon' && post.link === 'https://shipyard.dev/hack');
  ok('announcement notifies members', (await one(`select count(*)::int n from notifications where user_id = $1 and href = $2`, [other, '/post/' + ann])).n === 1);
  await as(bad, '192.0.2.50');
  ok('members cannot announce', /Admins only/.test((await rejects(`select admin_announce('announcement', 'Fake news here', '', null, true)`)) ?? ''));
  ok('members cannot read the overview', /Admins only/.test((await rejects('select admin_overview()')) ?? ''));
  await as(admin, '198.51.100.1');
  ok('admin overview counts members', (await one('select admin_overview() j')).j.members >= 3);
  const mine = (await one('select my_cosmetics() j')).j;
  ok('admins own every cosmetic', mine.length > 0 && mine.every((x) => x.owned));
  await owner();
  // Frames/effects are free for all now; staff-only titles are the locked items.
  const fx = (await one(`select id from cosmetics where type = 'title' and unlock_kind = 'admin' order by sort limit 1`))?.id;
  await as(admin, '198.51.100.1');
  await c.query(`select equip_cosmetic('title', $1)`, [fx]);
  ok('admin can equip a locked title', (await one('select equipped_title from profiles where id = $1', [admin])).equipped_title === fx);
  await as(bad, '192.0.2.50');
  ok('members cannot equip locked items', /haven't unlocked/.test((await rejects(`select equip_cosmetic('title', $1)`, [fx])) ?? ''));
} catch (e) {
  failed++;
  console.error('  ✗ crashed:', e.message);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} admin check(s) failed.` : '\nAll admin checks passed.');
process.exit(failed ? 1 : 0);
