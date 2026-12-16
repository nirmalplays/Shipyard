// Rewards: Rep ranks, badges, cosmetics, leaderboards, seasons, campus ambassadors.
// Thin typed wrappers over the RPCs in supabase/migrations/0010_rewards.sql. Cloud-only (needs a real account).
//
// One model: Rep rank (community standing) = Rookie < 250, Silver 250+, Gold 1000+, Elite 3000+ and one shipped project.
// Skill level (Explorer..Expert) is separate and only comes from the Skill Check.
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { illoFor, IlloSlot } from '../components/fx/illo';
import { NAMECARD_IMAGES } from '../components/fx/namecardImages';

// ---------------------------------------------------------------- ranks
export type Rank = 'Rookie' | 'Silver' | 'Gold' | 'Elite';
export const RANKS: { name: Rank; rep: number; needsShip?: boolean }[] = [
  { name: 'Rookie', rep: 0 },
  { name: 'Silver', rep: 250 },
  { name: 'Gold', rep: 1000 },
  { name: 'Elite', rep: 3000, needsShip: true },
];

/** Same rule as rank_for() on the server. */
export function rankFor(rep: number, shipped = 0): Rank {
  if (rep >= 3000 && shipped >= 1) return 'Elite';
  if (rep >= 1000) return 'Gold';
  if (rep >= 250) return 'Silver';
  return 'Rookie';
}

/** Current rank, the next one and the exact gap ("120 Rep and one shipped project to Elite"). */
export function rankPath(rep: number, shipped = 0) {
  const rank = rankFor(rep, shipped);
  const idx = RANKS.findIndex((r) => r.name === rank);
  const next = RANKS[idx + 1];
  if (!next) return { rank, next: null, needRep: 0, needShip: 0, progress: 1, label: 'Top rank reached' };
  const needRep = Math.max(0, next.rep - rep);
  const needShip = next.needsShip && shipped < 1 ? 1 : 0;
  const from = RANKS[idx].rep;
  const progress = Math.max(0, Math.min(1, (rep - from) / (next.rep - from)));
  const parts = [needRep ? `${needRep.toLocaleString()} Rep` : '', needShip ? 'one shipped project' : ''].filter(Boolean);
  return { rank, next: next.name, needRep, needShip, progress, label: `${parts.join(' and ')} to ${next.name}` };
}

// ---------------------------------------------------------------- streaks
export const STREAK_MILESTONES = [
  { days: 7, reward: 'Bronze Ring frame' },
  { days: 30, reward: 'Silver Ring frame + Ember Waves cover' },
  { days: 100, reward: 'Gold Orbit frame + "100-Day Grinder" title' },
  { days: 365, reward: 'Unbroken name banner' },
];
export function nextStreakMilestone(streak: number) {
  return STREAK_MILESTONES.find((m) => m.days > streak) ?? null;
}

// ---------------------------------------------------------------- shapes
export type BadgeCategory = 'community' | 'learning' | 'building' | 'games' | 'streaks' | 'mentor' | 'ambassador' | 'hiring';
export type Tier = 'bronze' | 'silver' | 'gold' | 'elite';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export interface BadgeItem {
  id: string;
  name: string;
  description: string;
  category: BadgeCategory;
  tier: Tier;
  how: string;
  rarity: Rarity;
  icon: string;
  target: number | null;
  current: number | null;
  earnedAt: number | null;
  holders: number;
}
export type CosmeticType = 'name_banner' | 'avatar_frame' | 'profile_cover' | 'name_colour' | 'title' | 'name_font' | 'profile_effect' | 'card_frame';
export interface CosmeticArt {
  color?: string;
  /** Exact colour (#RRGGBB) instead of a palette key. */
  hex?: string;
  /** Animated name colours pulse between two hex colours. */
  cycle?: string[];
  pattern?: string;
  style?: string;
  animated?: boolean;
  /** Display-name style wrapper: tag | fn | comment | shell | exe | braces | hash | semi | sudo | const | prod | arrow. */
  wrap?: string;
  caps?: boolean;
  /** Profile effects: particle shape, motion and glyph. */
  shape?: 'dot' | 'ring' | 'line' | 'square' | 'glyph';
  motion?: 'fall' | 'rise' | 'drift' | 'twinkle';
  glyph?: string;
  /** GPU shader cosmetics (src/components/fx/shaders.ts): the shader key and up to three hex colours. */
  fx?: string;
  colors?: string[];
  /** Name styles: neon glow around the letters. */
  glow?: boolean;
  /** Illustrated cosmetics (src/components/fx/illo): a decoration, scene or sprite-effect key. */
  illo?: string;
  /** Painted namecards: a picture key from fx/namecardImages (illo is then its animated overlay). */
  img?: string;
  /** Painted namecards: where the face sits, as a % from the top (keeps it in frame on wide, short plates). */
  fy?: number;
  /** Painted covers: the point kept in view when the picture is cropped, as [x %, y %]. */
  focus?: [number, number];
  /** Shop bundle this item belongs to (shown as a section in Customize). */
  bundle?: string;
  /** One-line pitch for the bundle's header (from the data, so bundles can be renamed without an app update). */
  bundleBlurb?: string;
  /** This item's art is the bundle's hero banner in the shop. */
  hero?: boolean;
  /** Painted key art for the bundle's shop banner (a NAMECARD_IMAGES key); falls back to this item's own art. */
  bundleImg?: string;
}
export interface Cosmetic {
  id: string;
  type: CosmeticType;
  name: string;
  description: string;
  art: CosmeticArt;
  unlockKind: string;
  unlockBadge: string | null;
  unlockText: string;
  rarity: Rarity;
  owned: boolean;
  held: boolean;
  equipped: boolean;
}
export interface RewardProfile {
  rep: number;
  shipped: number;
  rank: Rank;
  nextRank: Rank | null;
  needRep: number;
  needShip: number;
  skillLevel: string | null;
  helpful: number;
  loginStreak: number;
  bestLoginStreak: number;
  streakFreezes: number;
  lastActiveDate: string | null;
  nextMilestone: number | null;
  gamePoints: number;
  gameStreak: number;
  season: { id: string; rep: number; place: number | null; endsOn: string };
  mentorTier: string | null;
  mentorStatus: string;
  ambassadorTier: string | null;
  pro: boolean;
  title: string;
  equipped: Partial<Record<CosmeticType, string | null>>;
  badges: number;
  badgesTotal: number;
}
export type Board = 'rep' | 'helpers' | 'mentors' | 'ambassadors';
export type Period = 'today' | 'week' | 'season' | 'all';
export type Scope = 'everyone' | 'pod' | 'college' | 'friends';
export interface BoardRow {
  userId: string;
  name: string;
  username: string;
  college: string;
  score: number;
  place: number;
  detail: string | null;
}
export interface CollegeRow {
  college: string;
  score: number;
  members: number;
  place: number;
  mine: boolean;
}

type Row = Record<string, any>;
const ts = (v: string | null | undefined) => (v ? new Date(v).getTime() : null);
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ---------------------------------------------------------------- profile, badges, cosmetics
export async function loadRewardProfile(userId: string): Promise<RewardProfile | null> {
  const r = await rpc<Row | null>('reward_profile', { p_user: userId });
  if (!r) return null;
  return {
    rep: r.rep,
    shipped: r.shipped,
    rank: r.rank,
    nextRank: r.next_rank,
    needRep: r.need_rep,
    needShip: r.need_ship,
    skillLevel: r.skill_level,
    helpful: r.helpful,
    loginStreak: r.login_streak,
    bestLoginStreak: r.best_login_streak,
    streakFreezes: r.streak_freezes,
    lastActiveDate: r.last_active_date,
    nextMilestone: r.next_milestone,
    gamePoints: r.game_points,
    gameStreak: r.game_streak,
    season: { id: r.season.id, rep: Number(r.season.rep), place: r.season.place ?? null, endsOn: r.season.ends_on },
    mentorTier: r.mentor_tier,
    mentorStatus: r.mentor_status,
    ambassadorTier: r.ambassador_tier,
    pro: !!r.pro,
    title: r.title ?? '',
    equipped: r.equipped ?? {},
    badges: r.badges,
    badgesTotal: r.badges_total,
  };
}

export async function loadBadgeBoard(userId: string): Promise<BadgeItem[]> {
  const rows = await rpc<Row[]>('badge_board', { p_user: userId });
  return (rows ?? []).map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    category: b.category,
    tier: b.tier,
    how: b.how,
    rarity: b.rarity,
    icon: b.icon,
    target: b.target,
    current: b.current == null ? null : Number(b.current),
    earnedAt: ts(b.earned_at),
    holders: Number(b.holders ?? 0),
  }));
}

/** Which illo registry slot each cosmetic type draws from. */
const ILLO_SLOT: Partial<Record<string, IlloSlot>> = { avatar_frame: 'deco', card_frame: 'card', name_banner: 'plate', profile_cover: 'cover', profile_effect: 'effect' };
/** False when the row names an illustration this build doesn't have (e.g. art shipped after an older APK). */
const artKnown = (x: Row) => {
  const key = x.art?.illo;
  const slot = ILLO_SLOT[x.type];
  if (x.art?.img && !NAMECARD_IMAGES[x.art.img]) return false;
  return !key || !slot || illoFor(slot, key) != null;
};

export async function loadMyCosmetics(): Promise<Cosmetic[]> {
  const rows = await rpc<Row[]>('my_cosmetics');
  return (rows ?? []).filter(artKnown).map((x) => ({
    id: x.id,
    type: x.type,
    name: x.name,
    description: x.description,
    art: x.art ?? {},
    unlockKind: x.unlock_kind,
    unlockBadge: x.unlock_badge,
    unlockText: x.unlock_text,
    rarity: x.rarity,
    owned: !!x.owned,
    held: x.held !== false,
    equipped: !!x.equipped,
  }));
}

export async function equipCosmetic(type: CosmeticType, id: string | null, userId?: string) {
  await rpc<void>('equip_cosmetic', { p_type: type, p_id: id });
  if (userId) invalidateFlair(userId);
}

/** Re-checks the signed-in member's badges against real data. Returns what was newly unlocked. */
export const evaluateMyRewards = () => rpc<{ badges: string[]; cosmetics: string[]; throttled?: boolean }>('evaluate_my_rewards');

/** Real activity per IST day (posts, comments, visible chat messages, wins). */
export async function loadActivityDays(userId: string, days = 133): Promise<Record<string, number>> {
  const rows = await rpc<{ day: string; n: number }[]>('activity_days', { p_user: userId, p_days: days });
  const out: Record<string, number> = {};
  for (const r of rows ?? []) out[String(r.day).slice(0, 10)] = Number(r.n);
  return out;
}

// ---------------------------------------------------------------- leaderboards
export async function loadBoard(board: Board, period: Period, scope: Scope, limit = 50): Promise<BoardRow[]> {
  const rows = await rpc<Row[]>('leaderboard', { p_board: board, p_period: period, p_scope: scope, p_limit: limit });
  return (rows ?? []).map((r) => ({
    userId: r.user_id,
    name: r.name,
    username: r.username,
    college: r.college ?? '',
    score: Number(r.score),
    place: Number(r.place),
    detail: r.detail ?? null,
  }));
}
export async function loadColleges(period: 'week' | 'season' | 'all'): Promise<CollegeRow[]> {
  const rows = await rpc<Row[]>('college_leaderboard', { p_period: period });
  return (rows ?? []).map((r) => ({ college: r.college, score: Number(r.score), members: Number(r.members), place: Number(r.place), mine: !!r.mine }));
}
export async function loadGameBoard(period: 'today' | 'week' | 'season', scope: Scope): Promise<BoardRow[]> {
  const rows = await rpc<Row[]>('game_leaderboard', { p_period: period, p_scope: scope });
  return (rows ?? []).map((r) => ({ userId: r.user_id, name: r.name, username: '', college: r.college ?? '', score: Number(r.points), place: Number(r.rank), detail: null }));
}

// ---------------------------------------------------------------- ambassadors
export type AmbTier = 'ambassador' | 'bronze' | 'silver' | 'gold';
export const AMB_BENCHMARKS: { tier: AmbTier; refs: number; events: number; collegeTop?: number; rewards: string }[] = [
  { tier: 'ambassador', refs: 0, events: 0, rewards: 'Campus Ambassador title and badge, 50 invite codes a season' },
  { tier: 'bronze', refs: 25, events: 2, rewards: 'Bronze banner, Ambassador Pink name, free Pro, certificate' },
  { tier: 'silver', refs: 75, events: 5, collegeTop: 20, rewards: 'Animated Silver frame, Ambassador Blue banner, merch kit' },
  { tier: 'gold', refs: 200, events: 10, collegeTop: 5, rewards: 'Gold banner and cover, recommendation letter, founder call' },
];
/** Same rule as ambassador_tier_for() on the server. */
export function ambassadorTierFor(activeRefs: number, events: number, collegePlace: number | null): AmbTier {
  const pos = collegePlace ?? 0;
  if (activeRefs >= 200 && events >= 10 && pos >= 1 && pos <= 5) return 'gold';
  if (activeRefs >= 75 && events >= 5 && pos >= 1 && pos <= 20) return 'silver';
  if (activeRefs >= 25 && events >= 2) return 'bronze';
  return 'ambassador';
}
export interface AmbassadorState {
  status: 'none' | 'pending' | 'rejected' | 'active' | 'inactive';
  application: { college: string; why: string; status: string; note: string | null; created_at: string; reviewed_at: string | null } | null;
  ambassador: { college: string; tier: AmbTier; approved_at: string; last_season_tier: AmbTier; active: boolean } | null;
  season: { id: string; name: string; starts_on: string; ends_on: string };
  stats: { signups: number; active: number; active_total: number; events: number; events_pending: number; college_position: number | null } | null;
  codes: { code: string; used: boolean; used_at: string | null }[];
  referrals: { user_id: string; name: string; username: string; joined: string; active: boolean }[];
  events: { id: string; title: string; happened_on: string; attendees: number; link: string | null; status: 'pending' | 'verified' | 'rejected' }[];
  can_redeem: boolean;
  referred_by: { name: string; username: string } | null;
}
export const loadMyAmbassador = () => rpc<AmbassadorState>('my_ambassador');
export const applyAmbassador = (college: string, why: string) => rpc<string>('apply_ambassador', { p_college: college, p_why: why });
export const redeemInviteCode = (code: string) => rpc<string>('redeem_invite_code', { p_code: code });
/** Checks a code while it's typed: whose it is, or why it won't work. */
export const checkInviteCode = (code: string) => rpc<{ ok: boolean; name?: string; error?: string }>('check_invite_code', { p_code: code });
export const logAmbassadorEvent = (title: string, on: string, attendees: number, link?: string) =>
  rpc<string>('log_ambassador_event', { p_title: title, p_on: on, p_attendees: attendees, p_link: link || null });

export interface AmbassadorAdmin {
  applications: { id: string; user_id: string; name: string; username: string; rep: number; college: string; why: string; created_at: string; college_count: number }[];
  events: { id: string; title: string; happened_on: string; attendees: number; link: string | null; user_id: string; name: string; username: string; college: string | null }[];
  roster: { user_id: string; name: string; username: string; college: string; tier: AmbTier; active: boolean; stats: AmbassadorState['stats'] }[];
}
export const loadAmbassadorAdmin = () => rpc<AmbassadorAdmin>('ambassador_admin');
export const reviewAmbassador = (appId: string, approve: boolean, note?: string) =>
  rpc<void>('review_ambassador', { p_app: appId, p_approve: approve, p_note: note ?? null });
export const verifyAmbassadorEvent = (eventId: string, approve: boolean) => rpc<void>('verify_ambassador_event', { p_event: eventId, p_approve: approve });
export const setAmbassadorActive = (userId: string, active: boolean) => rpc<void>('set_ambassador_active', { p_user: userId, p_active: active });
export const adminGrantCosmetic = (userId: string, cosmeticId: string) => rpc<void>('admin_grant_cosmetic', { p_user: userId, p_cosmetic: cosmeticId });
export const adminGrantBadge = (userId: string, badgeId: string) => rpc<void>('admin_grant_badge', { p_user: userId, p_badge: badgeId });
export const adminGrantPro = (userId: string, days: number, reason: string) => rpc<string>('admin_grant_pro', { p_user: userId, p_days: days, p_reason: reason });

// ---------------------------------------------------------------- flair (equipped cosmetics) for any member
export interface CatalogItem {
  id: string;
  type: CosmeticType;
  name: string;
  art: CosmeticArt;
}
export interface Flair {
  banner: CatalogItem | null;
  frame: CatalogItem | null;
  cover: CatalogItem | null;
  colour: CatalogItem | null;
  font: CatalogItem | null;
  effect: CatalogItem | null;
  /** Card frame: art over the top of the profile card. */
  card: CatalogItem | null;
  /** Verified mark from roles (team, ambassador, verified...) and its label, e.g. "Campus Ambassador · RIT Chennai". */
  verifiedKind: string | null;
  verifiedLabel: string | null;
  /** Free banner colour (#RRGGBB) shown when no cover is equipped. */
  bannerColor: string | null;
  title: string;
  rank: Rank;
  pro: boolean;
}
export const EMPTY_FLAIR: Flair = { banner: null, frame: null, cover: null, colour: null, font: null, effect: null, card: null, verifiedKind: null, verifiedLabel: null, bannerColor: null, title: '', rank: 'Rookie', pro: false };

let catalog: Promise<Record<string, CatalogItem>> | null = null;
function loadCatalog() {
  catalog ??= Promise.resolve(supabase.from('cosmetics').select('id, type, name, art').eq('hidden', false)).then(({ data, error }) => {
    if (error) {
      catalog = null;
      return {};
    }
    return Object.fromEntries((data ?? []).map((x: Row) => [x.id, { id: x.id, type: x.type, name: x.name, art: x.art ?? {} }]));
  });
  return catalog;
}

const flairs = new Map<string, Flair>();
const listeners = new Set<() => void>();
let queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const ids = [...queue];
  queue = new Set();
  if (!ids.length) return;
  try {
    const [cat, prof, contrib] = await Promise.all([
      loadCatalog(),
      supabase.from('profiles').select('id, rep, title, equipped_banner, equipped_frame, equipped_cover, equipped_colour, equipped_font, equipped_effect, equipped_card, verified_kind, verified_label, banner_color, pro_until').in('id', ids),
      supabase.from('project_contributors').select('user_id').in('user_id', ids),
    ]);
    if (prof.error) throw prof.error;
    const shipped: Record<string, number> = {};
    for (const r of contrib.data ?? []) shipped[r.user_id] = (shipped[r.user_id] ?? 0) + 1;
    const now = Date.now();
    for (const p of prof.data ?? []) {
      const pick = (id: string | null) => (id ? (cat[id] ?? null) : null);
      flairs.set(p.id, {
        banner: pick(p.equipped_banner),
        frame: pick(p.equipped_frame),
        cover: pick(p.equipped_cover),
        colour: pick(p.equipped_colour),
        font: pick(p.equipped_font),
        effect: pick(p.equipped_effect),
        card: pick(p.equipped_card),
        verifiedKind: p.verified_kind ?? null,
        verifiedLabel: p.verified_label ?? null,
        bannerColor: p.banner_color ?? null,
        title: p.title ?? '',
        rank: rankFor(p.rep ?? 0, shipped[p.id] ?? 0),
        pro: !!p.pro_until && new Date(p.pro_until).getTime() > now,
      });
    }
    for (const id of ids) if (!flairs.has(id)) flairs.set(id, EMPTY_FLAIR);
  } catch {
    for (const id of ids) if (!flairs.has(id)) flairs.set(id, EMPTY_FLAIR);
  }
  listeners.forEach((l) => l());
}
function request(id: string) {
  if (flairs.has(id) || queue.has(id)) return;
  queue.add(id);
  timer ??= setTimeout(flush, 30);
}
/** Drop a cached flair (after equipping) so the next render refetches it. */
export function invalidateFlair(id: string) {
  flairs.delete(id);
  request(id);
}

/** Equipped cosmetics for one member (batched + cached across the app). Undefined while loading / in demo mode. */
export function useFlair(userId: string | undefined): Flair | undefined {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!userId) return;
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    request(userId);
    return () => {
      listeners.delete(l);
    };
  }, [userId]);
  return userId ? flairs.get(userId) : undefined;
}

// ---------------------------------------------------------------- referral links + roles
export interface MyReferral {
  code: string;
  count: number;
  goal: number;
  ambassador: boolean;
}
export const loadMyReferral = () => rpc<MyReferral>('my_referral');
export const adminSetRole = (userId: string, role: string, on: boolean, label?: string) =>
  rpc<{ verified_kind: string | null; verified_label: string | null }>('admin_set_role', { p_user: userId, p_role: role, p_on: on, p_label: label ?? null, p_note: null });
