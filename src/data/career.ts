// Career toolkit: resume/portfolio, resume reviews, application tracker, mock interviews, Interview Experience Vault,
// referrals board and "Ready to hire". Thin typed wrappers over the RPCs in supabase/migrations/0013_career.sql.
// Cloud-only (needs a real account). Every write is validated, rate-limited and content-checked on the server.
import { supabase } from '../lib/supabase';

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
const t = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0);

// ---------------------------------------------------------------- people
export interface Person {
  id: string;
  name: string;
  username: string;
}
/** Names/usernames for a set of profile ids (profiles are readable by any signed-in member). */
export async function loadPeople(ids: (string | null | undefined)[]): Promise<Record<string, Person>> {
  const uniq = [...new Set(ids.filter((x): x is string => !!x))];
  if (!uniq.length) return {};
  const { data, error } = await supabase.from('profiles').select('id, name, username').in('id', uniq);
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((p) => [p.id, p as Person]));
}

// ---------------------------------------------------------------- Ready to hire
export const setReadyToHire = (on: boolean) => rpc<boolean>('set_ready_to_hire', { p_on: on });
export async function loadReadyToHire(uid: string) {
  const { data, error } = await supabase.from('profiles').select('ready_to_hire').eq('id', uid).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data?.ready_to_hire;
}

// ---------------------------------------------------------------- resume
export interface Experience {
  title: string;
  org: string;
  location?: string;
  start?: string;
  end?: string;
  bullets: string[];
}
export interface ManualProject {
  title: string;
  url?: string;
  description?: string;
  stack?: string;
}
export interface Education {
  school: string;
  degree?: string;
  start?: string;
  end?: string;
  score?: string;
}
export interface ResumeLinks {
  github?: string;
  linkedin?: string;
  portfolio?: string;
  email?: string;
}
export interface Resume {
  userId: string;
  headline: string;
  summary: string;
  skills: string[];
  experience: Experience[];
  projects: ManualProject[];
  projectIds: string[];
  education: Education[];
  links: ResumeLinks;
  achievements: string[];
  isPublic: boolean;
  updatedAt: number;
}
export interface ShipyardProject {
  id: string;
  title: string;
  tagline: string;
  liveUrl: string | null;
  repoUrl: string | null;
  stack: string[];
  role: string;
}
export const SECTIONS = ['headline', 'summary', 'skills', 'experience', 'projects', 'education', 'links', 'achievements'] as const;
export type Section = (typeof SECTIONS)[number] | 'general';
export const SECTION_LABEL: Record<Section, string> = {
  headline: 'Headline',
  summary: 'Summary',
  skills: 'Skills',
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  links: 'Links',
  achievements: 'Achievements',
  general: 'General',
};

export function emptyResume(userId: string): Resume {
  return { userId, headline: '', summary: '', skills: [], experience: [], projects: [], projectIds: [], education: [], links: {}, achievements: [], isPublic: false, updatedAt: 0 };
}
function mapResume(r: any): Resume {
  return {
    userId: r.user_id,
    headline: r.headline ?? '',
    summary: r.summary ?? '',
    skills: r.skills ?? [],
    experience: (r.experience ?? []).map((e: Partial<Experience>) => ({ ...e, title: e.title ?? '', org: e.org ?? '', bullets: Array.isArray(e.bullets) ? e.bullets : [] })),
    projects: r.projects ?? [],
    projectIds: r.project_ids ?? [],
    education: r.education ?? [],
    links: r.links ?? {},
    achievements: (r.achievements ?? []).filter((x: unknown) => typeof x === 'string'),
    isPublic: !!r.is_public,
    updatedAt: t(r.updated_at),
  };
}
/** A resume by owner id; null if it doesn't exist or you may not read it (RLS). */
export async function loadResume(userId: string): Promise<Resume | null> {
  const { data, error } = await supabase.from('resumes').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapResume(data) : null;
}
export async function findProfileByUsername(username: string): Promise<Person | null> {
  const { data, error } = await supabase.from('profiles').select('id, name, username').eq('username', username.toLowerCase()).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Person) ?? null;
}
/** Projects this person built on Shipyard (creator or contributor). */
export async function loadShipyardProjects(userId: string): Promise<ShipyardProject[]> {
  const [contrib, created] = await Promise.all([
    supabase.from('project_contributors').select('project_id, role').eq('user_id', userId),
    supabase.from('projects').select('id').eq('created_by', userId),
  ]);
  if (contrib.error) throw new Error(contrib.error.message);
  if (created.error) throw new Error(created.error.message);
  const roles = new Map<string, string>((contrib.data ?? []).map((x) => [x.project_id, x.role ?? '']));
  for (const p of created.data ?? []) if (!roles.has(p.id)) roles.set(p.id, '');
  if (!roles.size) return [];
  const { data, error } = await supabase.from('projects').select('id, title, tagline, live_url, repo_url, stack').in('id', [...roles.keys()]);
  if (error) throw new Error(error.message);
  return (data ?? []).map((p) => ({ id: p.id, title: p.title, tagline: p.tagline ?? '', liveUrl: p.live_url, repoUrl: p.repo_url, stack: p.stack ?? [], role: roles.get(p.id) ?? '' }));
}
export function saveResume(r: Resume) {
  return rpc<void>('save_resume', {
    p: {
      headline: r.headline,
      summary: r.summary,
      skills: r.skills,
      experience: r.experience.map((e) => ({ ...e, bullets: e.bullets.filter((b) => b.trim()) })),
      projects: r.projects,
      project_ids: r.projectIds,
      education: r.education,
      links: r.links,
      achievements: r.achievements.filter((a) => a.trim()),
    },
  });
}
export const setResumePublic = (on: boolean) => rpc<boolean>('set_resume_public', { p_on: on });

/** 0-100: how complete the resume is (each of 8 sections counts once it has real content). */
export function resumeCompleteness(r: Resume | null): { pct: number; missing: Section[] } {
  if (!r) return { pct: 0, missing: [...SECTIONS] };
  const has: Record<(typeof SECTIONS)[number], boolean> = {
    headline: r.headline.trim().length >= 8,
    summary: r.summary.trim().length >= 60,
    skills: r.skills.length >= 3,
    experience: r.experience.some((e) => e.title.trim() && e.org.trim()),
    projects: r.projects.some((p) => p.title?.trim()) || r.projectIds.length > 0,
    education: r.education.some((e) => e.school?.trim()),
    links: Object.values(r.links).some((v) => !!v && String(v).trim()),
    achievements: r.achievements.some((a) => a.trim()),
  };
  const missing = SECTIONS.filter((s) => !has[s]);
  return { pct: Math.round(((SECTIONS.length - missing.length) / SECTIONS.length) * 100), missing };
}

// ---------------------------------------------------------------- resume reviews
export type ReviewStatus = 'open' | 'claimed' | 'submitted' | 'closed' | 'cancelled';
export interface ResumeReview {
  id: string;
  userId: string;
  reviewerId: string | null;
  note: string;
  status: ReviewStatus;
  helpful: boolean | null;
  rewarded: boolean;
  createdAt: number;
}
export interface ReviewComment {
  id: string;
  reviewId: string;
  authorId: string;
  section: Section;
  body: string;
  createdAt: number;
}
const mapReview = (r: any): ResumeReview => ({
  id: r.id,
  userId: r.user_id,
  reviewerId: r.reviewer_id,
  note: r.note,
  status: r.status,
  helpful: r.helpful,
  rewarded: r.rewarded,
  createdAt: t(r.created_at),
});
/** Reviews I asked for, reviews I'm doing, and open requests I could pick up. */
export async function loadReviews(uid: string) {
  const { data, error } = await supabase.from('resume_reviews').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  const all = (data ?? []).map(mapReview);
  return {
    mine: all.filter((r) => r.userId === uid),
    doing: all.filter((r) => r.reviewerId === uid && r.userId !== uid),
    open: all.filter((r) => r.status === 'open' && !r.reviewerId && r.userId !== uid),
  };
}
export async function loadReviewComments(reviewId: string): Promise<ReviewComment[]> {
  const { data, error } = await supabase.from('resume_review_comments').select('*').eq('review_id', reviewId).order('created_at');
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({ id: c.id, reviewId: c.review_id, authorId: c.author_id, section: c.section, body: c.body, createdAt: t(c.created_at) }));
}
export const requestResumeReview = (note: string, reviewer?: string) => rpc<string>('request_resume_review', { p_note: note, p_reviewer: reviewer?.trim() || null });
export const claimResumeReview = (id: string) => rpc<void>('claim_resume_review', { p_id: id });
export const commentResumeReview = (id: string, section: Section, body: string) => rpc<string>('comment_resume_review', { p_id: id, p_section: section, p_body: body });
export const submitResumeReview = (id: string) => rpc<void>('submit_resume_review', { p_id: id });
export const closeResumeReview = (id: string, helpful: boolean) => rpc<boolean>('close_resume_review', { p_id: id, p_helpful: helpful });
export const cancelResumeReview = (id: string) => rpc<void>('cancel_resume_review', { p_id: id });

// ---------------------------------------------------------------- application tracker
export const STAGES = ['saved', 'applied', 'oa', 'interview', 'offer', 'rejected'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = { saved: 'Saved', applied: 'Applied', oa: 'OA / Test', interview: 'Interview', offer: 'Offer', rejected: 'Not this time' };
export interface Application {
  id: string;
  company: string;
  role: string;
  link: string;
  stage: Stage;
  appliedOn: string | null; // YYYY-MM-DD
  notes: string;
  nextStep: string;
  remindOn: string | null; // YYYY-MM-DD
  source: 'manual' | 'opportunity';
  sourceId: string | null;
  createdAt: number;
  updatedAt: number;
  stageChangedAt: number;
}
export async function loadApplications(): Promise<Application[]> {
  const { data, error } = await supabase.from('job_applications').select('*').order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((a) => ({
    id: a.id,
    company: a.company,
    role: a.role,
    link: a.link,
    stage: a.stage,
    appliedOn: a.applied_on,
    notes: a.notes,
    nextStep: a.next_step,
    remindOn: a.remind_on,
    source: a.source,
    sourceId: a.source_id,
    createdAt: t(a.created_at),
    updatedAt: t(a.updated_at),
    stageChangedAt: t(a.stage_changed_at),
  }));
}
export type ApplicationInput = Partial<Pick<Application, 'id' | 'company' | 'role' | 'link' | 'stage' | 'appliedOn' | 'notes' | 'nextStep' | 'remindOn'>> & { company: string };
export const saveApplication = (a: ApplicationInput & { source?: 'manual' | 'opportunity'; sourceId?: string }) =>
  rpc<string>('save_application', {
    p: {
      id: a.id ?? null,
      company: a.company,
      role: a.role ?? '',
      link: a.link ?? '',
      stage: a.stage ?? 'saved',
      applied_on: a.appliedOn || null,
      notes: a.notes ?? '',
      next_step: a.nextStep ?? '',
      remind_on: a.remindOn || null,
      source: a.source ?? 'manual',
      source_id: a.sourceId ?? null,
    },
  });
export const moveApplication = (id: string, stage: Stage) => rpc<void>('move_application', { p_id: id, p_stage: stage });
export const deleteApplication = (id: string) => rpc<void>('delete_application', { p_id: id });

/** Imports "I applied" opportunities (Developer 4's `my_opportunity_applies()`), if that RPC exists. Returns how many were new. */
export async function importOpportunityApplies(existing: Application[]): Promise<{ available: boolean; added: number }> {
  const { data, error } = await supabase.rpc('my_opportunity_applies');
  if (error) return { available: false, added: 0 };
  const rows: any[] = Array.isArray(data) ? data : [];
  const have = new Set(existing.map((a) => a.sourceId).filter(Boolean));
  let added = 0;
  for (const r of rows) {
    const sourceId = String(r.opportunity_id ?? r.id ?? '');
    const company = String(r.company ?? r.org ?? r.organization ?? r.poster_name ?? '').trim() || String(r.title ?? 'Opportunity');
    if (!sourceId || have.has(sourceId)) continue;
    const when = r.applied_at ?? r.created_at;
    await saveApplication({
      company: company.slice(0, 100),
      role: String(r.role ?? r.title ?? '').slice(0, 120),
      link: typeof r.url === 'string' && /^https?:\/\//.test(r.url) ? r.url : typeof r.link === 'string' && /^https?:\/\//.test(r.link) ? r.link : '',
      stage: 'applied',
      appliedOn: when ? new Date(when).toISOString().slice(0, 10) : null,
      source: 'opportunity',
      sourceId,
    });
    added++;
  }
  return { available: true, added };
}

/** Local YYYY-MM-DD for a timestamp. */
export function isoDay(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** Weekly numbers for the tracker and the Career home (last 7 days, from real rows). */
export function weeklyStats(apps: Application[], now: number) {
  const weekAgo = now - 7 * 86_400_000;
  const weekAgoDay = isoDay(weekAgo);
  const today = isoDay(now);
  return {
    appliedThisWeek: apps.filter((a) => a.appliedOn && a.appliedOn > weekAgoDay).length,
    movedThisWeek: apps.filter((a) => a.stageChangedAt > weekAgo && a.stage !== 'saved').length,
    interviews: apps.filter((a) => a.stage === 'interview' || a.stage === 'oa').length,
    offers: apps.filter((a) => a.stage === 'offer').length,
    active: apps.filter((a) => a.stage !== 'offer' && a.stage !== 'rejected').length,
    dueFollowUps: apps.filter((a) => a.remindOn && a.remindOn <= today && a.stage !== 'offer' && a.stage !== 'rejected'),
    total: apps.length,
  };
}

// ---------------------------------------------------------------- mock interviews
export type MockLevel = 'beginner' | 'intermediate' | 'advanced';
export interface MockRequest {
  id: string;
  userId: string;
  role: string;
  topic: string;
  level: MockLevel;
  preferredTimes: string;
  note: string;
  targetId: string | null;
  status: 'open' | 'matched' | 'done' | 'cancelled';
  interviewerId: string | null;
  conversationId: string | null;
  scheduledAt: number | null;
  createdAt: number;
  matchedAt: number | null;
}
export interface MockVolunteer {
  userId: string;
  topics: string[];
  levels: MockLevel[];
  note: string;
  active: boolean;
}
export interface MockFeedback {
  requestId: string;
  fromId: string;
  toId: string;
  communication: number;
  problemSolving: number;
  technical: number;
  overall: number;
  notes: string;
  createdAt: number;
}
export async function loadMocks() {
  const [reqs, vols, fb] = await Promise.all([
    supabase.from('mock_requests').select('*').neq('status', 'cancelled').order('created_at', { ascending: false }).limit(200),
    supabase.from('mock_volunteers').select('*').order('updated_at', { ascending: false }).limit(200),
    supabase.from('mock_feedback').select('*'),
  ]);
  for (const r of [reqs, vols, fb]) if (r.error) throw new Error(r.error.message);
  return {
    requests: (reqs.data ?? []).map(
      (r): MockRequest => ({
        id: r.id,
        userId: r.user_id,
        role: r.role,
        topic: r.topic,
        level: r.level,
        preferredTimes: r.preferred_times,
        note: r.note,
        targetId: r.target_id,
        status: r.status,
        interviewerId: r.interviewer_id,
        conversationId: r.conversation_id,
        scheduledAt: r.scheduled_at ? t(r.scheduled_at) : null,
        createdAt: t(r.created_at),
        matchedAt: r.matched_at ? t(r.matched_at) : null,
      }),
    ),
    volunteers: (vols.data ?? []).map((v): MockVolunteer => ({ userId: v.user_id, topics: v.topics ?? [], levels: v.levels ?? [], note: v.note, active: v.active })),
    feedback: (fb.data ?? []).map(
      (f): MockFeedback => ({
        requestId: f.request_id,
        fromId: f.from_id,
        toId: f.to_id,
        communication: f.communication,
        problemSolving: f.problem_solving,
        technical: f.technical,
        overall: f.overall,
        notes: f.notes,
        createdAt: t(f.created_at),
      }),
    ),
  };
}
export const setMockVolunteer = (active: boolean, topics: string[], levels: MockLevel[], note: string) =>
  rpc<void>('set_mock_volunteer', { p_active: active, p_topics: topics, p_levels: levels, p_note: note });
export const createMockRequest = (p: { role: string; topic: string; level: MockLevel; times: string; note: string; target?: string }) =>
  rpc<string>('create_mock_request', { p_role: p.role, p_topic: p.topic, p_level: p.level, p_times: p.times, p_note: p.note, p_target: p.target?.trim() || null });
export const acceptMockRequest = (id: string, when?: Date | null) => rpc<string>('accept_mock_request', { p_id: id, p_when: when ? when.toISOString() : null });
export const scheduleMock = (id: string, when: Date) => rpc<void>('schedule_mock', { p_id: id, p_when: when.toISOString() });
export const cancelMockRequest = (id: string) => rpc<void>('cancel_mock_request', { p_id: id });
export const leaveMockFeedback = (id: string, s: { communication: number; problemSolving: number; technical: number; overall: number; notes: string }) =>
  rpc<boolean>('leave_mock_feedback', { p_id: id, p_comm: s.communication, p_ps: s.problemSolving, p_tech: s.technical, p_overall: s.overall, p_notes: s.notes });

/** Parses "2026-12-05 19:30" (local time) into a Date, or null. */
export function parseLocalDateTime(s: string): Date | null {
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 19, m[5] ? +m[5] : 0);
  return isNaN(d.getTime()) ? null : d;
}

// ---------------------------------------------------------------- Interview Experience Vault
export type Outcome = 'offer' | 'rejected' | 'pending' | 'withdrew' | 'ghosted';
export const OUTCOME_LABEL: Record<Outcome, string> = { offer: 'Got the offer', rejected: 'Not selected', pending: 'Waiting', withdrew: 'Withdrew', ghosted: 'No reply' };
export interface VaultRound {
  name: string;
  questions: string[];
  notes?: string;
}
export interface VaultEntry {
  id: string;
  company: string;
  role: string;
  location: string;
  rounds: VaultRound[];
  difficulty: number;
  outcome: Outcome;
  tips: string;
  isAnonymous: boolean;
  authorId: string | null; // null for anonymous entries you didn't write
  authorName: string | null;
  authorUsername: string | null;
  helpful: number;
  voted: boolean;
  mine: boolean;
  createdAt: number;
}
export async function searchVault(opts: { q?: string; company?: string | null; sort?: 'helpful' | 'new'; limit?: number; offset?: number } = {}): Promise<VaultEntry[]> {
  const rows = await rpc<
    {
      id: string;
      company: string;
      role: string;
      location: string;
      rounds: VaultRound[];
      difficulty: number;
      outcome: Outcome;
      tips: string;
      is_anonymous: boolean;
      author_id: string | null;
      author_name: string | null;
      author_username: string | null;
      helpful: number;
      voted: boolean;
      mine: boolean;
      created_at: string;
    }[]
  >('vault_search', { p_q: opts.q ?? '', p_company: opts.company ?? null, p_sort: opts.sort ?? 'helpful', p_limit: opts.limit ?? 30, p_offset: opts.offset ?? 0 });
  return (rows ?? []).map((r) => ({
    id: r.id,
    company: r.company,
    role: r.role,
    location: r.location,
    rounds: r.rounds ?? [],
    difficulty: r.difficulty,
    outcome: r.outcome,
    tips: r.tips,
    isAnonymous: r.is_anonymous,
    authorId: r.author_id,
    authorName: r.author_name,
    authorUsername: r.author_username,
    helpful: r.helpful,
    voted: r.voted,
    mine: r.mine,
    createdAt: t(r.created_at),
  }));
}
export const vaultCompanies = () => rpc<{ company: string; entries: number }[]>('vault_companies');
export const postVaultEntry = (e: { company: string; role: string; location: string; rounds: VaultRound[]; difficulty: number; outcome: Outcome; tips: string; isAnonymous: boolean }) =>
  rpc<string>('post_vault_entry', { p: { company: e.company, role: e.role, location: e.location, rounds: e.rounds, difficulty: e.difficulty, outcome: e.outcome, tips: e.tips, is_anonymous: e.isAnonymous } });
export const toggleVaultHelpful = (id: string) => rpc<number>('toggle_vault_helpful', { p_id: id });
export const reportVaultEntry = (id: string, reason: string) => rpc<void>('report_vault_entry', { p_id: id, p_reason: reason });
export const deleteVaultEntry = (id: string) => rpc<void>('delete_vault_entry', { p_id: id });
/** How many Vault entries I've shared (the base table only shows me my own rows). */
export async function myVaultCount(uid: string) {
  const { count, error } = await supabase.from('vault_entries').select('id', { count: 'exact', head: true }).eq('author_id', uid);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

// ---------------------------------------------------------------- referrals
export interface ReferralOffer {
  id: string;
  userId: string;
  name: string;
  username: string;
  company: string;
  roles: string;
  rules: string;
  monthlyLimit: number;
  active: boolean;
  usedThisMonth: number;
  pending: number | null; // only for my own offers
  myStatus: ReferralStatus | null;
  myRequestId: string | null;
  createdAt: number;
}
export type ReferralStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn';
export interface ReferralRequest {
  id: string;
  offerId: string;
  seekerId: string;
  resumeLink: string;
  note: string;
  status: ReferralStatus;
  response: string;
  createdAt: number;
  decidedAt: number | null;
}
export async function loadReferralBoard(q = ''): Promise<ReferralOffer[]> {
  const rows = await rpc<
    {
      id: string;
      user_id: string;
      name: string;
      username: string;
      company: string;
      roles: string;
      rules: string;
      monthly_limit: number;
      active: boolean;
      used_this_month: number;
      pending: number | null;
      my_status: ReferralStatus | null;
      my_request_id: string | null;
      created_at: string;
    }[]
  >('referral_board', { p_q: q });
  return (rows ?? []).map((r) => ({
    id: r.id,
    userId: r.user_id,
    name: r.name,
    username: r.username,
    company: r.company,
    roles: r.roles,
    rules: r.rules,
    monthlyLimit: r.monthly_limit,
    active: r.active,
    usedThisMonth: r.used_this_month,
    pending: r.pending,
    myStatus: r.my_status,
    myRequestId: r.my_request_id,
    createdAt: t(r.created_at),
  }));
}
/** Requests I sent and requests on my offers (RLS returns exactly these). */
export async function loadReferralRequests(): Promise<ReferralRequest[]> {
  const { data, error } = await supabase.from('referral_requests').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    offerId: r.offer_id,
    seekerId: r.seeker_id,
    resumeLink: r.resume_link,
    note: r.note,
    status: r.status,
    response: r.response,
    createdAt: t(r.created_at),
    decidedAt: r.decided_at ? t(r.decided_at) : null,
  }));
}
export const saveReferralOffer = (o: { id?: string; company: string; roles: string; rules: string; monthlyLimit: number }) =>
  rpc<string>('save_referral_offer', { p_id: o.id ?? null, p_company: o.company, p_roles: o.roles, p_rules: o.rules, p_limit: o.monthlyLimit });
export const closeReferralOffer = (id: string) => rpc<void>('close_referral_offer', { p_id: id });
export const requestReferral = (offerId: string, resumeLink: string, note: string) => rpc<string>('request_referral', { p_offer: offerId, p_resume_link: resumeLink, p_note: note });
export const respondReferral = (id: string, accept: boolean, response: string) => rpc<void>('respond_referral', { p_id: id, p_accept: accept, p_response: response });
export const withdrawReferral = (id: string) => rpc<void>('withdraw_referral', { p_id: id });

/** The in-app share path for someone's public resume. */
export const resumePath = (username: string) => `/career/resume?u=${username}`;

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
