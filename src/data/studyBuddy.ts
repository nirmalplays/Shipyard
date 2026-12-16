// Study Buddy: weekly 1:1 study matching (0041). A few hand-picked people each week, ranked by study fit;
// "Study together" on both sides makes a match, opens a DM and starts a buddy streak counted in study sessions.
import { supabase } from '../lib/supabase';

export const GOALS = [
  { key: 'dsa', label: 'DSA & problem solving' },
  { key: 'placements', label: 'Placement prep' },
  { key: 'web', label: 'Web development' },
  { key: 'app', label: 'App development' },
  { key: 'ml', label: 'AI / ML' },
  { key: 'cs', label: 'CS fundamentals' },
  { key: 'exams', label: 'College exams' },
  { key: 'system', label: 'System design' },
] as const;
export const TOPICS: Record<string, string[]> = {
  dsa: ['Arrays', 'Strings', 'Linked lists', 'Trees', 'Graphs', 'DP', 'Recursion', 'Greedy'],
  placements: ['Aptitude', 'DSA', 'Resume', 'Mock interviews', 'OOP', 'DBMS', 'OS', 'Networks'],
  web: ['HTML/CSS', 'JavaScript', 'React', 'Next.js', 'Node', 'Databases', 'TypeScript'],
  app: ['React Native', 'Flutter', 'Kotlin', 'Swift', 'Firebase', 'UI design'],
  ml: ['Python', 'Maths', 'Pandas', 'Deep learning', 'LLMs', 'Kaggle'],
  cs: ['OS', 'DBMS', 'Networks', 'OOP', 'Compilers', 'COA'],
  exams: ['Semester exams', 'GATE', 'Maths', 'Physics', 'Programming lab'],
  system: ['Scalability', 'Databases', 'Caching', 'APIs', 'LLD', 'HLD'],
};
export const LEVELS = [
  { key: 'beginner', label: 'Just starting' },
  { key: 'intermediate', label: 'Getting there' },
  { key: 'advanced', label: 'Pretty solid' },
] as const;
export const SLOTS = [
  { key: 'mornings', label: 'Mornings' },
  { key: 'afternoons', label: 'Afternoons' },
  { key: 'evenings', label: 'Evenings' },
  { key: 'late', label: 'Late night' },
  { key: 'weekends', label: 'Weekends' },
] as const;
export const LANGS = ['English', 'Hindi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Marathi', 'Bengali'];

export const goalLabel = (k: string) => GOALS.find((g) => g.key === k)?.label ?? k;
export const slotLabel = (k: string) => SLOTS.find((s) => s.key === k)?.label ?? k;
export const levelLabel = (k: string) => LEVELS.find((l) => l.key === k)?.label ?? k;

export interface StudyPrefs {
  open: boolean;
  goal: string;
  topics: string[];
  level: string;
  slots: string[];
  languages: string[];
  same_college_only: boolean;
  note: string;
}
export interface StudyPick {
  id: string;
  name: string;
  username: string;
  college: string | null;
  goal: string;
  topics: string[];
  level: string;
  slots: string[];
  languages: string[];
  note: string;
  stack: string[];
  score: number;
  shared_topics: string[];
  shared_slots: string[];
  same_college: boolean;
  same_goal: boolean;
  /** Holds at least one Skill Check certificate (0100). */
  verified?: boolean;
}
export interface StudyBuddyRow {
  id: string;
  buddy: string;
  name: string;
  username: string;
  college: string | null;
  goal: string | null;
  topics: string[];
  slots: string[];
  conv_id: string | null;
  sessions: number;
  streak: number;
  last_session: string | null;
  since: string;
}
export interface StudyState {
  prefs: StudyPrefs | null;
  picks: StudyPick[];
  buddies: StudyBuddyRow[];
  week: string;
  pool: number;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const loadStudy = () => rpc<StudyState>('study_get');
export const saveStudyPrefs = (p: StudyPrefs) =>
  rpc<void>('study_set_prefs', {
    p_open: p.open,
    p_goal: p.goal,
    p_topics: p.topics,
    p_level: p.level,
    p_slots: p.slots,
    p_languages: p.languages,
    p_same_college: p.same_college_only,
    p_note: p.note,
  });
export const studySwipe = (target: string, yes: boolean) => rpc<{ matched: boolean; match_id?: string; conv_id?: string }>('study_swipe', { p_target: target, p_yes: yes });
export const logStudySession = (match: string) => rpc<{ sessions: number; streak: number }>('study_log_session', { p_match: match });
export const endStudyBuddy = (match: string) => rpc<void>('study_end', { p_match: match });

/** The one-line reason this person was picked, most specific first. */
export function matchReason(p: StudyPick): string {
  const bits: string[] = [];
  if (p.shared_topics.length) bits.push(`both on ${p.shared_topics.slice(0, 2).join(' & ')}`);
  else if (p.same_goal) bits.push(`both doing ${goalLabel(p.goal).toLowerCase()}`);
  if (p.shared_slots.length) bits.push(`free ${p.shared_slots.map((s) => slotLabel(s).toLowerCase()).slice(0, 2).join(' & ')}`);
  if (p.same_college) bits.push('same college');
  return bits.length ? bits.join(' · ') : `learning ${goalLabel(p.goal).toLowerCase()}`;
}

/** Days until picks refresh (Monday). */
export function daysToRefresh(now = new Date()) {
  const d = now.getDay();
  return d === 1 ? 7 : (8 - d) % 7;
}

// ---- v2 (0043): daily suggestions, "choose" and choose-back instead of swiping.
export interface StudyPerson extends StudyPick {
  chose_me: boolean;
  i_chose: boolean;
  has_prefs: boolean;
}
export interface StudyToday {
  prefs: StudyPrefs | null;
  suggestions: StudyPerson[];
  incoming: StudyPerson[];
  buddies: StudyBuddyRow[];
  locked_until: string | null;
  choices_left: number;
  day: string;
}
export const loadStudyToday = () => rpc<StudyToday>('study_today');
export const studyChoose = (target: string) => rpc<{ matched: boolean; already?: boolean; match_id?: string; conv_id?: string }>('study_choose', { p_target: target });
export const studyDecline = (from: string) => rpc<void>('study_decline', { p_from: from });

/** Why this person fits, for people with or without a Study Buddy profile. */
export function fitReason(p: StudyPerson): string {
  if (p.chose_me) return 'they chose you as their study buddy';
  const bits: string[] = [];
  if (p.shared_topics.length) bits.push(`both into ${p.shared_topics.slice(0, 2).join(' & ')}`);
  else if (p.same_goal) bits.push(`both doing ${goalLabel(p.goal).toLowerCase()}`);
  if (p.shared_slots.length) bits.push(`free ${p.shared_slots.map((s) => slotLabel(s).toLowerCase()).slice(0, 2).join(' & ')}`);
  if (p.same_college) bits.push('same college');
  if (!bits.length && p.stack.length) bits.push(`builds with ${p.stack.slice(0, 2).join(' & ')}`);
  return bits.length ? bits.join(' · ') : 'learning on Shipyard right now';
}

/** People whose choice of you is still open (newest first), for the Study Buddy card on Learn. */
export async function loadChoseMe(meId: string): Promise<{ id: string; name: string }[]> {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data, error } = await supabase
    .from('study_choices')
    .select('user_id, created_at')
    .eq('target_id', meId)
    .eq('status', 'pending')
    .gt('created_at', since)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error || !data?.length) return [];
  const ids = data.map((r) => r.user_id as string);
  const { data: ps } = await supabase.from('profiles').select('id, name').in('id', ids);
  const names = new Map((ps ?? []).map((p) => [p.id as string, (p.name as string) || 'Someone']));
  return ids.filter((id) => names.has(id)).map((id) => ({ id, name: names.get(id)! }));
}
