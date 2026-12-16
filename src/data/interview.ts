// AI Interviewer (Edge Function "interview", table interviews in 0104): start, reply (text and/or code), finish
// (scorecard), and voice: speech to text (Whisper) and the interviewer's voice (TTS, with a browser fallback on web).
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

export type InterviewKind = 'full' | 'technical' | 'coding' | 'behavioral';
export type InterviewStage = 'intro' | 'technical' | 'coding' | 'behavioral' | 'wrapup';
export const LEVELS = ['Intern', 'Fresher', 'Junior (1-3 years)', 'Mid-level (3-5 years)'] as const;
export const KINDS: { key: InterviewKind; label: string; blurb: string; minutes: string }[] = [
  { key: 'full', label: 'Full loop', blurb: 'Intro, technical, live coding and behavioral, like a real onsite round.', minutes: '30-40 min' },
  { key: 'technical', label: 'Technical', blurb: 'Concepts and trade-offs for the role, with deep follow-ups.', minutes: '20-25 min' },
  { key: 'coding', label: 'Coding', blurb: 'A live problem: think aloud, write code, get it reviewed.', minutes: '25-35 min' },
  { key: 'behavioral', label: 'HR / Behavioral', blurb: 'Teamwork, conflict, ownership. Practise the STAR format.', minutes: '15-20 min' },
];
export const INTERVIEW_LANGS = [
  { key: 'python', label: 'Python' },
  { key: 'javascript', label: 'JavaScript' },
  { key: 'java', label: 'Java' },
  { key: 'cpp', label: 'C++' },
  { key: 'typescript', label: 'TypeScript' },
  { key: 'c', label: 'C' },
  { key: 'go', label: 'Go' },
  { key: 'sql', label: 'SQL' },
] as const;
export const STAGE_LABEL: Record<InterviewStage, string> = { intro: 'Intro', technical: 'Technical', coding: 'Coding', behavioral: 'Behavioral', wrapup: 'Wrap-up' };
export const STAGES_FOR: Record<InterviewKind, InterviewStage[]> = {
  full: ['intro', 'technical', 'coding', 'behavioral', 'wrapup'],
  technical: ['intro', 'technical', 'wrapup'],
  coding: ['intro', 'coding', 'wrapup'],
  behavioral: ['intro', 'behavioral', 'wrapup'],
};

export interface CodeTask {
  title: string;
  prompt: string;
  examples: string;
  language: string;
  starter: string;
}
export interface Turn {
  who: 'ai' | 'me';
  text: string;
  code?: string;
  lang?: string;
  run?: string;
  task?: CodeTask;
  at: string;
}
export interface Scorecard {
  overall: number;
  verdict: 'Strong hire' | 'Hire' | 'Lean hire' | 'Lean no hire' | 'No hire';
  summary: string;
  dimensions: { name: string; score: number; evidence: string }[];
  strengths: string[];
  improvements: string[];
  code_review: { correctness: string; complexity: string; edge_cases: string; style: string; better_approach: string } | null;
  moments: { quote: string; note: string }[];
  practice_topics: string[];
}
export interface InterviewRow {
  id: string;
  role: string;
  role_title: string;
  level: string;
  kind: InterviewKind;
  lang: string;
  status: 'live' | 'done' | 'abandoned';
  stage: InterviewStage;
  turns: Turn[];
  task: CodeTask | null;
  report: Scorecard | null;
  score: number | null;
  created_at: string;
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('interview', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const j = await ctx.json();
        if (j?.error) msg = j.error;
      } catch {}
    }
    if (/Failed to send a request|not found|404/i.test(msg)) msg = 'The interviewer is being set up. Try again in a few minutes.';
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const startInterview = (p: { role: string; roleTitle: string; blurb?: string; topics?: string[]; level: string; kind: InterviewKind; lang: string }) =>
  call<{ id: string; say: string; stage: InterviewStage; task: CodeTask | null; max: number }>({ action: 'start', ...p });
export const replyInterview = (p: { id: string; text?: string; code?: string; lang?: string; run?: string }) =>
  call<{ say: string; stage: InterviewStage; task: CodeTask | null; end: boolean; newTask: boolean }>({ action: 'reply', ...p });
export const finishInterview = (id: string) => call<{ report: Scorecard | null; abandoned?: boolean }>({ action: 'finish', id });

export async function loadInterview(id: string): Promise<InterviewRow | null> {
  const { data, error } = await supabase.from('interviews').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as InterviewRow | null;
}
export async function myInterviews(): Promise<Pick<InterviewRow, 'id' | 'role_title' | 'level' | 'kind' | 'status' | 'score' | 'created_at'>[]> {
  const { data, error } = await supabase.from('interviews').select('id, role_title, level, kind, status, score, created_at').order('created_at', { ascending: false }).limit(20);
  if (error) throw new Error(error.message);
  return data ?? [];
}
export async function deleteInterview(id: string) {
  const { error } = await supabase.from('interviews').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------- voice
async function toBase64(uri: string): Promise<string> {
  if (Platform.OS !== 'web') return new File(uri).base64();
  const blob = await (await fetch(uri)).blob();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(new Error('Could not read the recording'));
    r.readAsDataURL(blob);
  });
}

/** Turns a recorded answer into text (Whisper on the server). */
export async function transcribeClip(uri: string): Promise<string> {
  const audio = await toBase64(uri);
  const mime = Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4';
  const r = await call<{ text: string }>({ action: 'transcribe', audio, mime });
  return r.text;
}

let ttsOff = false;
/**
 * The interviewer's voice: a playable URI for this line, or null (then the caller can use the browser voice on web,
 * or just show text). Server TTS that fails once is not retried this session.
 */
export async function speechFor(text: string): Promise<string | null> {
  if (ttsOff) return null;
  try {
    const r = await call<{ audio: string | null }>({ action: 'speak', text });
    if (!r.audio) {
      ttsOff = true;
      return null;
    }
    if (Platform.OS === 'web') return `data:audio/wav;base64,${r.audio}`;
    const f = new File(Paths.cache, `interviewer-${Date.now()}.wav`);
    await f.write(r.audio, { encoding: 'base64' });
    return f.uri;
  } catch {
    return null;
  }
}

/** Web fallback voice (SpeechSynthesis). Returns false when not available. */
export function browserSpeak(text: string, onEnd?: () => void): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 1.02;
  u.onend = () => onEnd?.();
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return true;
}
export function stopBrowserSpeech() {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}
