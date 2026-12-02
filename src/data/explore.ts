// Explore & Social: typed wrappers over the discovery RPCs in supabase/migrations/0011_explore.sql, plus a demo-mode
// fallback computed from local state. Every number shown in cloud mode comes from these RPCs (real rows only).
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { AppState, User } from './types';

// ---------------------------------------------------------------- types
export type ThreadCategory = 'career' | 'interviews' | 'stacks' | 'learning' | 'build' | 'freelance' | 'campus' | 'city' | 'offtopic' | 'general';
export const CATEGORIES: { id: ThreadCategory; label: string }[] = [
  { id: 'career', label: 'Career and jobs' },
  { id: 'interviews', label: 'Interviews' },
  { id: 'stacks', label: 'Stacks' },
  { id: 'learning', label: 'Learning' },
  { id: 'build', label: 'Build and ship' },
  { id: 'freelance', label: 'Freelance' },
  { id: 'campus', label: 'Campus' },
  { id: 'city', label: 'City' },
  { id: 'offtopic', label: 'Off-topic' },
  { id: 'general', label: 'General' },
];
export const categoryLabel = (id?: string) => CATEGORIES.find((c) => c.id === id)?.label ?? 'General';

export interface PersonCard {
  id: string;
  username: string;
  name: string;
  role: string;
  title: string;
  stack: string[];
  city: string;
  college: string;
  goal: string;
  statusTag: string;
  rep: number;
  mentorStatus: string;
  skillLevel: string | null;
  followers: number;
  mutuals: number;
  following: boolean;
  online: boolean;
  activeWeek: boolean;
  reason: string;
}
export interface TrendingPost {
  id: string;
  trend: number;
  votes: number;
  saves: number;
  comments: number;
  authorId: string | null;
  title: string | null;
  body: string;
  type: string;
  threadId: string | null;
  createdAt: number;
}
export interface TrendingThread {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ThreadCategory;
  memberCount: number;
  newMembers: number;
  postsWeek: number;
  commentsWeek: number;
  joined: boolean;
  myRole: string | null;
}
export interface Riser {
  id: string;
  username: string;
  name: string;
  role: string;
  rep: number;
  gained: number;
  following: boolean;
}
export interface LiveClass {
  id: string;
  title: string;
  topic: string;
  topicName: string;
  hostId: string;
  hostName: string;
  hostUsername: string;
  podId: string | null;
  startsAt: number;
  minutes: number;
  going: number;
  attending: boolean;
  live: boolean;
}
export interface OpenSquad {
  id: string;
  name: string;
  description: string;
  ideaType: string;
  status: string;
  stack: string[];
  ownerId: string;
  members: number;
  openings: { id: string; role: string; skills: string[]; commitment: string }[];
  applied: boolean;
  isMember: boolean;
  match: number;
}
export interface Pulse {
  online: number;
  postsWeek: number;
  winsWeek: number;
  hiresTotal: number;
  membersWeek: number;
  members: number;
  threads: number;
  classesUpcoming: number;
}
export interface PeopleFilters {
  q?: string;
  stack?: string;
  city?: string;
  college?: string;
  goal?: string;
  open?: boolean;
  mentors?: boolean;
  suggest?: boolean;
  limit?: number;
  offset?: number;
}
export interface SearchResults {
  people: PersonCard[];
  threads: { id: string; slug: string; name: string; description: string; category: string; memberCount: number }[];
  posts: { id: string; title: string | null; body: string; score: number; authorId: string | null; threadId: string | null; createdAt: number; comments: number }[];
  squads: { id: string; name: string; ideaType: string; status: string; roles: string[] }[];
  opportunities: { id: string; title: string; sub: string }[];
}

type Row = Record<string, any>;
const n = (v: unknown) => Number(v ?? 0) || 0;
const ts = (v: unknown) => (v ? new Date(String(v)).getTime() : 0);
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

const mapPerson = (r: Row): PersonCard => ({
  id: r.id,
  username: r.username,
  name: r.name,
  role: r.role ?? '',
  title: r.title ?? '',
  stack: r.stack ?? [],
  city: r.city ?? '',
  college: r.college ?? '',
  goal: r.goal ?? '',
  statusTag: r.status_tag ?? '',
  rep: n(r.rep),
  mentorStatus: r.mentor_status ?? 'none',
  skillLevel: r.skill_level ?? null,
  followers: n(r.followers),
  mutuals: n(r.mutuals),
  following: !!r.following,
  online: !!r.online,
  activeWeek: !!r.active_week,
  reason: r.reason ?? '',
});

// ---------------------------------------------------------------- RPC wrappers (cloud)
export async function loadPeople(f: PeopleFilters = {}): Promise<PersonCard[]> {
  const rows = await rpc<Row[]>('explore_people', {
    p_q: f.q?.trim() || null,
    p_stack: f.stack || null,
    p_city: f.city || null,
    p_college: f.college || null,
    p_goal: f.goal || null,
    p_open: !!f.open,
    p_mentors: !!f.mentors,
    p_suggest: f.suggest ?? true,
    p_limit: f.limit ?? 30,
    p_offset: f.offset ?? 0,
  });
  return (rows ?? []).map(mapPerson);
}
export async function loadTrendingPosts(days = 7, limit = 20): Promise<TrendingPost[]> {
  const rows = await rpc<Row[]>('trending_posts', { p_days: days, p_limit: limit });
  return (rows ?? []).map((r) => ({
    id: r.post_id,
    trend: n(r.trend_score),
    votes: n(r.votes),
    saves: n(r.saves),
    comments: n(r.comments),
    authorId: r.author_id ?? null,
    title: r.title ?? null,
    body: r.body ?? '',
    type: r.post_type ?? 'text',
    threadId: r.thread_id ?? null,
    createdAt: ts(r.created_at),
  }));
}
export async function loadTrendingThreads(limit = 12, category?: string): Promise<TrendingThread[]> {
  const rows = await rpc<Row[]>('trending_threads', { p_limit: limit, p_category: category || null });
  return (rows ?? []).map((r) => ({
    id: r.thread_id,
    slug: r.slug,
    name: r.name,
    description: r.description ?? '',
    category: (r.category ?? 'general') as ThreadCategory,
    memberCount: n(r.member_count),
    newMembers: n(r.new_members),
    postsWeek: n(r.posts_week),
    commentsWeek: n(r.comments_week),
    joined: !!r.joined,
    myRole: r.my_role ?? null,
  }));
}
export async function loadRisers(limit = 10): Promise<Riser[]> {
  const rows = await rpc<Row[]>('rising_builders', { p_limit: limit });
  return (rows ?? []).map((r) => ({ id: r.user_id, username: r.username, name: r.name, role: r.role ?? '', rep: n(r.rep), gained: n(r.gained), following: !!r.following }));
}
export async function loadClasses(limit = 12): Promise<LiveClass[]> {
  const rows = await rpc<Row[]>('explore_classes', { p_limit: limit });
  return (rows ?? []).map((r) => ({
    id: r.class_id,
    title: r.title,
    topic: r.topic,
    topicName: r.topic_name ?? r.topic,
    hostId: r.host_id,
    hostName: r.host_name ?? '',
    hostUsername: r.host_username ?? '',
    podId: r.pod_id ?? null,
    startsAt: ts(r.starts_at),
    minutes: n(r.minutes),
    going: n(r.going),
    attending: !!r.attending,
    live: !!r.live,
  }));
}
export async function loadOpenSquads(limit = 12): Promise<OpenSquad[]> {
  const rows = await rpc<Row[]>('open_squads', { p_limit: limit });
  return (rows ?? []).map((r) => ({
    id: r.squad_id,
    name: r.name,
    description: r.description ?? '',
    ideaType: r.idea_type ?? '',
    status: r.status,
    stack: r.stack ?? [],
    ownerId: r.owner_id,
    members: n(r.members),
    openings: (r.openings ?? []) as OpenSquad['openings'],
    applied: !!r.applied,
    isMember: !!r.is_member,
    match: n(r.match),
  }));
}
export async function loadPulse(): Promise<Pulse> {
  const p = await rpc<Row>('explore_pulse');
  return {
    online: n(p?.online),
    postsWeek: n(p?.posts_week),
    winsWeek: n(p?.wins_week),
    hiresTotal: n(p?.hires_total),
    membersWeek: n(p?.members_week),
    members: n(p?.members),
    threads: n(p?.threads),
    classesUpcoming: n(p?.classes_upcoming),
  };
}
export async function searchAll(q: string, limit = 8): Promise<SearchResults> {
  const [r, opp] = await Promise.all([rpc<Row>('explore_search', { p_q: q, p_limit: limit }), searchOpportunities(q, limit)]);
  return {
    people: ((r?.people ?? []) as Row[]).map(mapPerson),
    threads: ((r?.threads ?? []) as Row[]).map((t) => ({ id: t.id, slug: t.slug, name: t.name, description: t.description ?? '', category: t.category, memberCount: n(t.member_count) })),
    posts: ((r?.posts ?? []) as Row[]).map((p) => ({
      id: p.id,
      title: p.title ?? null,
      body: p.body ?? '',
      score: n(p.score),
      authorId: p.author_id ?? null,
      threadId: p.thread_id ?? null,
      createdAt: ts(p.created_at),
      comments: n(p.comments),
    })),
    squads: ((r?.squads ?? []) as Row[]).map((s) => ({ id: s.id, name: s.name, ideaType: s.idea_type ?? '', status: s.status, roles: s.roles ?? [] })),
    opportunities: opp,
  };
}
/** Opportunities are owned by another package; search them through normal RLS and skip quietly if the table isn't there. */
async function searchOpportunities(q: string, limit: number): Promise<SearchResults['opportunities']> {
  try {
    const { data, error } = await supabase.from('opportunities').select('*').ilike('title', `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`).limit(limit);
    if (error || !data) return [];
    return (data as Row[]).map((o) => ({
      id: String(o.id),
      title: String(o.title ?? 'Opportunity'),
      sub: [o.type, o.org_name, o.city || o.work_mode].filter(Boolean).join(' · '),
    }));
  } catch {
    return [];
  }
}
export const setThreadCategory = (threadId: string, category: ThreadCategory) => rpc<void>('set_thread_category', { p_thread: threadId, p_category: category });
export async function markNotificationRead(id: string) {
  await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null);
}

// ---------------------------------------------------------------- demo-mode fallbacks (local sample data)
export function localPeople(state: AppState, me: User, f: PeopleFilters = {}): PersonCard[] {
  const q = f.q?.trim().toLowerCase();
  return Object.values(state.users)
    .filter((u) => u.id !== me.id && u.searchable !== false && !state.blocked.includes(u.id))
    .filter((u) => !(f.suggest ?? true) || !me.following.includes(u.id))
    .filter((u) => !q || `${u.name} ${u.username} ${u.role} ${u.city} ${u.college} ${u.stack.join(' ')}`.toLowerCase().includes(q))
    .filter((u) => !f.stack || u.stack.some((s) => s.toLowerCase() === f.stack!.toLowerCase()))
    .filter((u) => !f.city || u.city.toLowerCase() === f.city.toLowerCase())
    .filter((u) => !f.college || u.college.toLowerCase() === f.college.toLowerCase())
    .filter((u) => !f.goal || u.goal === f.goal)
    .filter((u) => !f.open || u.statusTag === 'Open to work')
    .filter((u) => !f.mentors || u.mentorStatus === 'mentor' || u.mentorStatus === 'submentor')
    .map((u) => {
      const common = u.stack.find((s) => me.stack.includes(s));
      const overlap = u.stack.filter((s) => me.stack.includes(s)).length;
      const sameCollege = !!u.college && u.college === me.college;
      const sameCity = !!u.city && u.city === me.city;
      const score = overlap * 3 + (sameCollege ? 4 : 0) + (sameCity ? 2 : 0) + (u.goal === me.goal ? 1 : 0);
      return {
        p: {
          id: u.id,
          username: u.username,
          name: u.name,
          role: u.role,
          title: u.title ?? '',
          stack: u.stack,
          city: u.city,
          college: u.showCollege === false ? '' : u.college,
          goal: u.goal,
          statusTag: u.statusTag,
          rep: u.rep,
          mentorStatus: u.mentorStatus ?? 'none',
          skillLevel: u.skillLevel ?? null,
          followers: Object.values(state.users).filter((x) => x.following.includes(u.id)).length,
          mutuals: 0,
          following: me.following.includes(u.id),
          online: false,
          activeWeek: false,
          reason: sameCollege ? `Also at ${u.college}` : common ? `Also builds with ${common}` : sameCity ? `Also in ${u.city}` : 'Builder on Shipyard',
        },
        score,
      };
    })
    .sort((a, b) => b.score - a.score || b.p.rep - a.p.rep)
    .map((x) => x.p)
    .slice(f.offset ?? 0, (f.offset ?? 0) + (f.limit ?? 30));
}
export function localTrendingPosts(state: AppState, now: number, days = 7): TrendingPost[] {
  return state.posts
    .filter((p) => now - p.createdAt < days * 86_400_000 && !state.blocked.includes(p.authorId))
    .map((p) => ({
      id: p.id,
      trend: Math.max(0, p.score ?? 0) + 1.5 * p.comments.length,
      votes: p.score ?? 0,
      saves: 0,
      comments: p.comments.length,
      authorId: p.authorId,
      title: p.title ?? null,
      body: p.body,
      type: p.type,
      threadId: p.threadId ?? null,
      createdAt: p.createdAt,
    }))
    .sort((a, b) => b.trend - a.trend || b.createdAt - a.createdAt);
}
export function localThreads(state: AppState, now: number): TrendingThread[] {
  return [...state.threads]
    .sort((a, b) => b.memberCount - a.memberCount)
    .map((t) => ({
      id: t.id,
      slug: t.slug,
      name: t.name,
      description: t.description,
      category: 'general' as ThreadCategory,
      memberCount: t.memberCount,
      newMembers: 0,
      postsWeek: state.posts.filter((p) => p.threadId === t.id && now - p.createdAt < 7 * 86_400_000).length,
      commentsWeek: 0,
      joined: t.joined,
      myRole: t.myRole ?? null,
    }));
}
export function localSquads(state: AppState, me: User): OpenSquad[] {
  return state.squads
    .filter((s) => s.status !== 'shipped' && s.openings.some((o) => o.status === 'open') && !state.blocked.includes(s.ownerId))
    .map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      ideaType: s.ideaType,
      status: s.status,
      stack: s.stack,
      ownerId: s.ownerId,
      members: s.members.length,
      openings: s.openings.filter((o) => o.status === 'open').map((o) => ({ id: o.id, role: o.role, skills: o.skills, commitment: o.commitment })),
      applied: s.openings.some((o) => o.applications.some((a) => a.userId === me.id)),
      isMember: s.members.some((m) => m.userId === me.id),
      match: s.stack.filter((x) => me.stack.includes(x)).length,
    }));
}
export function localPulse(state: AppState, now: number): Pulse {
  const week = (t: number) => now - t < 7 * 86_400_000;
  return {
    online: 0,
    postsWeek: state.posts.filter((p) => week(p.createdAt)).length,
    winsWeek: state.wins.filter((w) => week(w.createdAt)).length,
    hiresTotal: state.wins.filter((w) => w.type === 'job' || w.type === 'gig').length,
    membersWeek: 0,
    members: Object.keys(state.users).length,
    threads: state.threads.length,
    classesUpcoming: 0,
  };
}

// ---------------------------------------------------------------- hooks
/** Loads `fn` whenever the screen gains focus, when `key` changes, and on demand (`refresh`).
 *  Keeps the last good value while refreshing. */
export function useFocusLoad<T>(fn: () => Promise<T>, key = '') {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const run = useCallback(() => {
    const id = ++seq.current;
    Promise.resolve().then(() => id === seq.current && setLoading(true));
    fnRef
      .current()
      .then((d) => {
        if (id !== seq.current) return;
        setData(d);
        setError(null);
      })
      .catch((e: unknown) => {
        if (id !== seq.current) return;
        setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (id === seq.current) setLoading(false);
      });
  }, []);
  useFocusEffect(
    useCallback(() => {
      run();
      return () => {
        seq.current++;
      };
    }, [run, key]), // eslint-disable-line react-hooks/exhaustive-deps
  );
  return { data, error, loading, refresh: run };
}

export interface ExploreData {
  pulse: Pulse;
  classes: LiveClass[];
  posts: TrendingPost[];
  threads: TrendingThread[];
  people: PersonCard[];
  risers: Riser[];
  squads: OpenSquad[];
}
/** Everything the Explore hub needs, in one round of parallel RPCs (cloud) or from local data (demo). */
export function loadExploreHub(cloud: boolean, state: AppState, me: User): Promise<ExploreData> {
  const now = Date.now();
  if (!cloud) {
    return Promise.resolve({
      pulse: localPulse(state, now),
      classes: [],
      posts: localTrendingPosts(state, now).slice(0, 10),
      threads: localThreads(state, now),
      people: localPeople(state, me, { limit: 12 }),
      risers: [],
      squads: localSquads(state, me),
    });
  }
  // One failing section must not blank the whole page.
  const safe = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  return Promise.all([
    safe(loadPulse(), localPulse(state, now)),
    safe(loadClasses(10), []),
    safe(loadTrendingPosts(7, 10), []),
    safe(loadTrendingThreads(100), []),
    safe(loadPeople({ limit: 12 }), []),
    safe(loadRisers(8), []),
    safe(loadOpenSquads(8), []),
  ]).then(([pulse, classes, posts, threads, people, risers, squads]) => ({ pulse, classes, posts, threads, people, risers, squads }));
}
