// Learning: Skill Check, Skill Pods, Learning Pods, mentors and live classes.
// Thin, typed wrappers over the RPCs in supabase/migrations/0006_learning.sql. Cloud-only (needs a real account).
import { supabase } from '../lib/supabase';
import { openRoom } from './calls';

export type Level = 'Explorer' | 'Builder' | 'Shipper' | 'Expert';
export interface Topic {
  id: string;
  name: string;
  stacks: string[];
}
export interface QuizQuestion {
  id: string;
  topic: string;
  topic_name: string;
  prompt: string;
  code: string;
  options: string[];
}
export interface QuizStart {
  attempt_id: string;
  seconds_per_question: number;
  questions: QuizQuestion[];
}
export interface QuizResult {
  level: Level;
  correct: number;
  total: number;
  topics: { topic: string; name: string; correct: number; total: number }[];
  strengths: string[];
  weak: string[];
  skill_pod: string;
}
export interface LearningPod {
  id: string;
  topic: string;
  topicName: string;
  letter: string;
  conversationId: string;
  mentorId: string | null;
  maxLearners: number;
  learners: number;
  submentors: string[];
  myRole: 'learner' | 'submentor' | 'mentor' | 'owner' | null;
  /** Public topic Pods are open to all and run by a mentor; private Pods are invite-only study groups run by their owner. */
  visibility: 'public' | 'private';
  title: string | null;
  ownerId: string | null;
  /** Only visible to members of a private Pod. */
  inviteCode: string | null;
  nextClass?: ClassItem;
}
export interface ClassItem {
  id: string;
  podId: string | null;
  topic: string;
  title: string;
  hostId: string;
  startsAt: number;
  minutes: number;
  going: number;
  attending: boolean;
}

const t = (iso: string) => new Date(iso).getTime();
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function loadTopics(): Promise<Topic[]> {
  const { data, error } = await supabase.from('skill_topics').select('*').order('name');
  if (error) throw new Error(error.message);
  return data as Topic[];
}

/** Everything the Learn tab needs, in one round of parallel queries. */
export async function loadLearning(uid: string) {
  const [topics, pods, members, classes, rsvps, waitlist] = await Promise.all([
    loadTopics(),
    supabase.from('learning_pods').select('*').order('created_at'),
    supabase.from('learning_members').select('*'),
    supabase.from('classes').select('*').gte('starts_at', new Date(Date.now() - 3 * 3600_000).toISOString()).order('starts_at'),
    supabase.from('class_rsvps').select('*'),
    supabase.from('learning_waitlist').select('*').eq('user_id', uid),
  ]);
  for (const r of [pods, members, classes, rsvps, waitlist]) if (r.error) throw new Error(r.error.message);
  const name = (id: string) => topics.find((x) => x.id === id)?.name ?? id;
  const classList: ClassItem[] = (classes.data ?? []).map((c) => ({
    id: c.id,
    podId: c.pod_id,
    topic: c.topic,
    title: c.title,
    hostId: c.host_id,
    startsAt: t(c.starts_at),
    minutes: c.minutes,
    going: (rsvps.data ?? []).filter((r) => r.class_id === c.id).length,
    attending: (rsvps.data ?? []).some((r) => r.class_id === c.id && r.user_id === uid),
  }));
  const podList: LearningPod[] = (pods.data ?? []).map((p) => {
    const ms = (members.data ?? []).filter((m) => m.pod_id === p.id);
    return {
      id: p.id,
      topic: p.topic,
      topicName: name(p.topic),
      letter: p.letter,
      conversationId: p.conversation_id,
      mentorId: p.mentor_id,
      maxLearners: p.max_learners,
      learners: ms.filter((m) => m.role === 'learner').length,
      submentors: ms.filter((m) => m.role === 'submentor').map((m) => m.user_id),
      myRole: (ms.find((m) => m.user_id === uid)?.role ?? null) as LearningPod['myRole'],
      visibility: (p.visibility ?? 'public') as LearningPod['visibility'],
      title: p.title ?? null,
      ownerId: p.owner_id ?? null,
      inviteCode: p.invite_code ?? null,
      nextClass: classList.find((c) => c.podId === p.id && c.startsAt + c.minutes * 60_000 > Date.now()),
    };
  });
  return { topics, pods: podList, classes: classList, waitlist: (waitlist.data ?? []).map((w) => w.topic as string), topicName: name };
}

export const startSkillCheck = (stack: string) => rpc<QuizStart>('start_skill_check', { p_stack: stack });
export const submitSkillCheck = (attemptId: string, answers: Record<string, number>) =>
  rpc<QuizResult>('submit_skill_check', { p_attempt: attemptId, p_answers: answers });
export const setLearningCurve = (yes: boolean) =>
  rpc<{ status: string; pod_id?: string; topic: string }[]>('set_learning_curve', { p_yes: yes });
export const offerMentor = (topics: string[]) =>
  rpc<{ topic: string; role: 'mentor' | 'submentor' | 'offered'; pod_id: string | null }[]>('offer_mentor', { p_topics: topics });
export const joinLearning = (opts: { topic?: string; podId?: string }) =>
  rpc<{ status: 'joined' | 'waitlisted'; pod_id?: string; opened?: boolean; waiting?: number }>('join_learning', {
    p_topic: opts.topic ?? null,
    p_pod: opts.podId ?? null,
  });
export const leaveLearning = (podId: string) => rpc<void>('leave_learning', { p_pod: podId });
export const scheduleClass = (podId: string, title: string, startsAt: Date, minutes: number) =>
  rpc<string>('schedule_class', { p_pod: podId, p_title: title, p_starts_at: startsAt.toISOString(), p_minutes: minutes });
export const rsvpClass = (classId: string, on: boolean) => rpc<void>('rsvp_class', { p_class: classId, p_on: on });
export const callToken = (room: string) => rpc<{ url: string; token: string; room: string; host: boolean }>('livekit_token', { p_room: room });

/**
 * Joins a live room inside the app (a class "class_<uuid>", or a mock-interview chat "conv_<id>"). The token is signed
 * by the database (livekit_token) only for people allowed in that room. Classes: hosts broadcast, attendees watch.
 */
export async function joinCall(room: string, title = room.startsWith('class_') ? 'Live class' : 'Call') {
  openRoom(room, title, 'video');
}

export function whenLabel(ts: number) {
  const d = new Date(ts);
  const now = new Date();
  const tomorrow = new Date(Date.now() + 86_400_000);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Today · ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow · ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} · ${time}`;
}
export function isLive(c: ClassItem, now = Date.now()) {
  return c.startsAt - 10 * 60_000 <= now && now <= c.startsAt + c.minutes * 60_000;
}

/** Display name for a Pod: private Pods use their own name. */
export const podName = (p: Pick<LearningPod, 'visibility' | 'title' | 'topicName' | 'letter'>) =>
  p.visibility === 'private' && p.title ? p.title : `${p.topicName} · Pod ${p.letter}`;

// Private Pods (0016): invite-only study groups any member can start.
export const createPrivatePod = (topic: string, title: string) =>
  rpc<{ pod_id: string; code: string; conversation_id: string }>('create_private_pod', { p_topic: topic, p_title: title });
export const joinPrivatePod = (code: string) => rpc<{ status: string; pod_id: string }>('join_private_pod', { p_code: code });
export const managePrivatePod = (pod: string, action: 'remove' | 'new_code' | 'make_owner' | 'close', user?: string) =>
  rpc<{ ok?: boolean; code?: string }>('manage_private_pod', { p_pod: pod, p_action: action, p_user: user ?? null });
// ---------------------------------------------------------------- assessments (Edge Function "assess", 0030)
export interface TopicFull extends Topic {
  category: string;
  sort: number;
}
export type AssessMode = 'skill' | 'practice' | 'role';
export interface AssessQuestion {
  id: string;
  type: 'mcq' | 'short' | 'code';
  topic: string;
  difficulty: string;
  prompt: string;
  code: string;
  options?: string[];
  language?: string;
  starter?: string;
  points: number;
  /** Only after submit: */
  answer?: number;
  explanation?: string;
  model_answer?: string;
  rubric?: string[];
}
export interface AssessTest {
  session_id: string;
  mode: AssessMode;
  topics: string[];
  topic_names: Record<string, string>;
  source: 'ai' | 'bank' | 'mixed' | 'cert';
  questions: AssessQuestion[];
  time_limit_seconds: number;
  seconds_left: number;
  resumed: boolean;
}
export interface AssessResult {
  pct: number;
  earned: number;
  max: number;
  level: Level;
  topics: { topic: string; pct: number }[];
  items: { id: string; correct?: boolean; score?: number; feedback?: string }[];
  strengths: string[];
  weak: string[];
  pods: { topic: string; pod_id: string }[];
  mode: AssessMode;
  questions: AssessQuestion[];
}

async function assess<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('assess', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json();
        if (j?.error) msg = j.error;
      } catch {}
    }
    if (/Failed to send a request|not found|404/i.test(msg)) msg = 'Tests are being set up. Try again in a few minutes.';
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export async function loadTopicCatalogue(): Promise<TopicFull[]> {
  const { data, error } = await supabase.from('skill_topics').select('*').order('sort');
  if (error) throw new Error(error.message);
  return data as TopicFull[];
}
export const startAssessment = (mode: AssessMode, topics: string[]) => assess<AssessTest>({ action: 'start', mode, topics });
export const submitAssessment = (session: string, answers: Record<string, number | string>) => assess<AssessResult>({ action: 'submit', session, answers });

// ---------------------------------------------------------------- Career Playground + certificates (0093)
export interface TopicMastery {
  topic: string;
  pct: number;
  last_pct: number;
  attempts: number;
  updated_at: string;
}
export interface SkillCert {
  user_id: string;
  topic: string;
  pct: number;
  best_pct: number;
  taken_at: string;
}
export async function loadMyMastery(): Promise<TopicMastery[]> {
  const { data, error } = await supabase.from('topic_mastery').select('topic, pct, last_pct, attempts, updated_at');
  if (error) throw new Error(error.message);
  return (data ?? []) as TopicMastery[];
}
export async function loadCerts(userId: string): Promise<SkillCert[]> {
  const { data, error } = await supabase.from('skill_certs').select('*').eq('user_id', userId).order('pct', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as SkillCert[];
}
export async function loadRolePath(): Promise<{ role_id: string; started_at: string } | null> {
  const { data, error } = await supabase.from('role_paths').select('role_id, started_at').maybeSingle();
  if (error) throw new Error(error.message);
  return data as { role_id: string; started_at: string } | null;
}
export const setRolePath = (role: string) => rpc<null>('set_role_path', { p_role: role });
