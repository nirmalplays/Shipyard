// Feed ranking. The "For you" formula matches supabase/migrations/0005_algorithms.sql (feed_for_you);
// signed-in users get the server's ranking, this copy powers demo mode and offline fallback.
// Write-up: docs/algorithms/Pod-matching-and-Feed-algorithms.md
import type { AppState, Post } from './types';

export type Sort = 'Hot' | 'New' | 'Top' | 'Following';
export const SORTS: Sort[] = ['Hot', 'New', 'Top', 'Following'];

export interface Ranked {
  id: string;
  score: number;
  reason: string;
}

/** score = (0.4 + relevance) x (1 + quality) x freshness x trust x diversity */
export function rankForYou(s: AppState, meId: string, now: number): Ranked[] {
  const me = s.users[meId];
  const myStack = me?.stack ?? [];
  const joined = new Set(s.threads.filter((t) => t.joined).map((t) => t.id));
  const following = new Set(me?.following ?? []);
  const pod = new Set(s.conversations.find((c) => c.kind === 'pod' && c.memberIds.includes(meId))?.memberIds ?? []);
  const fb = s.feedFeedback ?? [];
  const has = (kind: string, target?: string) => !!target && fb.some((f) => f.kind === kind && f.target === target);
  const openReports = (id: string) => s.reports.filter((r) => r.targetType === 'post' && r.targetId === id).length;

  const base = s.posts
    .filter((p) => !s.blocked.includes(p.authorId) && !has('hide_post', p.id) && now - p.createdAt < 30 * 86_400_000)
    .map((p) => {
      const a = s.users[p.authorId];
      const thread = p.threadId ? s.threads.find((t) => t.id === p.threadId) : undefined;
      const inThread = !!p.threadId && joined.has(p.threadId);
      const followed = following.has(p.authorId);
      const podMate = pod.has(p.authorId) && p.authorId !== meId;
      const overlap = myStack.length ? (a?.stack ?? []).filter((x) => myStack.includes(x)).length / myStack.length : 0;
      const text = `${thread?.name ?? ''} ${p.title ?? ''} ${p.body}`.toLowerCase();
      const topic = myStack.some((x) => text.includes(x.split(' ')[0].toLowerCase()));
      const relevance = Math.min(
        1,
        (inThread ? 0.35 : 0) + (followed ? 0.3 : 0) + (podMate ? 0.2 : 0) + 0.25 * overlap + (topic ? 0.15 : 0) + (a && me && a.city === me.city ? 0.05 : 0),
      );
      const helpful = p.reactions.helpful?.length ?? 0;
      const quality = Math.log(1 + Math.max(0, p.score ?? 0) + 3 * (p.saved ? 1 : 0) + 4 * helpful + 2 * p.comments.length);
      const ageH = Math.max(0, now - p.createdAt) / 3_600_000;
      const freshness = 1 / Math.pow(ageH + 2, 1.3);
      const reports = openReports(p.id);
      const trust =
        (1 + 0.08 * Math.log(1 + Math.max(0, a?.rep ?? 0) / 100)) *
        (reports >= 3 ? 0.1 : reports >= 1 ? 0.5 : 1) *
        (has('less_thread', p.threadId) ? 0.3 : 1) *
        (has('less_author', p.authorId) ? 0.3 : 1) *
        (p.authorId === meId ? 0.6 : 1);
      const reason = podMate
        ? 'From your Pod'
        : followed
          ? 'From someone you follow'
          : inThread
            ? `From t/${thread?.name}`
            : overlap > 0 || topic
              ? 'Matches your stack'
              : 'Popular on Shipyard';
      return { p, raw: (0.4 + relevance) * (1 + quality) * freshness * trust, reason };
    })
    .sort((x, y) => y.raw - x.raw);

  // Diversity: each extra post from the same author x0.7, from the same Thread (after two) x0.85.
  const byAuthor = new Map<string, number>();
  const byThread = new Map<string, number>();
  return base
    .map(({ p, raw, reason }) => {
      const na = (byAuthor.get(p.authorId) ?? 0) + 1;
      byAuthor.set(p.authorId, na);
      const tk = p.threadId ?? `none:${p.id}`;
      const nt = (byThread.get(tk) ?? 0) + 1;
      byThread.set(tk, nt);
      return { id: p.id, score: raw * Math.pow(0.7, na - 1) * Math.pow(0.85, Math.max(0, nt - 2)) * 1000, reason };
    })
    .sort((x, y) => y.score - x.score);
}

/** Thread pages: Reddit "hot" (log of net votes plus time), pinned first. */
export function redditHot(p: Post) {
  const s = p.score ?? 0;
  const order = Math.log10(Math.max(Math.abs(s), 1));
  const sign = s > 0 ? 1 : s < 0 ? -1 : 0;
  return sign * order + (p.createdAt / 1000 - 1_767_225_600) / 45_000;
}

export function sortPosts(posts: Post[], sort: Sort | 'Wiki', now: number, following?: (p: Post) => boolean) {
  const list = sort === 'Following' && following ? posts.filter(following) : posts.slice();
  if (sort === 'New' || sort === 'Following') list.sort((a, b) => b.createdAt - a.createdAt);
  else if (sort === 'Top') list.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  else list.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || redditHot(b) - redditHot(a));
  void now;
  return list;
}
