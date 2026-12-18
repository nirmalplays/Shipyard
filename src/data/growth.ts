// Growth features (0095, 0097): opportunity fit, hashtags, drafts + scheduled posts, Project of the Week,
// 1:1 mentor sessions, mentor ratings + ranking, and the public coding-profile cards (GitHub, LeetCode).
import { supabase } from '../lib/supabase';

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ---- Opportunity fit
export interface FitSkill {
  skill: string;
  score: number;
  topic: string | null;
  source: 'cert' | 'practice' | 'stack' | null;
}
export interface Fit {
  /** null until the member holds at least one Skill Check certificate (70%+). */
  score: number | null;
  /** Unverified guess from practice and stack (not shown as a fit score). */
  estimate?: number | null;
  verified?: boolean;
  skills: FitSkill[];
}
export const loadFit = (oppId: string) => rpc<Fit | null>('opportunity_fit', { p_id: oppId });

// ---- Hashtags
export const HASHTAG = /(^|[^A-Za-z0-9_&#])#([A-Za-z][A-Za-z0-9_]{1,29})/g;
export const trendingHashtags = (days = 7, limit = 12) => rpc<{ tag: string; posts: number }[]>('trending_hashtags', { p_days: days, p_limit: limit });

// ---- Drafts + scheduled posts
export interface DraftPayload {
  type?: string;
  title?: string | null;
  body?: string;
  code?: string | null;
  lang?: string | null;
  link?: string | null;
  media?: unknown[] | null;
}
export interface Draft {
  id: string;
  payload: DraftPayload;
  publish_at: string | null;
  status: 'draft' | 'scheduled' | 'published' | 'failed';
  error: string | null;
  updated_at: string;
}
export const saveDraft = (payload: DraftPayload, publishAt: Date | null = null, id?: string) =>
  rpc<string>('save_post_draft', { p_payload: payload, p_publish_at: publishAt ? publishAt.toISOString() : null, p_id: id ?? null });
export const deleteDraft = (id: string) => rpc<void>('delete_post_draft', { p_id: id });
export async function loadDrafts(): Promise<Draft[]> {
  const { data, error } = await supabase
    .from('post_drafts')
    .select('id, payload, publish_at, status, error, updated_at')
    .in('status', ['draft', 'scheduled', 'failed'])
    .order('updated_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return (data ?? []) as Draft[];
}

// ---- Project of the Week
export const loadSpotlight = () => rpc<{ post_id: string; note: string; picked: boolean } | null>('spotlight_current');
export const setSpotlight = (postId: string | null, note = '') => rpc<void>('admin_set_spotlight', { p_post: postId, p_note: note });

// ---- 1:1 mentor sessions
export interface Slot {
  id: string;
  mentor_id: string;
  starts_at: string;
  minutes: number;
  topic: string | null;
  topic_name: string | null;
  note: string;
  status: 'open' | 'booked' | 'cancelled';
  mine: boolean;
  booked_by_me: boolean;
  booked_by: string | null;
  booking_note: string | null;
  mentor_name?: string;
  booker_name?: string | null;
}
export const addSlot = (at: Date, minutes: number, topic: string | null, note: string) =>
  rpc<string>('add_mentor_slot', { p_at: at.toISOString(), p_minutes: minutes, p_topic: topic, p_note: note });
export const slotsFor = (mentorId: string) => rpc<Slot[]>('mentor_slots_for', { p_mentor: mentorId });
export const mySessions = () => rpc<Slot[]>('my_mentor_sessions');
export const bookSlot = (slotId: string, note: string) => rpc<{ conv_id: string }>('book_mentor_slot', { p_slot: slotId, p_note: note });
export const cancelSlot = (slotId: string) => rpc<void>('cancel_mentor_slot', { p_slot: slotId });

// ---- Ratings + ranking
export interface PendingRating {
  kind: 'class' | 'session';
  ref_id: string;
  title: string;
  mentor_id: string;
  mentor_name: string;
  role: string;
  ended_at: string;
}
export interface RatingSummary {
  avg: number | null;
  count: number;
  dist: Record<'1' | '2' | '3' | '4' | '5', number>;
  classes: number;
  sessions: number;
  recent: { stars: number; comment: string; kind: string; at: string }[];
}
export interface RankedMentor {
  id: string;
  name: string;
  username: string;
  role: 'mentor' | 'submentor' | 'none' | null;
  college: string | null;
  avg: number;
  count: number;
  score: number;
  taught: number;
  open_slots: number;
  /** Can be booked now (mentor and not paused) (0116). */
  bookable?: boolean;
  /** The next free 30-minute start, if they've set hours. */
  next_free?: string | null;
  /** Topics approved by application (beyond certified ones). */
  approved?: { topic: string; name: string }[];
  /** pct is null unless the mentor shows their scores. */
  certs: { topic: string; name: string; pct: number | null }[];
}
export const pendingRatings = () => rpc<PendingRating[]>('my_pending_ratings');
export const rateMentor = (kind: 'class' | 'session', ref: string, stars: number, comment: string) =>
  rpc<void>('rate_mentor', { p_kind: kind, p_ref: ref, p_stars: stars, p_comment: comment });
/** Certified Skill Check scores (70%+ = verified badge on the profile). */
export async function loadCerts(uid: string): Promise<{ topic: string; name: string; pct: number }[]> {
  const { data, error } = await supabase.from('skill_certs').select('topic, best_pct, skill_topics(name)').eq('user_id', uid).order('best_pct', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: { topic: string; best_pct: number; skill_topics: { name: string } | { name: string }[] | null }) => ({
    topic: r.topic,
    pct: r.best_pct,
    name: (Array.isArray(r.skill_topics) ? r.skill_topics[0]?.name : r.skill_topics?.name) ?? r.topic,
  }));
}
export const ratingSummary = (mentorId: string) => rpc<RatingSummary>('mentor_rating_summary', { p_mentor: mentorId });
export const mentorRanking = (topic: string | null = null) => rpc<RankedMentor[]>('mentor_leaderboard', { p_topic: topic, p_limit: 100 });

// ---- Coding profile cards (public APIs, no keys). Cached per session.
export interface GitHubCard {
  login: string;
  name: string | null;
  avatar: string;
  repos: number;
  followers: number;
  top: { name: string; stars: number; lang: string | null; url: string }[];
  langs: string[];
}
export interface LeetCodeCard {
  username: string;
  solved: number;
  easy: number;
  medium: number;
  hard: number;
  ranking: number | null;
}
const cache = new Map<string, unknown>();

/** "github.com/foo", "https://github.com/foo/" or "foo" -> "foo". */
export const handleFrom = (v: string | undefined, host: string) =>
  (v ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(new RegExp(`^(www\\.)?${host.replace('.', '\\.')}/(u/)?`, 'i'), '')
    .replace(/[/?#].*$/, '')
    .replace(/^@/, '');

export async function loadGitHub(handle: string): Promise<GitHubCard | null> {
  const h = handle.trim();
  if (!/^[A-Za-z0-9-]{1,39}$/.test(h)) return null;
  const k = 'gh:' + h.toLowerCase();
  if (cache.has(k)) return cache.get(k) as GitHubCard | null;
  try {
    const [u, r] = await Promise.all([
      fetch(`https://api.github.com/users/${h}`).then((x) => (x.ok ? x.json() : null)),
      fetch(`https://api.github.com/users/${h}/repos?per_page=100&sort=updated`).then((x) => (x.ok ? x.json() : [])),
    ]);
    if (!u) return null;
    const repos = (Array.isArray(r) ? r : []).filter((x: { fork: boolean }) => !x.fork);
    const top = [...repos]
      .sort((a: { stargazers_count: number }, b: { stargazers_count: number }) => b.stargazers_count - a.stargazers_count)
      .slice(0, 3)
      .map((x: { name: string; stargazers_count: number; language: string | null; html_url: string }) => ({ name: x.name, stars: x.stargazers_count, lang: x.language, url: x.html_url }));
    const count = new Map<string, number>();
    for (const x of repos as { language: string | null }[]) if (x.language) count.set(x.language, (count.get(x.language) ?? 0) + 1);
    const card: GitHubCard = {
      login: u.login,
      name: u.name,
      avatar: u.avatar_url,
      repos: u.public_repos,
      followers: u.followers,
      top,
      langs: [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([l]) => l),
    };
    cache.set(k, card);
    return card;
  } catch {
    return null;
  }
}

export async function loadLeetCode(handle: string): Promise<LeetCodeCard | null> {
  const h = handle.trim();
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(h)) return null;
  const k = 'lc:' + h.toLowerCase();
  if (cache.has(k)) return cache.get(k) as LeetCodeCard | null;
  try {
    const res = await fetch('https://leetcode.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
      body: JSON.stringify({
        query: 'query($u:String!){matchedUser(username:$u){username profile{ranking} submitStats{acSubmissionNum{difficulty count}}}}',
        variables: { u: h },
      }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    const m = j?.data?.matchedUser;
    if (!m) return null;
    const by = (d: string) => (m.submitStats?.acSubmissionNum ?? []).find((x: { difficulty: string }) => x.difficulty === d)?.count ?? 0;
    const card: LeetCodeCard = { username: m.username, solved: by('All'), easy: by('Easy'), medium: by('Medium'), hard: by('Hard'), ranking: m.profile?.ranking ?? null };
    cache.set(k, card);
    return card;
  } catch {
    return null;
  }
}

// ---- Link previews (Open Graph). Phones fetch pages directly; browsers can't (CORS), so web shows the domain only.
export interface LinkPreview {
  url: string;
  host: string;
  title: string | null;
  description: string | null;
  image: string | null;
}
export const URL_RE = /https?:\/\/[^\s<>"')\]]+/i;
export async function loadPreview(url: string, canFetch: boolean): Promise<LinkPreview | null> {
  let host = '';
  try {
    host = new URL(url).host.replace(/^www\./, '');
  } catch {
    return null;
  }
  const k = 'lp:' + url;
  if (cache.has(k)) return cache.get(k) as LinkPreview;
  const base: LinkPreview = { url, host, title: null, description: null, image: null };
  if (!canFetch) return base;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    const res = await fetch(url, { signal: ctl.signal, headers: { Accept: 'text/html' } });
    clearTimeout(t);
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) {
      cache.set(k, base);
      return base;
    }
    const html = (await res.text()).slice(0, 200_000);
    const meta = (name: string) => {
      const m =
        html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)["']`, 'i')) ??
        html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${name}["']`, 'i'));
      return m ? decode(m[1]) : null;
    };
    const title = meta('og:title') ?? meta('twitter:title') ?? (html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)?.[1] ? decode(html.match(/<title[^>]*>([^<]{1,200})<\/title>/i)![1]) : null);
    let image = meta('og:image') ?? meta('twitter:image');
    if (image && !/^https?:/i.test(image)) {
      try {
        image = new URL(image, url).href;
      } catch {
        image = null;
      }
    }
    const p: LinkPreview = { url, host, title: title?.trim().slice(0, 140) ?? null, description: (meta('og:description') ?? meta('description'))?.trim().slice(0, 220) ?? null, image: image?.startsWith('https:') ? image : null };
    cache.set(k, p);
    return p;
  } catch {
    cache.set(k, base);
    return base;
  }
}
function decode(s: string) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

// ---- Pod mentors (0099-0103) + Skill Check pull (0100)
export interface MentorOffer {
  pod_id: string;
  pct: number;
  topic: string;
  topic_name: string | null;
  title: string;
  acting: boolean;
  mentor: string | null;
}
export interface PodMentorState {
  mentor_id: string | null;
  acting: boolean;
  /** null unless the mentor shows their scores. */
  mentor_pct: number | null;
  verified_pod: boolean;
  members: number;
  verified: number;
  my_pct: number | null;
  offer: boolean;
}
export interface PodRank {
  id: string;
  name: string;
  role: string;
  /** null unless that member shows their scores. */
  pct: number | null;
}
export const myMentorOffers = () => rpc<MentorOffer[]>('my_mentor_offers');
export const respondMentorOffer = (pod: string, accept: boolean) => rpc<void>('respond_mentor_offer', { p_pod: pod, p_accept: accept });
export const podMentorState = (pod: string) => rpc<PodMentorState | null>('pod_mentor_state', { p_pod: pod });
export const podLeaderboard = (pod: string) => rpc<PodRank[]>('pod_leaderboard', { p_pod: pod });
export const certifiedTopics = () => rpc<string[]>('certified_topics');
/** Verified skills (70%+) of a member; pct is null unless they show scores (or it's you). */
export const verifiedSkills = (uid: string) => rpc<{ topic: string; name: string; pct: number | null }[]>('verified_skills', { p_uid: uid });

// ---- Classes in any Pod / group chat
export type ClassRights = 'direct' | 'propose' | null;
export const classRights = (conv: string) => rpc<ClassRights>('class_rights', { p_conv: conv });
export const scheduleChatClass = (conv: string, title: string, startsAt: Date, minutes: number) =>
  rpc<string>('schedule_chat_class', { p_conv: conv, p_title: title, p_starts_at: startsAt.toISOString(), p_minutes: minutes });
export const proposeClass = (conv: string, title: string, startsAt: Date, minutes: number) =>
  rpc<string>('propose_class', { p_conv: conv, p_title: title, p_starts_at: startsAt.toISOString(), p_minutes: minutes });
export interface ChatClass {
  id: string;
  title: string;
  host_id: string;
  starts_at: string;
  minutes: number;
  peer: boolean;
}
/** Upcoming classes of a chat (RLS: members only for study Pods). */
export async function chatClasses(conv: string): Promise<ChatClass[]> {
  const { data, error } = await supabase
    .from('classes')
    .select('id, title, host_id, starts_at, minutes, peer')
    .eq('conversation_id', conv)
    .gt('starts_at', new Date(Date.now() - 3 * 3600_000).toISOString())
    .order('starts_at')
    .limit(5);
  if (error) throw new Error(error.message);
  return (data ?? []) as ChatClass[];
}
