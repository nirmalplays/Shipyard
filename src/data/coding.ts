// Coding sheets (0081_coding.sql): sheets, problems and the member's private progress.
import type { FnTest, Lang, Sig, SqlTest } from '../lib/runner';
import type { WebCheck } from '../lib/webcheck';
import { supabase } from '../lib/supabase';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type ProgressStatus = 'solved' | 'revisit' | 'attempted';

export interface SheetSummary {
  id: string;
  title: string;
  blurb: string;
  kind: 'dsa' | 'language' | 'sql' | 'practice';
  skill_topic: string | null;
  total: number;
  easy: number;
  medium: number;
  hard: number;
  runnable: number;
  solved: number;
  revisit: number;
}

export type ProblemKind = 'code' | 'sql' | 'web' | 'mcq' | 'typed';
export interface McqTest {
  options: string[];
  answer: number;
}
export interface TypedTest {
  accept: string[];
  exact?: boolean;
}

export interface Problem {
  kind: ProblemKind;
  explanation: string;
  id: string;
  sheet_id: string;
  topic: string;
  subtopic: string;
  title: string;
  difficulty: Difficulty;
  sort: number;
  must_do: boolean;
  statement: string;
  langs: Partial<Record<Lang | 'html', { starter: string; sig?: Sig }>>;
  entry: string;
  setup: string;
  tests: (FnTest | SqlTest | WebCheck | McqTest | TypedTest)[];
  hints: string[];
  external_url: string | null;
}

export interface Progress {
  problem_id: string;
  status: ProgressStatus;
  language: string | null;
  code: string | null;
}

const LIST_COLS = 'id, sheet_id, topic, subtopic, title, difficulty, sort, must_do, kind, external_url';

export async function sheetSummaries(): Promise<SheetSummary[]> {
  const { data, error } = await supabase.rpc('coding_sheet_summary');
  if (error) throw new Error(error.message);
  return (data as SheetSummary[]) ?? [];
}

export async function sheetProblems(sheet: string): Promise<Problem[]> {
  const { data, error } = await supabase.from('coding_problems').select(LIST_COLS).eq('sheet_id', sheet).eq('live', true).order('sort');
  if (error) throw new Error(error.message);
  return (data as Problem[]) ?? [];
}

export async function problem(id: string): Promise<Problem | null> {
  const { data, error } = await supabase.from('coding_problems').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Problem | null;
}

export async function myProgress(ids?: string[]): Promise<Record<string, Progress>> {
  let q = supabase.from('coding_progress').select('problem_id, status, language, code');
  if (ids?.length) q = q.in('problem_id', ids);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return Object.fromEntries(((data as Progress[]) ?? []).map((p) => [p.problem_id, p]));
}

export async function setProgress(problemId: string, status: ProgressStatus | null, language?: string, code?: string) {
  const { error } = await supabase.rpc('set_coding_progress', { p_problem: problemId, p_status: status, p_language: language ?? null, p_code: code ?? null });
  if (error) throw new Error(error.message);
}

export const DIFF_COLOR: Record<Difficulty, string> = { easy: '#22C55E', medium: '#F59E0B', hard: '#EF4444' };
export const DIFF_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export const KIND_LABEL: Record<ProblemKind, string> = { code: 'Code', sql: 'SQL', web: 'HTML/CSS', mcq: 'Quiz', typed: 'Answer' };

/** A typed answer matches if it equals an accepted one, ignoring case, extra spaces and a trailing semicolon. */
export function typedMatches(answer: string, t: TypedTest) {
  const norm = (s: string) => (t.exact ? s.trim() : s.trim().replace(/\s+/g, ' ').replace(/;$/, '').toLowerCase());
  const a = norm(answer);
  return !!a && t.accept.some((x) => norm(x) === a);
}

/** Picks a random problem from the list, preferring ones not solved yet. */
export function pickNext(list: Pick<Problem, 'id' | 'external_url'>[], progress: Record<string, Progress>, notId?: string) {
  const inApp = list.filter((p) => !p.external_url && p.id !== notId);
  const fresh = inApp.filter((p) => progress[p.id]?.status !== 'solved');
  const pool = fresh.length ? fresh : inApp;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}
