// Moderation & Safety: admin console, appeals, Thread mod tools.
// Thin, typed wrappers over the RPCs in supabase/migrations/0012_moderation.sql. Cloud-only (needs a real account).
import { supabase } from '../lib/supabase';

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ---------------------------------------------------------------- shared
export type ReportTarget = 'post' | 'comment' | 'message' | 'user' | 'group' | 'thread' | 'opportunity' | string;
export interface TargetInfo {
  author: string | null;
  title: string | null;
  preview: string;
  context: string;
  href: string | null;
  missing?: boolean;
  status?: string | null;
}

/** Human label for an audit-log action. */
export function actionLabel(a: string): string {
  return (
    {
      dismiss: 'Dismissed report',
      warn: 'Warning',
      remove: 'Removed content',
      remove_strike: 'Removed + strike',
      strike: 'Strike',
      suspend: 'Suspended',
      unsuspend: 'Suspension lifted',
      mute: 'Muted',
      unmute: 'Mute lifted',
      ban: 'Banned',
      unban: 'Unbanned',
      make_pool_mod: 'Made Pool mod',
      remove_pool_mod: 'Removed Pool mod',
      remove_post: 'Removed post',
      remove_comment: 'Removed comment',
      restore_post: 'Restored post',
      pin: 'Pinned',
      unpin: 'Unpinned',
      set_flair: 'Set flair',
      add_mod: 'Added mod',
      remove_mod: 'Removed mod',
      set_rules: 'Edited rules',
      set_description: 'Edited description',
      dismiss_reports: 'Dismissed reports',
      appeal_approved: 'Appeal approved',
      appeal_rejected: 'Appeal rejected',
      delete: 'Deleted message',
      timeout: 'Timed out',
      slow_mode: 'Slow mode',
    } as Record<string, string>
  )[a] ?? a;
}

export function sanctionLabel(s: string | null, until: string | null, level: number | null): string | null {
  const strike = level ? `Strike ${level} of 4` : null;
  const end = until ? ` until ${new Date(until).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : '';
  const what =
    s === 'warning' ? 'Warning' : s === 'mute' ? `Muted${end}` : s === 'suspend' ? `Suspended${end}` : s === 'ban' ? 'Account banned' : null;
  return [strike, what].filter(Boolean).join(' · ') || null;
}

// ---------------------------------------------------------------- admin
export type ModAction = 'dismiss' | 'warn' | 'remove' | 'remove_strike' | 'suspend' | 'ban';
export type UserAction =
  | 'warn'
  | 'strike'
  | 'mute'
  | 'unmute'
  | 'suspend'
  | 'unsuspend'
  | 'ban'
  | 'unban'
  | 'make_pool_mod'
  | 'remove_pool_mod';

export interface QueueItem {
  report_id: string;
  target_type: ReportTarget;
  target_id: string;
  report_count: number;
  reporter_count: number;
  first_at: string;
  last_at: string;
  reasons: { reason: string; n: number }[];
  reporters: { name: string | null; username: string | null; reason: string; at: string }[];
  info: TargetInfo;
  author_name: string | null;
  author_username: string | null;
  author_strikes: number;
  author_banned: boolean | null;
  author_suspended_until: string | null;
  removed: boolean;
}
export interface AdminStats {
  open_reports: number;
  open_targets: number;
  oldest_open: string | null;
  actions_week: number;
  removals_week: number;
  open_appeals: number;
  banned: number;
  suspended: number;
}
export interface UserHit {
  id: string;
  name: string;
  username: string;
  /** Admin search only. */
  email?: string | null;
  rep: number;
  banned: boolean;
  suspended_until: string | null;
  muted_until: string | null;
  is_pool_mod: boolean;
  is_admin: boolean;
  strikes: number;
}
export interface UserDetail {
  user: UserHit & { bio: string; created_at: string; last_seen_at: string | null };
  strikes: { id: string; level: number; reason: string; reversed: boolean; created_at: string }[];
  actions: {
    id: string;
    action: string;
    reason: string;
    scope: string;
    target_type: string;
    target_id: string;
    sanction: string | null;
    sanction_until: string | null;
    strike_level: number | null;
    reversed_at: string | null;
    actor_name: string | null;
    created_at: string;
  }[];
  reports_against: number;
  reports_filed: number;
  appeals: { id: string; status: string; text: string; note: string; created_at: string }[];
}
export interface AuditEntry {
  id: string;
  created_at: string;
  action: string;
  reason: string;
  scope: string;
  target_type: string;
  target_id: string;
  target_user: string | null;
  target_name: string | null;
  target_username: string | null;
  actor_id: string | null;
  actor_name: string | null;
  strike_level: number | null;
  sanction: string | null;
  sanction_until: string | null;
  reversed_at: string | null;
  reverse_note: string | null;
  has_snapshot: boolean;
}
export interface AdminAppeal {
  id: string;
  created_at: string;
  status: 'open' | 'upheld' | 'overturned';
  text: string;
  note: string;
  decided_at: string | null;
  user_id: string;
  user_name: string | null;
  username: string | null;
  action_id: string;
  action: string;
  reason: string;
  scope: string;
  target_type: string;
  target_id: string;
  action_at: string;
  actor_name: string | null;
  strike_level: number | null;
  sanction: string | null;
  sanction_until: string | null;
  content: string;
}

export const adminQueue = () => rpc<QueueItem[]>('admin_report_queue');
export const adminStats = () => rpc<AdminStats>('admin_stats');
export const adminFindUsers = (q: string) => rpc<UserHit[]>('admin_find_users', { p_q: q });
export const adminUserDetail = (id: string) => rpc<UserDetail>('admin_user_detail', { p_user: id });
export const adminAuditLog = (limit = 100, before?: string, user?: string) =>
  rpc<AuditEntry[]>('admin_audit_log', { p_limit: limit, p_before: before ?? null, p_user: user ?? null });
export const adminAppeals = (status: 'open' | 'upheld' | 'overturned' | 'all' = 'open') => rpc<AdminAppeal[]>('admin_appeals', { p_status: status });
export const moderate = (reportId: string, action: ModAction, reason: string, days?: number, removeContent = true) =>
  rpc<{ action_id: string; strike_level: number | null }>('moderate', {
    p_report: reportId,
    p_action: action,
    p_reason: reason,
    p_days: days ?? null,
    p_remove: removeContent,
  });
export const adminUserAction = (userId: string, action: UserAction, reason: string, days?: number) =>
  rpc<{ action_id: string; strike_level: number | null }>('admin_user_action', { p_user: userId, p_action: action, p_reason: reason, p_days: days ?? null });
export const decideAppeal = (appealId: string, decision: 'approve' | 'reject', note: string) =>
  rpc<void>('admin_decide_appeal', { p_appeal: appealId, p_decision: decision, p_note: note });

// ---------------------------------------------------------------- my moderation history + appeals
export interface MyAction {
  id: string;
  created_at: string;
  action: string;
  reason: string;
  where: string;
  target_type: string;
  content: string;
  strike_level: number | null;
  sanction: string | null;
  sanction_until: string | null;
  reversed_at: string | null;
  reverse_note: string | null;
  appeal: { id: string; status: 'open' | 'upheld' | 'overturned'; text: string; note: string; created_at: string; decided_at: string | null } | null;
  can_appeal: boolean;
}
export interface MyModeration {
  profile: { banned: boolean; suspended_until: string | null; muted_until: string | null; active_strikes: number } | null;
  actions: MyAction[];
}
export const myModeration = () => rpc<MyModeration>('my_moderation');
export const fileAppeal = (actionId: string, text: string) => rpc<string>('appeal', { p_action: actionId, p_text: text });

// ---------------------------------------------------------------- Thread moderation
export type ThreadRole = 'owner' | 'admin' | 'mod' | 'pool_mod';
export type ThreadModActionName =
  | 'remove_post'
  | 'restore_post'
  | 'remove_comment'
  | 'pin'
  | 'unpin'
  | 'set_flair'
  | 'dismiss_reports'
  | 'ban'
  | 'unban'
  | 'add_mod'
  | 'remove_mod'
  | 'set_rules'
  | 'set_description';

export interface ThreadModOverview {
  role: ThreadRole;
  thread: { id: string; slug: string; name: string; description: string; rules: string; member_count: number; created_by: string | null };
  team: { id: string; name: string; username: string; role: 'owner' | 'mod' }[];
  bans: { user_id: string; name: string; username: string; reason: string; created_at: string; banned_by: string | null }[];
  posts: {
    id: string;
    title: string | null;
    body: string;
    flair: string | null;
    pinned: boolean;
    author_id: string;
    author_name: string | null;
    author_username: string | null;
    created_at: string;
    score: number;
    removed: boolean;
    reports: number;
  }[];
  reports: { target_type: 'post' | 'comment'; target_id: string; count: number; last_at: string; reasons: string[]; info: TargetInfo }[];
  log: {
    id: string;
    action: string;
    reason: string;
    target_type: string;
    target_id: string;
    target_name: string | null;
    actor_name: string | null;
    created_at: string;
    reversed_at: string | null;
  }[];
}

export const threadModRole = (threadId: string) => rpc<ThreadRole | null>('thread_mod_role', { p_thread: threadId });
export const threadModOverview = (threadId: string) => rpc<ThreadModOverview>('thread_mod_overview', { p_thread: threadId });
export const threadMemberSearch = (threadId: string, q: string) =>
  rpc<{ id: string; name: string; username: string; role: string; banned: boolean }[]>('thread_member_search', { p_thread: threadId, p_q: q });
export const threadModAction = (threadId: string, action: ThreadModActionName, target?: string | null, reason?: string, value?: string) =>
  rpc<{ action_id: string }>('thread_mod_action', {
    p_thread: threadId,
    p_action: action,
    p_target: target ?? null,
    p_reason: reason ?? null,
    p_value: value ?? null,
  });
export const threadOnlineCount = (threadId: string) => rpc<number>('thread_online_count', { p_thread: threadId });

/** "3h ago" style relative time for ISO strings. */
export function ago(iso: string | null | undefined, now: number): string {
  if (!iso) return '';
  const s = Math.max(1, Math.floor((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d ago` : new Date(iso).toLocaleDateString();
}
