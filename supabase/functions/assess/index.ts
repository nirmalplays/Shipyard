// Edge Function "assess": generates Skill Checks and practice tests with an LLM (Groq, gpt-oss-120b) and grades them, including written
// and coding answers. The keys live only in this function's secrets (GROQ_API_KEY); answers never reach the client
// before submit. When no AI is available, tests fall back to the stored question bank (multiple choice only).
//
// POST { action: 'start', mode: 'skill' | 'practice', topics: string[] }   -> test (questions without answers)
// POST { action: 'submit', session: uuid, answers: { [questionId]: number | string } } -> graded result
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const URL_ = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
import { clean, GEN_SYSTEM, genUser, gradeWritten, grok, POINTS, shuffleOptions, type Q, type QType } from './ai.ts';

// deno-lint-ignore no-explicit-any
type Admin = { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }> };

const PLAN = {
  skill: { mcq: 13, short: 5, code: 2, seconds: 40 * 60 },
  practice: { mcq: 8, short: 3, code: 1, seconds: 25 * 60 },
  role: { mcq: 18, short: 0, code: 0, seconds: 25 * 60 },
};
type Mode = keyof typeof PLAN;
// Certified tests (migration 0093): drawn from the verified bank, graded exactly. Harder questions are worth more.
const CERT_TOTAL = { role: 3 } as const; // role checks: 3 MCQs per topic (Skill Check: see CERT_MCQ)
const DIFF_POINTS: Record<string, number> = { easy: 1, medium: 2, hard: 3 };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => json({ error: message }, status);

function levelFor(pct: number) {
  return pct >= 85 ? 'Expert' : pct >= 65 ? 'Shipper' : pct >= 40 ? 'Builder' : 'Explorer';
}

// ---------------------------------------------------------------- handlers
/**
 * Builds a Skill Check or role check from the certified bank: the same 30/40/30 easy/medium/hard mix for everyone,
 * unseen questions first, shuffled questions and options. Returns null when a topic's bank is too small (then the
 * test is generated the old way).
 */
// Topics where "write code" makes no sense: they get 2 short written answers instead of 2 coding questions.
const WRITTEN_TOPICS = new Set(['ui_ux', 'statistics', 'data_analytics', 'sre', 'mlops', 'product_sense', 'customer_eng', 'system_design', 'networking', 'os', 'web3']);
const CERT_MCQ = 10; // Skill Check (one topic): 10 bank MCQs (3 easy / 4 medium / 3 hard) + 2 coding or written

/** 2 AI-written coding (or short written) questions for a certified Skill Check. Empty on any AI failure. */
async function practicalQuestions(topic: { id: string; name: string }, avoid: string[], level: string | null): Promise<Q[]> {
  const written = WRITTEN_TOPICS.has(topic.id);
  const n = { mcq: 0, short: written ? 2 : 0, code: written ? 0 : 2 };
  try {
    const qs = clean(await grok(GEN_SYSTEM, genUser(topic.name, n, avoid, level, crypto.randomUUID()), 0.9), topic.id);
    const pick = qs.filter((q) => q.type === (written ? 'short' : 'code')).slice(0, 2);
    return pick.length === 2 ? pick.map((q) => ({ ...q, points: POINTS[q.type] })) : [];
  } catch (e) {
    console.warn('assess: practical questions failed', e);
    return [];
  }
}

async function certifiedTest(admin: Admin, uid: string, mode: 'skill' | 'role', names: { id: string; name: string }[], begin?: { avoid?: string[]; level?: string | null }) {
  // Skill: one topic, 10 MCQs + 2 practical (12 MCQs if the AI is unavailable). Role checks keep 3 MCQs per topic.
  const ids = names.map((n) => n.id);
  const { data: sizes } = await admin.rpc('skill_bank_sizes', { p_topics: ids });
  const most = mode === 'skill' ? CERT_MCQ + 2 : CERT_TOTAL.role;
  if (!ids.every((t) => Number(sizes?.[t] ?? 0) >= Math.max(most * 2, 12))) return null;
  // Only ask the AI once the bank can cover the test.
  const practical = mode === 'skill' ? await practicalQuestions(names[0], begin?.avoid ?? [], begin?.level ?? null) : [];
  const per = names.map(() => (mode === 'skill' ? (practical.length ? CERT_MCQ : CERT_MCQ + 2) : CERT_TOTAL.role));
  const { data: drawn, error } = await admin.rpc('skill_bank_draw', { p_user: uid, p_topics: ids, p_per_topic: per });
  if (error || !Array.isArray(drawn) || drawn.length < per.reduce((a, b) => a + b, 0)) return null;
  const questions = (drawn as Record<string, unknown>[])
    .map((b) => ({
      id: crypto.randomUUID().slice(0, 8),
      type: 'mcq' as const,
      topic: String(b.topic),
      difficulty: String(b.difficulty),
      prompt: String(b.prompt),
      code: String(b.code ?? ''),
      explanation: String(b.explanation ?? ''),
      points: DIFF_POINTS[String(b.difficulty)] ?? 1,
      origin: 'bank' as const,
      bank_id: String(b.id),
      ...shuffleOptions(b.options as string[], Number(b.answer)),
    }))
    .sort(() => Math.random() - 0.5);
  const all = [...questions, ...practical];
  const seconds = questions.length * 75 + practical.reduce((t, q) => t + (q.type === 'code' ? 360 : 180), 0);
  const { data: test, error: e2 } = await admin.rpc('assess_store', {
    p_user: uid, p_mode: mode, p_topics: ids, p_questions: all, p_source: 'cert', p_seconds: seconds,
  });
  if (e2) return fail(e2.message);
  return json({ ...test, resumed: false, ai: false, certified: true });
}

async function start(admin: Admin, uid: string, mode: Mode, topics: string[]) {
  const { data: begin, error } = await admin.rpc('assess_begin', { p_user: uid, p_mode: mode, p_topics: topics });
  if (error) return fail(error.message);
  if (begin.resume) return json({ ...begin.resume, resumed: true });
  const plan = PLAN[mode];
  const names: { id: string; name: string }[] = begin.topics;
  // Split the plan across topics (first topics get the remainder).
  const share = (total: number, i: number) => Math.floor(total / names.length) + (i < total % names.length ? 1 : 0);
  if (mode === 'skill' || mode === 'role') {
    const certified = await certifiedTest(admin, uid, mode, names, begin);
    if (certified) return certified;
  }
  let note: string | null = null;
  const generated = await Promise.all(
    names.map(async (t, i) => {
      const n = { mcq: share(plan.mcq, i), short: share(plan.short, i), code: share(plan.code, i) };
      try {
        const qs = clean(await grok(GEN_SYSTEM, genUser(t.name, n, begin.avoid ?? [], begin.level, crypto.randomUUID()), 0.9), t.id);
        return {
          t,
          n,
          qs: [
            ...qs.filter((q) => q.type === 'mcq').slice(0, n.mcq),
            ...qs.filter((q) => q.type === 'short').slice(0, n.short),
            ...qs.filter((q) => q.type === 'code').slice(0, n.code),
          ],
        };
      } catch (e) {
        note = String(e instanceof Error ? e.message : e);
        return { t, n, qs: [] as Q[] };
      }
    }),
  );
  let questions: Q[] = generated.flatMap((g) => g.qs);
  const aiCount = questions.length;
  // Top up missing multiple-choice slots from the bank.
  const missing = plan.mcq + plan.short + plan.code - aiCount;
  if (missing > 0) {
    const { data: bank } = await admin.rpc('assess_bank', { p_user: uid, p_topics: topics, p_n: missing });
    questions = questions.concat(
      ((bank as Q[]) ?? []).map((b) => ({ ...b, id: crypto.randomUUID().slice(0, 8), points: 1, ...shuffleOptions(b.options ?? [], b.answer ?? 0) })),
    );
  }
  if (questions.length < 5) return fail('Could not build a test for these topics right now. Try again in a minute.', 503);
  // Multiple choice first (shuffled), then written, then coding.
  const order: QType[] = ['mcq', 'short', 'code'];
  questions = order.flatMap((ty) => questions.filter((q) => q.type === ty).sort(() => Math.random() - 0.5));
  const source = aiCount === 0 ? 'bank' : aiCount === questions.length ? 'ai' : 'mixed';
  const seconds = source === 'bank' ? questions.length * 75 : plan.seconds;
  const { data: test, error: e2 } = await admin.rpc('assess_store', { p_user: uid, p_mode: mode, p_topics: topics, p_questions: questions, p_source: source, p_seconds: seconds });
  if (e2) return fail(e2.message);
  if (note) console.warn('assess: AI generation failed, used bank', note);
  return json({ ...test, resumed: false, ai: source !== 'bank' });
}

async function submit(admin: Admin, uid: string, session: string, answers: Record<string, unknown>) {
  const { data: s, error } = await admin.rpc('assess_load', { p_user: uid, p_session: session });
  if (error) return fail(error.message);
  const qs = s.questions as Q[];
  const written = qs.filter((q) => q.type !== 'mcq').map((q) => ({ q, answer: typeof answers[q.id] === 'string' ? (answers[q.id] as string) : '' }));
  let grades = new Map<string, { score: number; feedback: string }>();
  if (written.length) {
    try {
      grades = await gradeWritten(written);
    } catch (e) {
      console.warn('assess: grading failed', e);
      return fail('Grading is busy right now. Your answers are safe: submit again in a moment.', 503);
    }
  }
  let earned = 0;
  let max = 0;
  const perTopic = new Map<string, { e: number; m: number }>();
  const items = qs.map((q) => {
    let got = 0;
    let item: Record<string, unknown>;
    if (q.type === 'mcq') {
      const a = Number(answers[q.id]);
      const ok = Number.isInteger(a) && a === q.answer;
      got = ok ? q.points : 0;
      item = { id: q.id, correct: ok };
    } else {
      const g = grades.get(q.id) ?? { score: 0, feedback: 'No answer given.' };
      got = (q.points * g.score) / 10;
      item = { id: q.id, score: g.score, feedback: g.feedback };
    }
    earned += got;
    max += q.points;
    const pt = perTopic.get(q.topic) ?? { e: 0, m: 0 };
    pt.e += got;
    pt.m += q.points;
    perTopic.set(q.topic, pt);
    return item;
  });
  const pct = max ? Math.round((earned / max) * 100) : 0;
  const level = levelFor(pct);
  const topics = [...perTopic.entries()].map(([topic, v]) => ({ topic, pct: v.m ? Math.round((v.e / v.m) * 100) : 0 }));
  const strong = topics.filter((x) => x.pct >= 70).map((x) => x.topic);
  const weak = topics.filter((x) => x.pct < 45).map((x) => x.topic);
  const result = { pct, earned: Math.round(earned * 10) / 10, max, level, topics, items, strengths: strong, weak };
  const { data: fin, error: e2 } = await admin.rpc('assess_finish', {
    p_user: uid,
    p_session: session,
    p_answers: answers,
    p_result: result,
    p_score: pct,
    p_level: level,
    p_strong: strong,
    p_weak: weak,
  });
  if (e2) return fail(e2.message);
  return json({ ...result, pods: fin.pods, mode: fin.mode, questions: qs });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('POST only', 405);
  const auth = req.headers.get('Authorization') ?? '';
  const userClient = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data: who } = await userClient.auth.getUser();
  const uid = who?.user?.id;
  if (!uid) return fail('Sign in first.', 401);
  // 2FA: this function works with the service role (no RLS), so check the caller's assurance level here. The call goes
  // through PostgREST as the user, so a 2FA account without its code is refused by the pre-request gate (0069).
  const { data: mfaOk, error: mfaErr } = await userClient.rpc('_mfa_ok');
  if (mfaErr || mfaOk !== true) return fail('Two-factor code required.', 401);
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } }) as unknown as Admin;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail('Bad request');
  }
  try {
    if (body.action === 'start') {
      const mode: Mode = body.mode === 'skill' ? 'skill' : body.mode === 'role' ? 'role' : 'practice';
      const topics = Array.isArray(body.topics) ? [...new Set((body.topics as unknown[]).map(String))].slice(0, mode === 'role' ? 8 : mode === 'skill' ? 1 : 3) : [];
      return await start(admin, uid, mode, topics);
    }
    if (body.action === 'submit') {
      const answers = body.answers && typeof body.answers === 'object' ? (body.answers as Record<string, unknown>) : {};
      return await submit(admin, uid, String(body.session ?? ''), answers);
    }
    return fail('Unknown action');
  } catch (e) {
    console.error('assess error', e);
    return fail('Something went wrong. Try again.', 500);
  }
});
