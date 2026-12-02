// Opportunities: jobs, internships, gigs, hackathons (incl. hiring hackathons) and bounties.
// Thin, typed wrappers over the RPCs in supabase/migrations/0009_opportunities.sql. Cloud-only (needs a real account).
// Scam rules, rate limits, visibility and counts all live on the server; nothing here is invented.
import { Platform, Share } from 'react-native';
import { supabase } from '../lib/supabase';

export type OppType = 'job' | 'internship' | 'gig' | 'hackathon' | 'hiring_hackathon' | 'bounty';
export type WorkMode = 'remote' | 'hybrid' | 'onsite';
export type OppStatus = 'open' | 'review' | 'closed' | 'hidden' | 'removed';
export type ApplyStatus = 'applied' | 'interview' | 'offer' | 'rejected' | 'ghosted' | 'withdrawn';
export type CompUnit = 'hour' | 'month' | 'year' | 'project' | 'prize';
export type Experience = 'any' | 'fresher' | 'junior' | 'mid' | 'senior';

export interface Opportunity {
  id: string;
  type: OppType;
  title: string;
  orgName: string;
  orgWebsite: string | null;
  description: string;
  skills: string[];
  city: string;
  workMode: WorkMode;
  compMin: number | null;
  compMax: number | null;
  currency: 'INR' | 'USD' | 'EUR';
  compUnit: CompUnit | null;
  isPaid: boolean;
  experience: Experience;
  applyUrl: string | null;
  applyEmail: string | null;
  deadline: number | null;
  startsAt: number | null;
  endsAt: number | null;
  teamMin: number | null;
  teamMax: number | null;
  posterId: string;
  status: OppStatus;
  riskFlags: string[];
  reportCount: number;
  verifiedOrg: boolean;
  createdAt: number;
  expiresAt: number;
  applicants: number;
  comments: number;
  teams: number;
  saved: boolean;
  myApply: ApplyStatus | null;
  match: number | null;
  poster: { name: string; username: string; rep: number; days: number; posts: number; removed: number };
}

export interface OppComment {
  id: string;
  authorId: string;
  body: string;
  createdAt: number;
}
export interface TeamMember {
  user_id: string;
  name: string;
  username: string;
  stack: string[];
  message?: string;
}
export interface HackTeam {
  id: string;
  name: string;
  note: string;
  skillsNeeded: string[];
  maxSize: number;
  status: 'open' | 'full';
  leaderId: string;
  createdAt: number;
  members: TeamMember[];
  myStatus: 'member' | 'requested' | 'declined' | null;
  requests: TeamMember[];
}

/** Filter groups shown as tabs. */
export const GROUPS: { key: string; label: string; types: OppType[] }[] = [
  { key: 'jobs', label: 'Jobs & internships', types: ['job', 'internship'] },
  { key: 'gigs', label: 'Gigs', types: ['gig'] },
  { key: 'hackathons', label: 'Hackathons', types: ['hackathon', 'hiring_hackathon'] },
  { key: 'bounties', label: 'Bounties', types: ['bounty'] },
];
export const TYPE_LABEL: Record<OppType, string> = {
  job: 'Job',
  internship: 'Internship',
  gig: 'Gig',
  hackathon: 'Hackathon',
  hiring_hackathon: 'Hiring hackathon',
  bounty: 'Bounty',
};
export const FLAG_LABEL: Record<string, string> = {
  asks_payment: 'Mentions a fee, deposit or payment from applicants',
  crypto: 'Mentions crypto, wallets or trading',
  messenger_contact: 'Sends applicants to Telegram, WhatsApp or a phone number',
  short_link: 'Uses a shortened link',
  unrealistic_pay: 'Pay looks unrealistic for this role',
  too_good: 'Promises guaranteed jobs, no interview or daily earnings',
  personal_email_brand: 'Personal email address for a well-known company',
  brand_domain_mismatch: "Apply link or email doesn't match the company's domain",
};
export const APPLY_STATUS_LABEL: Record<ApplyStatus, string> = {
  applied: 'Applied',
  interview: 'Interviewing',
  offer: 'Offer',
  rejected: 'Rejected',
  ghosted: 'No reply',
  withdrawn: 'Withdrawn',
};
export const REPORT_REASONS = [
  'Asks for money, a fee or a deposit',
  'Fake company or impersonation',
  'Telegram / WhatsApp-only contact',
  'Misleading pay or details',
  'Spam or duplicate',
  'Other',
];

const t = (iso: string | null) => (iso ? new Date(iso).getTime() : null);
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

function toOpp(r: any): Opportunity {
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    orgName: r.org_name,
    orgWebsite: r.org_website,
    description: r.description,
    skills: r.skills ?? [],
    city: r.city ?? '',
    workMode: r.work_mode,
    compMin: r.comp_min,
    compMax: r.comp_max,
    currency: r.currency,
    compUnit: r.comp_unit,
    isPaid: r.is_paid,
    experience: r.experience,
    applyUrl: r.apply_url,
    applyEmail: r.apply_email,
    deadline: t(r.deadline),
    startsAt: t(r.starts_at),
    endsAt: t(r.ends_at),
    teamMin: r.team_min,
    teamMax: r.team_max,
    posterId: r.poster_id,
    status: r.status,
    riskFlags: r.risk_flags ?? [],
    reportCount: r.report_count ?? 0,
    verifiedOrg: r.verified_org,
    createdAt: t(r.created_at) ?? 0,
    expiresAt: t(r.expires_at) ?? 0,
    applicants: r.applicants ?? 0,
    comments: r.comments ?? 0,
    teams: r.teams ?? 0,
    saved: !!r.saved,
    myApply: r.my_apply ?? null,
    match: r.match,
    poster: { name: r.poster_name, username: r.poster_username, rep: r.poster_rep, days: r.poster_days, posts: r.poster_posts, removed: r.poster_removed },
  };
}

export interface FeedFilters {
  scope?: 'all' | 'mine' | 'saved' | 'applied' | 'review';
  types?: OppType[] | null;
  mode?: WorkMode | null;
  city?: string | null;
  paid?: boolean | null;
  closingSoon?: boolean;
  matchOnly?: boolean;
  sort?: 'new' | 'closing' | 'match';
  query?: string | null;
  limit?: number;
  offset?: number;
}

export async function loadOpportunities(f: FeedFilters = {}): Promise<Opportunity[]> {
  const rows = await rpc<unknown[]>('opportunity_feed', {
    p_scope: f.scope ?? 'all',
    p_types: f.types?.length ? f.types : null,
    p_mode: f.mode ?? null,
    p_city: f.city?.trim() || null,
    p_paid: f.paid ?? null,
    p_closing_soon: !!f.closingSoon,
    p_match_only: !!f.matchOnly,
    p_sort: f.sort ?? 'new',
    p_query: f.query?.trim() || null,
    p_limit: f.limit ?? 50,
    p_offset: f.offset ?? 0,
  });
  return (rows ?? []).map(toOpp);
}

export async function loadOpportunity(id: string): Promise<Opportunity | null> {
  const rows = await rpc<unknown[]>('opportunity_feed', { p_id: id });
  return rows?.length ? toOpp(rows[0]) : null;
}

export interface OpportunityInput {
  type: OppType;
  title: string;
  org_name: string;
  org_website?: string | null;
  description: string;
  skills: string[];
  city?: string;
  work_mode: WorkMode;
  comp_min?: number | null;
  comp_max?: number | null;
  currency?: 'INR' | 'USD' | 'EUR';
  comp_unit?: CompUnit | null;
  unpaid?: boolean;
  experience?: Experience;
  apply_url?: string | null;
  apply_email?: string | null;
  deadline?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  team_min?: number | null;
  team_max?: number | null;
}
export const postOpportunity = (input: OpportunityInput, id?: string) =>
  rpc<{ id: string; status: OppStatus; flags: string[] }>('post_opportunity', { p: input, p_id: id ?? null });
export const setOpportunityStatus = (id: string, status: 'open' | 'closed') => rpc<void>('set_opportunity_status', { p_id: id, p_status: status });
export const saveOpportunity = (id: string, on: boolean) => rpc<void>('save_opportunity', { p_id: id, p_on: on });
export const markApplied = (id: string, status: ApplyStatus | null) => rpc<void>('mark_opportunity_applied', { p_id: id, p_status: status });
export const reportOpportunity = (id: string, reason: string) => rpc<void>('report_opportunity', { p_id: id, p_reason: reason });
export const moderateOpportunity = (id: string, action: 'approve' | 'hide' | 'remove' | 'remove_ban' | 'verify_org' | 'unverify_org', note = '') =>
  rpc<void>('moderate_opportunity', { p_id: id, p_action: action, p_note: note });

/** For the career tracker (Developer 6). */
export interface MyApply {
  opportunityId: string;
  status: ApplyStatus;
  createdAt: number;
  updatedAt: number;
  type: OppType;
  title: string;
  orgName: string;
  applyUrl: string | null;
  applyEmail: string | null;
  deadline: number | null;
  opportunityStatus: 'open' | 'closed' | 'hidden' | 'removed';
}
export async function myOpportunityApplies(): Promise<MyApply[]> {
  const rows = await rpc<any[]>('my_opportunity_applies');
  return (rows ?? []).map((r) => ({
    opportunityId: r.opportunity_id,
    status: r.status,
    createdAt: t(r.created_at) ?? 0,
    updatedAt: t(r.updated_at) ?? 0,
    type: r.type,
    title: r.title,
    orgName: r.org_name,
    applyUrl: r.apply_url,
    applyEmail: r.apply_email,
    deadline: t(r.deadline),
    opportunityStatus: r.opportunity_status,
  }));
}

export async function loadComments(id: string): Promise<OppComment[]> {
  const { data, error } = await supabase.from('opportunity_comments').select('*').eq('opportunity_id', id).order('created_at').limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ id: r.id, authorId: r.author_id, body: r.body, createdAt: t(r.created_at) ?? 0 }));
}
export const addComment = (id: string, body: string) => rpc<string>('comment_opportunity', { p_id: id, p_body: body });
export const deleteComment = (commentId: string) => rpc<void>('delete_opportunity_comment', { p_comment: commentId });

export async function loadTeams(id: string): Promise<HackTeam[]> {
  const rows = await rpc<any[]>('hackathon_teams', { p_opp: id });
  return (rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    note: r.note,
    skillsNeeded: r.skills_needed ?? [],
    maxSize: r.max_size,
    status: r.status,
    leaderId: r.leader_id,
    createdAt: t(r.created_at) ?? 0,
    members: r.members ?? [],
    myStatus: r.my_status ?? null,
    requests: r.requests ?? [],
  }));
}
export const createTeam = (oppId: string, name: string, note: string, skills: string[], maxSize: number) =>
  rpc<string>('create_hackathon_team', { p_opp: oppId, p_name: name, p_note: note, p_skills: skills, p_max: maxSize });
export const requestJoinTeam = (teamId: string, message: string) => rpc<void>('request_join_team', { p_team: teamId, p_message: message });
export const respondTeamRequest = (teamId: string, userId: string, accept: boolean) =>
  rpc<void>('respond_team_request', { p_team: teamId, p_user: userId, p_accept: accept });
export const leaveTeam = (teamId: string) => rpc<void>('leave_hackathon_team', { p_team: teamId });

// ---------------------------------------------------------------- formatting helpers
const SYM = { INR: '₹', USD: '$', EUR: '€' } as const;
function money(n: number, cur: Opportunity['currency']) {
  if (cur === 'INR') {
    if (n >= 10_000_000) return `${SYM.INR}${+(n / 10_000_000).toFixed(1)}Cr`;
    if (n >= 100_000) return `${SYM.INR}${+(n / 100_000).toFixed(1)}L`;
    if (n >= 1000) return `${SYM.INR}${+(n / 1000).toFixed(1)}k`;
    return `${SYM.INR}${n}`;
  }
  return n >= 1000 ? `${SYM[cur]}${+(n / 1000).toFixed(1)}k` : `${SYM[cur]}${n}`;
}
/** "₹10k–15k / month", "Unpaid", "₹50k prize". */
export function payLabel(o: Pick<Opportunity, 'compMin' | 'compMax' | 'currency' | 'compUnit' | 'isPaid'>) {
  if (!o.isPaid) return 'Unpaid';
  const lo = o.compMin ?? o.compMax ?? 0;
  const hi = o.compMax ?? lo;
  const range = lo && lo !== hi ? `${money(lo, o.currency)}–${money(hi, o.currency).replace(/^[₹$€]/, '')}` : money(hi, o.currency);
  const unit = o.compUnit === 'prize' ? ' prizes' : o.compUnit === 'project' ? ' / project' : o.compUnit ? ` / ${o.compUnit}` : '';
  return range + unit;
}
export function modeLabel(o: Pick<Opportunity, 'workMode' | 'city'>) {
  const m = o.workMode === 'remote' ? 'Remote' : o.workMode === 'hybrid' ? 'Hybrid' : 'On-site';
  return o.city ? `${m} · ${o.city}` : m;
}
/** "Closes in 3 days" / "Closes today" / "Closed". `now` must come from state or an event handler (no Date.now() in render). */
export function closingLabel(o: Pick<Opportunity, 'deadline' | 'expiresAt' | 'status'>, now: number) {
  if (o.status === 'closed') return 'Closed';
  const end = o.deadline ?? o.expiresAt;
  const days = Math.ceil((end - now) / 86_400_000);
  if (days < 0) return 'Closed';
  if (days === 0) return 'Closes today';
  if (days === 1) return 'Closes tomorrow';
  return days <= 14 ? `Closes in ${days} days` : `Open until ${new Date(end).toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}
export function dateRange(a: number | null, b: number | null) {
  if (!a || !b) return '';
  const f = (x: number) => new Date(x).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return `${f(a)} – ${f(b)}`;
}

export async function shareOpportunity(o: Pick<Opportunity, 'id' | 'title' | 'orgName'>) {
  const url = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/opportunities/${o.id}` : `shipyard://opportunities/${o.id}`;
  try {
    await Share.share({ message: `${o.title} at ${o.orgName} on Shipyard ${url}`, url });
  } catch {}
}
