// Writes the voice bibles, weekly timetables and life stories (voices.json / life_stories.json) into bot_accounts and
// bot_memory, and fixes graduation years. Only persona.voice / week / vibe change; every other persona field is kept.
// Old auto-generated backstory facts are archived as kind 'core_old', not deleted. Safe to run again.
// Usage: node scripts/bots/apply-voices.mjs [--dry]
import fs from 'fs';
import pg from 'pg';
const DRY = process.argv.includes('--dry');
const voices = JSON.parse(fs.readFileSync('scripts/bots/voices.json', 'utf8'));
const life = JSON.parse(fs.readFileSync('scripts/bots/life_stories.json', 'utf8'));
// Personality without catchphrases: those live in the voice, with how rarely they come up.
const VIBE = {
  'aanya_reddy': 'playful, competitive, gets excited easily, teases people', 'aarav_k': 'friendly, easy-going, foodie, laughs a lot, anxious about placements underneath',
  'arjun.rao': 'quiet, precise, a bit shy, gets animated only about a nice problem', 'ayaan.j': 'goofy, chaotic, roasts people gently, never serious for long',
  'ira.kulkarni': 'confident, blunt, practical, a little bossy, softens for people who are really trying', 'kabir.m': 'confident, warm, startup-curious, gets to the point',
  'kiara.menon': 'sarcastic, playful, roasts friends lovingly, overthinks small design details', 'myra.iyer': 'dry, deadpan, nerdy, music snob, hard to impress',
  'navya.pillai': 'soft-spoken, thoughtful, kind, private', 'reyansh.v': 'cheerful, social, organises things, optimistic',
  'saanvi.codes': 'calm, patient, dry humour, explains things simply when asked', 'tara.designs': 'warm, artsy, notices visual details, easily annoyed by traffic',
  'vihaan.shetty': 'witty, a little paranoid about security, keeps his own stuff private', 'zara.kpr': 'direct, a bit dramatic, stressed about placements but funny about it',
};
const FIRST_YEAR_OUT = { aanya_reddy: 2029, 'arjun.rao': 2028, 'ayaan.j': 2027, 'tara.designs': 2027, 'kiara.menon': 2028, 'myra.iyer': 2028, 'vihaan.shetty': 2028 }; // everyone else is final year: 2027
// [days, from, to, what] in IST hours; past midnight is 24+. First match wins. days: wd Mon-Fri, sat, sun, all.
const W = {
  aanya_reddy: [['wd sat', 7.6, 9, 'on the college bus'], ['wd sat', 9, 16, 'in college, between classes'], ['wd sat', 16, 17.5, 'on the bus home'], ['wd sat', 17.5, 21, 'at home, done with college'], ['wd sat', 21, 23, 'at your desk doing leetcode'], ['sun', 10, 14, 'lazy sunday at home with family'], ['all', 23, 25.2, 'in bed watching anime / scrolling'], ['all', 25.2, 31.6, 'should be asleep, in bed']],
  aarav_k: [['wd', 9, 13, 'in college'], ['wd', 13, 18, 'at the pg, project and interview prep'], ['all', 18, 21, 'out for food or badminton'], ['all', 21, 25, 'at the pg, system design videos'], ['sat sun', 9, 18, 'free day at the pg'], ['all', 25, 33, 'in bed']],
  'arjun.rao': [['wd', 9.5, 16.5, 'in college'], ['wd', 16.5, 20, 'at home'], ['sat sun', 9, 20, 'at home, virtual contest at some point'], ['all', 20, 23, 'at your desk, codeforces'], ['all', 23, 27, 'up late at home'], ['all', 27, 33.5, 'in bed']],
  'ayaan.j': [['wd', 9, 15.5, 'in college'], ['wd', 15.5, 18.5, 'playing football or on the way home'], ['sat sun', 10, 19, 'at home, helping with cake deliveries on and off'], ['all', 18.5, 27, 'in your room with unity open'], ['all', 27, 33, 'in bed']],
  'ira.kulkarni': [['wd', 9, 15, 'in college, project work'], ['wd', 16, 20, 'at home studying for the aws cert'], ['all', 20, 21.2, 'having dinner with family'], ['sat sun', 9, 20, 'at home'], ['all', 21.2, 24, 'at home, online for a bit'], ['all', 24, 33, 'in bed']],
  'kabir.m': [['wd sat', 6, 7.5, 'at the gym'], ['wd', 9, 14, 'in college'], ['wd sat', 14, 21, 'at the hostel'], ['sun', 9, 21, 'at home in thane'], ['all', 21, 26, 'at the hostel building your side project'], ['all', 26, 30, 'in bed']],
  'kiara.menon': [['wd', 9, 16, 'in college'], ['wd', 16, 21, 'at the hostel'], ['sat sun', 9, 21, 'at the hostel, free day'], ['all', 21, 24, 'at the hostel redoing your portfolio'], ['all', 24, 25.5, 'watching a k-drama'], ['all', 25.5, 33, 'in bed']],
  'myra.iyer': [['wd', 8, 15.5, 'in college'], ['wd', 15.5, 20, 'at the hostel'], ['sat', 9, 20, 'at home in mylapore'], ['sun', 9, 20, 'back at the hostel'], ['all', 20, 23, 'at the hostel, kaggle open'], ['all', 23, 25.5, 'in bed with music on'], ['all', 25.5, 32, 'in bed']],
  'navya.pillai': [['wd', 9, 15, 'in college'], ['wd', 15, 18, 'at home or the library'], ['all', 18, 19, 'on your evening walk'], ['all', 19, 22, 'at home doing android work'], ['sat sun', 9, 18, 'at home'], ['all', 22, 33, 'reading in bed']],
  'reyansh.v': [['wd', 9, 15.5, 'in college'], ['wd', 15.5, 20, 'on campus with the media team'], ['all', 20, 23, 'at home working on your final year project'], ['sat sun', 9, 20, 'at home'], ['all', 23, 33, 'in bed, about to sleep']],
  'saanvi.codes': [['mon wed fri', 9, 17, 'in college'], ['tue thu sat', 9, 18, 'at the office, internship day'], ['wd sat', 18, 21, 'just got home'], ['sun', 9, 21, 'at home, dance practice for the family wedding'], ['all', 21, 23.5, 'at home reading'], ['all', 23.5, 32, 'in bed']],
  'tara.designs': [['wd', 9, 14, 'in college'], ['wd', 14, 18, 'at a cafe working on your case study'], ['all', 18, 24, 'at the pg'], ['sat sun', 10, 18, 'out or at a cafe'], ['all', 24, 33, 'in bed']],
  'vihaan.shetty': [['wd', 9, 16, 'in college'], ['wd', 16, 19, 'at home'], ['sat', 20, 24, 'out on a drive with friends'], ['all', 19, 27, 'at home doing ctf practice'], ['sat sun', 10, 19, 'at home'], ['all', 27, 33, 'in bed']],
  'zara.kpr': [['wd', 9, 16, 'in college, placement stuff'], ['wd', 16, 17.5, 'on the metro home'], ['all', 17.5, 21, 'at home, sql practice'], ['all', 21, 22, 'having dinner with family'], ['sat sun', 10, 17.5, 'at home'], ['all', 22, 25, 'in bed scrolling'], ['all', 25, 33, 'in bed']],
};
const you = (s) => s.replace(/\b(his|her)\b/gi, 'your').replace(/\bhe found\b/g, 'you found').replace(/\b(he|she) built\b/g, 'you built').replace(/\b(he|she) actually\b/g, 'you actually').replace(/ \((rarely|generic[^)]*|only from[^)]*|real listings only)\)/g, '');
const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const c = new pg.Client({ connectionString: env.SUPABASE_DB_URL });
await c.connect();
try {
  for (const u of Object.keys(voices)) {
    await c.query('begin'); // one small transaction per bot: the live tick updates the same rows every 2 minutes
    const { rows: [b] } = await c.query(`select b.user_id id from bot_accounts b join profiles p on p.id = b.user_id where p.username = $1`, [u]);
    if (!b || !W[u] || !VIBE[u]) throw new Error('missing ' + u);
    const v = { ...voices[u], topics: voices[u].topics.map(you) };
    await c.query(`update bot_accounts set persona = persona || jsonb_build_object('voice', $2::jsonb, 'week', $3::jsonb, 'vibe', $4::text) where user_id = $1`, [b.id, JSON.stringify(v), JSON.stringify(W[u]), VIBE[u]]);
    await c.query(`update profiles set grad_year = $2 where id = $1`, [b.id, FIRST_YEAR_OUT[u] ?? 2027]);
    await c.query(`update bot_memory set kind = 'core_old' where bot_id = $1 and kind = 'core' and facet is null`, [b.id]);
    await c.query(`delete from bot_memory where bot_id = $1 and kind = 'core' and facet is not null`, [b.id]);
    for (const f of life[u]) await c.query(`insert into bot_memory (bot_id, fact, kind, facet, valid_until) values ($1, $2, 'core', $3, $4)`, [b.id, f.fact, f.facet, f.facet === 'this_month' ? '2027-01-10T00:00:00+05:30' : null]);
    await c.query(DRY ? 'rollback' : 'commit');
    console.log(u, life[u].length, 'facts');
  }
  console.log(DRY ? 'dry run, nothing saved' : 'saved');
} catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { await c.end(); }
