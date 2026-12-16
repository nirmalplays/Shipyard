// Edge Function "interview": the AI Interviewer. A live mock interview (intro, technical, coding, behavioral, wrap-up)
// that adapts to the candidate's answers and code, then writes a scorecard. The transcript lives server side
// (public.interviews, migration 0104) so the client can't rewrite history or the score.
//
// POST { action: 'start', role, roleTitle, blurb?, topics?, level, kind, lang }   -> { id, say, stage, task }
// POST { action: 'reply', id, text?, code?, lang?, run? }                        -> { say, stage, task, end }
// POST { action: 'finish', id }                                                    -> { report }
// POST { action: 'transcribe', audio: base64, mime }                               -> { text }   (Whisper)
// POST { action: 'speak', text }                                                   -> { audio: base64 wav | null }
import { createClient } from 'npm:@supabase/supabase-js@2';
import { aiConfigured, chatJson, speak, transcribe, controlNote, interviewerSystem, type Kind, maxTurns, type Msg, PLANS, reportSystem, type Stage, targetStage } from './ai.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const URL_ = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const DAILY = Number(Deno.env.get('INTERVIEW_DAILY') ?? '3');

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => json({ error: message }, status);

const KINDS: Kind[] = ['full', 'technical', 'coding', 'behavioral'];
const LEVELS = ['Intern', 'Fresher', 'Junior (1-3 years)', 'Mid-level (3-5 years)'];
const LANGS = ['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'sql', 'go'];
const STAGES: Stage[] = ['intro', 'technical', 'coding', 'behavioral', 'wrapup'];

interface Turn {
  who: 'ai' | 'me';
  text: string;
  code?: string;
  lang?: string;
  run?: string;
  /** Coding task the interviewer gave in this turn. */
  task?: Task;
  at: string;
}
interface Task {
  title: string;
  prompt: string;
  examples: string;
  language: string;
  starter: string;
}
// deno-lint-ignore no-explicit-any
type Row = any;
// deno-lint-ignore no-explicit-any
type Admin = any;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max).trim();

function cleanTask(t: unknown, lang: string): Task | null {
  if (!t || typeof t !== 'object') return null;
  const o = t as Record<string, unknown>;
  const prompt = str(o.prompt, 4000);
  if (prompt.length < 20) return null;
  const ex = Array.isArray(o.examples) ? o.examples.map((x) => str(typeof x === 'string' ? x : JSON.stringify(x), 400)).join('\n') : str(o.examples, 1200);
  return { title: str(o.title, 120) || 'Coding task', prompt, examples: ex, language: str(o.language, 20).toLowerCase() || lang, starter: str(o.starter, 3000) };
}

/** Candidate context the interviewer reads like a CV: profile + Shipyard resume (headline, skills, projects, experience). */
async function candidateBrief(admin: Admin, uid: string): Promise<string> {
  const [{ data: p }, { data: r }] = await Promise.all([
    admin.from('profiles').select('name, role, stack, experience, goal, college, bio').eq('id', uid).maybeSingle(),
    admin.from('resumes').select('headline, summary, skills, experience, projects').eq('user_id', uid).maybeSingle(),
  ]);
  const bits: string[] = [];
  if (p) {
    bits.push(`First name: ${String(p.name ?? '').split(' ')[0] || 'the candidate'}.`);
    if (p.role) bits.push(`Describes themself as: ${p.role}.`);
    if (p.stack?.length) bits.push(`Stack: ${p.stack.join(', ')}.`);
    if (p.experience) bits.push(`Experience: ${p.experience}.`);
    if (p.college) bits.push(`College: ${p.college}.`);
    if (p.bio) bits.push(`Bio: ${str(p.bio, 300)}`);
  }
  if (r) {
    if (r.headline) bits.push(`Resume headline: ${str(r.headline, 200)}`);
    if (r.summary) bits.push(`Resume summary: ${str(r.summary, 500)}`);
    if (r.skills?.length) bits.push(`Resume skills: ${r.skills.slice(0, 20).join(', ')}.`);
    const projects = (Array.isArray(r.projects) ? r.projects : []).slice(0, 4).map((x: Row) => `${str(x.title, 80)}: ${str(x.description, 200)}`);
    if (projects.length) bits.push(`Projects: ${projects.join(' | ')}`);
    const exp = (Array.isArray(r.experience) ? r.experience : []).slice(0, 3).map((x: Row) => `${str(x.title, 60)} at ${str(x.org, 60)}`);
    if (exp.length) bits.push(`Work: ${exp.join(' | ')}`);
  }
  return bits.join('\n') || 'No profile details.';
}

function ctxOf(row: Row) {
  return {
    roleTitle: row.role_title,
    roleBlurb: row.task_meta?.blurb ?? '',
    topics: row.task_meta?.topics ?? [],
    level: row.level,
    kind: row.kind as Kind,
    lang: row.lang,
    candidate: '',
  };
}

/** Transcript as chat messages: interviewer = assistant (its JSON-free "say"), candidate = user. Long chats keep the start and the latest part. */
function history(turns: Turn[]): Msg[] {
  const keep = turns.length > 28 ? [...turns.slice(0, 2), ...turns.slice(-26)] : turns;
  return keep.map((t) => {
    if (t.who === 'ai') return { role: 'assistant', content: JSON.stringify({ say: t.text, ...(t.task ? { code_task: t.task } : {}) }) };
    let c = t.text || '';
    if (t.code) c += `\n\n[Code submitted (${t.lang ?? ''})]\n${t.code}`;
    if (t.run) c += `\n\n[They ran it. Output]\n${t.run}`;
    return { role: 'user', content: c || '(no answer)' };
  });
}

async function nextTurn(row: Row, brief: string, turns: Turn[]) {
  const ctx = ctxOf(row);
  const n = turns.filter((t) => t.who === 'me').length;
  const max = maxTurns(ctx.kind);
  const target = targetStage(ctx.kind, n);
  // Was code submitted since the current task was given?
  const taskAt = turns.map((t) => !!t.task).lastIndexOf(true);
  const submitted = taskAt >= 0 && turns.slice(taskAt).some((t) => t.who === 'me' && t.code);
  const messages: Msg[] = [
    { role: 'system', content: interviewerSystem(ctx) },
    { role: 'system', content: `About the candidate (from their profile; use it to ask about their own work):\n${brief}` },
    ...history(turns),
    {
      role: 'system',
      content:
        controlNote(ctx, n, max, row.stage, target, !!row.task, submitted) +
        (row.task ? `\nCurrent coding task: ${row.task.title}: ${row.task.prompt.slice(0, 600)}\nCode submitted for it: ${submitted ? 'yes, review it (do not give a new task unless the review is finished and time allows)' : 'not yet'}.` : ''),
    },
  ];
  if (!turns.length) messages.push({ role: 'user', content: '(The candidate has joined the interview.)' });
  const out = (await chatJson(messages, 0.6)) as Record<string, unknown>;
  const say = str(out.say, 3000) || 'Could you say a bit more about that?';
  let stage = STAGES.includes(out.stage as Stage) ? (out.stage as Stage) : target;
  // Don't let the model skip ahead or fall behind the plan by more than one stage.
  const plan = PLANS[ctx.kind].map((p) => p.stage);
  if (!plan.includes(stage)) stage = target;
  let task = cleanTask(out.code_task, ctx.lang);
  // One task at a time: a new one only after code for the current one was submitted.
  if (task && row.task && !submitted) task = null;
  let line = say;
  // Some models write the problem into "say" instead of "code_task": move it into the editor panel.
  if (!task && !row.task && (stage === 'coding' || target === 'coding') && say.length > 280) {
    task = { title: 'Coding task', prompt: say.replace(/"""/g, '').trim(), examples: '', language: ctx.lang, starter: '' };
    line = 'Your problem is in the editor below. Before you code, talk me through how you would approach it.';
  }
  const end = out.end === true || n >= max;
  return { say: line, stage, task, end };
}

async function start(admin: Admin, uid: string, body: Record<string, unknown>) {
  // Parked (not a shipped feature): new interviews only when INTERVIEW_ENABLED=1 is set as a function secret.
  if (Deno.env.get('INTERVIEW_ENABLED') !== '1') return fail('The AI interviewer is not available yet.', 403);
  if (!aiConfigured()) return fail('The AI interviewer is not set up yet.', 503);
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await admin.from('interviews').select('id', { count: 'exact', head: true }).eq('user_id', uid).gte('created_at', since);
  if ((count ?? 0) >= DAILY) return fail(`You can do ${DAILY} interviews a day. Come back tomorrow, and review your last scorecard meanwhile.`, 429);
  const kind = KINDS.includes(body.kind as Kind) ? (body.kind as Kind) : 'full';
  const level = LEVELS.includes(String(body.level)) ? String(body.level) : 'Fresher';
  const lang = LANGS.includes(String(body.lang)) ? String(body.lang) : 'python';
  const roleTitle = str(body.roleTitle, 80) || 'Software Engineer';
  const role = str(body.role, 40) || 'custom';
  const topics = Array.isArray(body.topics) ? body.topics.slice(0, 12).map((t) => str(t, 40)).filter(Boolean) : [];
  const blurb = str(body.blurb, 300);

  // Close any interview left open.
  await admin.from('interviews').update({ status: 'abandoned', ended_at: new Date().toISOString() }).eq('user_id', uid).eq('status', 'live');

  const row = { user_id: uid, role, role_title: roleTitle, level, kind, lang, stage: 'intro', task_meta: { blurb, topics } };
  const brief = await candidateBrief(admin, uid);
  const first = await nextTurn(row, brief, []);
  const turns: Turn[] = [{ who: 'ai', text: first.say, ...(first.task ? { task: first.task } : {}), at: new Date().toISOString() }];
  const { data, error } = await admin
    .from('interviews')
    .insert({ user_id: uid, role, role_title: roleTitle, level, kind, lang, stage: first.stage, turns, task: first.task, meta: { blurb, topics } })
    .select('id')
    .single();
  if (error) return fail(error.message, 500);
  return json({ id: data.id, say: first.say, stage: first.stage, task: first.task, max: maxTurns(kind) });
}

async function load(admin: Admin, uid: string, id: string) {
  const { data } = await admin.from('interviews').select('*').eq('id', id).eq('user_id', uid).maybeSingle();
  if (data) data.task_meta = data.meta ?? {};
  return data as Row | null;
}

async function reply(admin: Admin, uid: string, body: Record<string, unknown>) {
  const row = await load(admin, uid, str(body.id, 60));
  if (!row) return fail('Interview not found.', 404);
  if (row.status !== 'live') return fail('This interview has ended.');
  const text = str(body.text, 3000);
  const code = str(body.code, 8000);
  if (!text && !code) return fail('Say something first.');
  const turns: Turn[] = Array.isArray(row.turns) ? row.turns : [];
  const mine: Turn = { who: 'me', text, at: new Date().toISOString() };
  if (code) {
    mine.code = code;
    mine.lang = str(body.lang, 20) || row.lang;
    const run = str(body.run, 2000);
    if (run) mine.run = run;
  }
  turns.push(mine);
  const brief = await candidateBrief(admin, uid);
  const next = await nextTurn(row, brief, turns);
  turns.push({ who: 'ai', text: next.say, ...(next.task ? { task: next.task } : {}), at: new Date().toISOString() });
  const task = next.task ?? row.task;
  const { error } = await admin.from('interviews').update({ turns, stage: next.stage, task }).eq('id', row.id);
  if (error) return fail(error.message, 500);
  return json({ say: next.say, stage: next.stage, task, end: next.end, newTask: !!next.task });
}

async function finish(admin: Admin, uid: string, body: Record<string, unknown>) {
  const row = await load(admin, uid, str(body.id, 60));
  if (!row) return fail('Interview not found.', 404);
  if (row.status === 'done' && row.report?.overall != null) return json({ report: row.report });
  const turns: Turn[] = Array.isArray(row.turns) ? row.turns : [];
  const answers = turns.filter((t) => t.who === 'me');
  const now = new Date().toISOString();
  if (answers.length < 2) {
    await admin.from('interviews').update({ status: 'abandoned', ended_at: now }).eq('id', row.id);
    return json({ report: null, abandoned: true });
  }
  const { data: topics } = await admin.from('skill_topics').select('id, name');
  const transcript = turns
    .map((t) => (t.who === 'ai' ? `INTERVIEWER: ${t.text}` : `CANDIDATE: ${t.text}${t.code ? `\n[CODE ${t.lang ?? ''}]\n${t.code}` : ''}${t.run ? `\n[RUN OUTPUT]\n${t.run}` : ''}`))
    .join('\n\n')
    .slice(-30000);
  const out = (await chatJson(
    [
      { role: 'system', content: reportSystem() },
      {
        role: 'user',
        content: `Role: ${row.role_title}. Level: ${row.level}. Interview type: ${row.kind}.
${row.task ? `Coding task given: ${row.task.title}: ${row.task.prompt}\n` : ''}Topic ids you may use for practice_topics: ${(topics ?? []).map((t: Row) => `${t.id} (${t.name})`).join(', ')}

TRANSCRIPT
${transcript}`,
      },
    ],
    0.2,
    2500,
  )) as Record<string, unknown>;
  const clamp = (n: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(n) || 0)));
  const topicIds = new Set((topics ?? []).map((t: Row) => t.id));
  const report = {
    overall: clamp(out.overall, 0, 100),
    verdict: ['Strong hire', 'Hire', 'Lean hire', 'Lean no hire', 'No hire'].includes(String(out.verdict)) ? String(out.verdict) : 'Lean no hire',
    summary: str(out.summary, 800),
    dimensions: (Array.isArray(out.dimensions) ? out.dimensions : [])
      // Only what this interview type actually tested.
      .filter((d: Row) => !(row.kind !== 'full' && row.kind !== 'behavioral' && /behav/i.test(String(d?.name))) && !(row.kind === 'behavioral' && /coding/i.test(String(d?.name))) && !(row.kind === 'technical' && /coding/i.test(String(d?.name)) && !answers.some((x) => x.code)))
      .slice(0, 5)
      .map((d: Row) => ({ name: str(d?.name, 40), score: clamp(d?.score, 1, 5), evidence: str(d?.evidence, 400) })),
    strengths: (Array.isArray(out.strengths) ? out.strengths : []).slice(0, 3).map((s: unknown) => str(s, 300)),
    improvements: (Array.isArray(out.improvements) ? out.improvements : []).slice(0, 3).map((s: unknown) => str(s, 300)),
    code_review:
      out.code_review && typeof out.code_review === 'object' && answers.some((a) => a.code)
        ? Object.fromEntries(['correctness', 'complexity', 'edge_cases', 'style', 'better_approach'].map((k) => [k, str((out.code_review as Row)[k], 500)]))
        : null,
    moments: (Array.isArray(out.moments) ? out.moments : []).slice(0, 3).map((m: Row) => ({ quote: str(m?.quote, 200), note: str(m?.note, 300) })),
    practice_topics: (Array.isArray(out.practice_topics) ? out.practice_topics : []).map((t: unknown) => str(t, 40)).filter((t: string) => topicIds.has(t)).slice(0, 3),
  };
  await admin.from('interviews').update({ status: 'done', ended_at: now, report, score: report.overall }).eq('id', row.id);
  return json({ report });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('POST only', 405);
  const auth = req.headers.get('Authorization') ?? '';
  const userClient = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data: who } = await userClient.auth.getUser();
  const uid = who?.user?.id;
  if (!uid) return fail('Sign in first.', 401);
  const { data: mfaOk, error: mfaErr } = await userClient.rpc('_mfa_ok');
  if (mfaErr || mfaOk !== true) return fail('Two-factor code required.', 401);
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  try {
    if (body.action === 'start') return await start(admin, uid, body);
    if (body.action === 'reply') return await reply(admin, uid, body);
    if (body.action === 'finish') return await finish(admin, uid, body);
    if (body.action === 'transcribe') {
      const audio = str(body.audio, 8_000_000);
      if (audio.length < 200) return fail('That recording was too short.');
      const text = await transcribe(audio, str(body.mime, 40));
      return json({ text });
    }
    if (body.action === 'speak') {
      const text = str(body.text, 1200);
      return json({ audio: text ? await speak(text) : null });
    }
    return fail('Unknown action');
  } catch (e) {
    console.error('interview error', e);
    return fail('The interviewer lost connection for a moment. Send that again.', 502);
  }
});
