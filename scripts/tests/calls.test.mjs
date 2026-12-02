// In-app calls (0017) tests: who can call, ringing, accept / decline / missed, call log lines, LiveKit room access.
// Throwaway users in a transaction that is always rolled back. Usage: node scripts/tests/calls.test.mjs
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
const as = async (id) => {
  await c.query('reset role');
  await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await c.query('set local role authenticated');
};
const owner = () => c.query('reset role');
const user = async (name) => {
  const id = crypto.randomUUID();
  await owner();
  await c.query(`insert into profiles (id, username, name, stack, experience, goal, city, college, created_at)
    values ($1, 'cl_' || substr(replace($1,'-',''),1,10), $2, '{}', 'beginner', 'job', 'Chennai', '', now() - interval '5 days')`, [id, name]);
  return id;
};
const dm = async (a, b) => {
  await owner();
  const id = (await one(`insert into conversations (kind, title) values ('dm', '') returning id`)).id;
  await c.query(`insert into conversation_members (conversation_id, user_id, accepted) values ($1, $2, true), ($1, $3, true)`, [id, a, b]);
  return id;
};
const logLine = async (conv, like) => (await one(`select count(*)::int n from messages where conversation_id = $1 and sender_id = 'system' and body like $2`, [conv, like])).n;

try {
  await c.query('begin');
  const A = await user('Anu Caller');
  const B = await user('Bala Callee');
  const X = await user('Xavier Outsider');
  const conv = await dm(A, B);

  await as(A);
  const id1 = (await one(`select start_call($1, 'video') id`, [conv])).id;
  ok('member can start a video call in a DM', !!id1);
  ok('starting again joins the same ringing call (no double ring)', (await one(`select start_call($1, 'video') id`, [conv])).id === id1);
  await as(B);
  ok('the other member sees the ringing call (Realtime reads it through RLS)', (await q('select id from calls where id = $1 and status = $2', [id1, 'ringing'])).length === 1);
  await as(X);
  ok('outsiders cannot see the call', (await q('select id from calls where id = $1', [id1])).length === 0);
  ok('outsiders cannot call a chat they are not in', /only call chats/.test((await rejects(`select start_call($1, 'audio')`, [conv])) ?? ''));
  ok('outsiders cannot get the room token', !!(await rejects(`select livekit_token($1)`, ['conv_' + conv])));
  ok('outsiders cannot answer', /not found/i.test((await rejects(`select answer_call($1, true)`, [id1])) ?? ''));

  await as(B);
  ok('callee accepts', (await one(`select answer_call($1, true) s`, [id1])).s === 'accepted');
  await owner();
  await c.query(`update calls set answered_at = now() - interval '125 seconds' where id = $1`, [id1]);
  await as(A);
  ok('hang up ends a 1:1 call', (await one(`select end_call($1) s`, [id1])).s === 'ended');
  await owner();
  ok('chat gets a call log with the duration', (await logLine(conv, 'Video call · 2:0%')) === 1);

  // decline
  await as(B);
  const id2 = (await one(`select start_call($1, 'audio') id`, [conv])).id;
  await as(A);
  ok('declining a ringing DM call', (await one(`select answer_call($1, false) s`, [id2])).s === 'declined');
  await owner();
  ok('chat logs "Voice call declined"', (await logLine(conv, 'Voice call declined')) === 1);

  // missed (caller times out)
  await as(A);
  const id3 = (await one(`select start_call($1, 'audio') id`, [conv])).id;
  ok('caller timeout marks the call missed', (await one(`select end_call($1, 'timeout') s`, [id3])).s === 'missed');
  await owner();
  ok('callee gets a missed-call notification', (await one(`select count(*)::int n from notifications where user_id = $1 and icon = 'phone-missed'`, [B])).n >= 1);
  ok('chat logs "Missed voice call"', (await logLine(conv, 'Missed voice call')) === 1);
  await as(A);
  ok('ended calls cannot be re-answered', (await one(`select answer_call($1, true) s`, [id3])).s === 'missed');

  // blocks and The Pool
  await owner();
  await c.query(`insert into blocks (blocker_id, blocked_id) values ($1, $2)`, [B, A]);
  await as(A);
  ok('cannot call someone who blocked you', /can.t call this person/.test((await rejects(`select start_call($1, 'audio')`, [conv])) ?? ''));
  await owner();
  await c.query(`insert into conversation_members (conversation_id, user_id) values ('pool', $1) on conflict do nothing`, [A]);
  await as(A);
  ok('no calls in The Pool', /The Pool/.test((await rejects(`select start_call('pool', 'audio')`)) ?? ''));
  ok('members cannot write call rows directly', !!(await rejects(`insert into calls (conversation_id, caller_id, kind) values ($1, $2, 'audio')`, [conv, A])));
} catch (e) {
  failed++;
  console.error('  ✗ crashed:', e.message);
} finally {
  await c.query('rollback').catch(() => {});
  await c.end();
}
console.log(failed ? `\n${failed} call check(s) failed.` : '\nAll call checks passed.');
process.exit(failed ? 1 : 0);
