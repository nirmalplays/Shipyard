// Live test of the "interview" Edge Function: a temporary confirmed user runs a short coding interview with scripted
// answers and a code submission, gets a scorecard, and is deleted afterwards. Uses real AI calls (about 8 requests).
// Usage: node scripts/tests/interview.live.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const f of ['.env.local', '.env']) {
  for (const line of fs.readFileSync(path.join(root, f), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) process.env[m[1]] ??= m[2].trim();
  }
}
const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const ref = URL_.match(/https:\/\/([a-z0-9]+)\./)[1];
const keys = await (await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys`, { headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` } })).json();
const SERVICE = keys.find((k) => k.name === 'service_role')?.api_key;
if (!SERVICE) throw new Error('no service key');

let failed = 0;
const ok = (label, cond, extra = '') => {
  if (!cond) failed++;
  console.log(cond ? '  ✓' : '  ✗', label, extra);
};
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const email = `ivx_${crypto.randomUUID().slice(0, 8)}@example.com`;
const password = crypto.randomUUID();
const { data: created, error: ce } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (ce) throw ce;
const uid = created.user.id;
try {
  await admin.from('profiles').upsert({ id: uid, username: 'ivx_' + uid.slice(0, 8).replace(/-/g, ''), name: 'Ivy Tester', stack: ['Python', 'React'], experience: 'beginner', goal: 'job', city: 'Chennai', college: '' });
  const u = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { error: se } = await u.auth.signInWithPassword({ email, password });
  if (se) throw se;
  const call = async (body) => {
    const { data, error } = await u.functions.invoke('interview', { body });
    if (error) {
      let msg = error.message;
      try {
        msg = (await error.context.json()).error ?? msg;
      } catch {}
      throw new Error(msg);
    }
    return data;
  };

  const s = await call({ action: 'start', role: 'sde', roleTitle: 'Software Engineer (SDE)', topics: ['Arrays and strings', 'Algorithms'], level: 'Fresher', kind: 'coding', lang: 'python' });
  ok('start returns an id and an opening line', !!s.id && s.say.length > 10, `\n     AI: ${s.say}`);

  const answers = [
    'Hi! I am a final year CS student. I built a React expense tracker with a Python Flask backend and SQLite.',
    'Sure, I am ready for the coding problem.',
  ];
  let task = s.task;
  for (const a of answers) {
    const r = await call({ action: 'reply', id: s.id, text: a });
    console.log(`     ME: ${a}\n     AI: ${r.say}`);
    task = r.task ?? task;
  }
  ok('a coding task was given', !!task?.prompt, task ? `\n     TASK: ${task.title}: ${task.prompt.slice(0, 200)}` : '');

  const code = `def solve(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i\n    return []`;
  const r2 = await call({ action: 'reply', id: s.id, text: 'Here is my solution. I use a hash map so it is one pass.', code, lang: 'python' });
  ok('code submission gets a review / follow-up', r2.say.length > 10, `\n     AI: ${r2.say}`);
  const r3 = await call({ action: 'reply', id: s.id, text: 'Time is O(n) and space is O(n). For an empty list it returns an empty list.' });
  console.log(`     AI: ${r3.say}`);

  const { data: rows } = await u.from('interviews').select('id, status, turns').eq('id', s.id);
  ok('member can read their own interview (RLS)', rows?.length === 1 && rows[0].turns.length >= 8);

  const f = await call({ action: 'finish', id: s.id });
  ok('finish returns a scorecard', f.report && typeof f.report.overall === 'number' && f.report.dimensions.length > 0);
  if (f.report) console.log('     REPORT:', JSON.stringify(f.report, null, 1).slice(0, 1800));

  let threw = false;
  try {
    await call({ action: 'reply', id: s.id, text: 'one more' });
  } catch {
    threw = true;
  }
  ok('replies after the end are refused', threw);

  const other = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { data: anonRows } = await other.from('interviews').select('id').eq('id', s.id);
  ok('signed-out clients cannot read interviews', !anonRows?.length);
} finally {
  await admin.from('interviews').delete().eq('user_id', uid);
  await admin.from('profiles').delete().eq('id', uid);
  await admin.auth.admin.deleteUser(uid);
}
console.log(failed ? `\n${failed} interview checks FAILED` : '\nAll interview checks passed.');
process.exit(failed ? 1 : 0);
