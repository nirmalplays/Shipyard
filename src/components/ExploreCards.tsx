// Explore & Social building blocks (Developer 3). Reusable on the Explore hub, Home feed and elsewhere.
// Every count comes from src/data/explore.ts (server RPCs in cloud mode). Phone: horizontal carousels; desktop: grids.
// The `*Row` / `*Strip` sections load their own data when `items` isn't passed, so they can be dropped anywhere.
import { router } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { ArrowUpRight, Check, Flame, Hammer, MessageCircle, PartyPopper, Radio, TrendingUp, UserCheck, UserPlus, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import {
  loadClasses,
  loadOpenSquads,
  loadPeople,
  loadRisers,
  loadTrendingPosts,
  loadTrendingThreads,
  localPeople,
  localSquads,
  localThreads,
  localTrendingPosts,
  categoryLabel,
  useFocusLoad,
  type LiveClass,
  type OpenSquad,
  type PersonCard,
  type Riser,
  type TrendingPost,
  type TrendingThread,
} from '../data/explore';
import { isLive, joinCall, rsvpClass, whenLabel } from '../data/learning';
import { useMe, useStore } from '../data/store';
import type { Win } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';
import { fmtCount, RankDot } from './PostCard';
import { Avatar, Icon, MonoLabel, PressableScale, Tile, timeAgo, useWide } from './ui';
import { WIN_LABELS } from './WinComposer';

// ---------------------------------------------------------------- layout helpers
/** Section header: mono label, optional title and a "See all" link. */
export function SectionHead({ label, title, action, onAction }: { label: string; title?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 10, gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <MonoLabel>{label}</MonoLabel>
        {title ? (
          <Text style={[type.headline, { color: c.tx }]} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
      </View>
      {action && onAction ? (
        <Pressable
          onPress={() => {
            haptic('tick');
            onAction();
          }}
          hitSlop={8}
          accessibilityRole="link"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
        >
          <Text style={[type.footnote, weight(500), { color: c.ac }]}>{action}</Text>
          <Icon as={ArrowUpRight} size={14} color={c.ac} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Phone: a horizontal carousel of fixed-width cards. Desktop: a wrapping grid with `cols` columns. */
export function CardRail({ children, itemWidth = 252, cols, gap = 12, inset = 16 }: { children: React.ReactNode; itemWidth?: number; cols?: number; gap?: number; inset?: number }) {
  const wide = useWide();
  const items = React.Children.toArray(children).filter(Boolean);
  if (wide) {
    const n = cols ?? 3;
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {items.map((child, i) => (
          <View key={i} style={{ flexBasis: `${100 / n - 2}%`, flexGrow: 1, maxWidth: `${100 / n}%`, minWidth: 0 }}>
            {child}
          </View>
        ))}
      </View>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -inset }} contentContainerStyle={{ gap, paddingHorizontal: inset }}>
      {items.map((child, i) => (
        <View key={i} style={{ width: itemWidth }}>
          {child}
        </View>
      ))}
    </ScrollView>
  );
}

/** Empty state that invites action (small, inline, never fake). */
export function SoftEmpty({ icon, title, body, cta, onPress }: { icon: LucideIcon; title: string; body?: string; cta?: string; onPress?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 18, borderWidth: 0.5, borderColor: c.bd, borderStyle: 'dashed' }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon as={icon} size={20} color={c.sub} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>{title}</Text>
        {body ? <Text style={[type.footnote, { color: c.sub }]}>{body}</Text> : null}
      </View>
      {cta && onPress ? <SmallPill label={cta} onPress={onPress} /> : null}
    </View>
  );
}

function SmallPill({ label, onPress, tone = 'primary', icon }: { label: string; onPress: () => void; tone?: 'primary' | 'quiet' | 'accent'; icon?: LucideIcon }) {
  const bg = tone === 'primary' ? c.tx : tone === 'accent' ? c.ac : c.s2;
  const fg = tone === 'primary' ? c.bg : tone === 'accent' ? '#FFFFFF' : c.tx;
  return (
    <PressableScale
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', gap: 5 }}
    >
      {icon ? <Icon as={icon} size={14} color={fg} /> : null}
      <Text style={[type.buttonSmall, { color: fg }]}>{label}</Text>
    </PressableScale>
  );
}

function LiveDot() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: sig.live, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' }} />
      <Text style={[type.monoSmall, { color: '#FFFFFF' }]}>Live</Text>
    </View>
  );
}

const card = { backgroundColor: c.s1, borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, padding: 14 } as const;

// ---------------------------------------------------------------- follow / friend buttons
export function FollowButton({ userId, compact }: { userId: string; compact?: boolean }) {
  const me = useMe();
  const { actions } = useStore();
  const on = me.following.includes(userId);
  return (
    <SmallPill
      label={on ? 'Following' : 'Follow'}
      tone={on ? 'quiet' : 'primary'}
      icon={compact ? undefined : on ? Check : UserPlus}
      onPress={() => {
        haptic(on ? 'tick' : 'success');
        actions.follow(userId);
      }}
    />
  );
}

/** Friend state: Add friend, Requested, Accept (they asked you) or Friends. */
export function FriendButton({ userId }: { userId: string }) {
  const { state, actions } = useStore();
  const me = state.meId!;
  const f = state.friendships.find((x) => (x.requesterId === me && x.addresseeId === userId) || (x.requesterId === userId && x.addresseeId === me));
  if (f?.status === 'accepted') return <SmallPill label="Friends" tone="quiet" icon={UserCheck} onPress={() => router.push(`/profile/${userId}`)} />;
  if (f?.status === 'pending' && f.requesterId === me) return <SmallPill label="Requested" tone="quiet" onPress={() => actions.removeFriend(userId)} />;
  if (f?.status === 'pending') return <SmallPill label="Accept" tone="accent" onPress={() => actions.respondFriendRequest(userId, true)} />;
  return <SmallPill label="Add friend" tone="quiet" onPress={() => actions.sendFriendRequest(userId)} />;
}

// ---------------------------------------------------------------- people
export function PersonTile({ p }: { p: PersonCard }) {
  return (
    <Pressable onPress={() => router.push(`/profile/${p.id}`)} style={({ pressed }) => [card, { gap: 10, opacity: pressed ? 0.85 : 1, minHeight: 210 }]} accessibilityRole="link">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={p.name} userId={p.id} size={48} online={p.online} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Text style={[type.bodyMedium, { color: c.tx, flexShrink: 1 }]} numberOfLines={1}>
              {p.name}
            </Text>
            <RankDot rep={p.rep} />
          </View>
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
            @{p.username}
            {p.title || p.role ? ` · ${p.title || p.role}` : ''}
          </Text>
        </View>
      </View>
      <Text style={[type.footnote, { color: c.ac }]} numberOfLines={1}>
        {p.reason}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, minHeight: 22 }}>
        {p.statusTag === 'Open to work' ? (
          <View style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: c.greenSoft }}>
            <Text style={[type.caption, { color: c.greenText }]}>Open to work</Text>
          </View>
        ) : null}
        {p.stack.slice(0, 3).map((s) => (
          <View key={s} style={{ borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: c.s2 }}>
            <Text style={[type.caption, { color: c.sub }]}>{s}</Text>
          </View>
        ))}
      </View>
      <MonoLabel style={{ fontSize: 10 }}>
        {fmtCount(p.followers)} followers · {fmtCount(p.rep)} rep{p.city ? ` · ${p.city}` : ''}
      </MonoLabel>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 'auto' }}>
        <FollowButton userId={p.id} />
        <FriendButton userId={p.id} />
      </View>
    </Pressable>
  );
}

export function PersonRow({ p }: { p: PersonCard }) {
  return (
    <Pressable onPress={() => router.push(`/profile/${p.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.75 : 1 })} accessibilityRole="link">
      <Avatar name={p.name} userId={p.id} size={46} online={p.online} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text style={[type.bodyMedium, { color: c.tx, flexShrink: 1 }]} numberOfLines={1}>
            {p.name}
          </Text>
          <RankDot rep={p.rep} />
          {p.mentorStatus === 'mentor' || p.mentorStatus === 'submentor' ? <MonoLabel style={{ fontSize: 9 }}>{p.mentorStatus === 'mentor' ? 'Mentor' : 'Sub-mentor'}</MonoLabel> : null}
        </View>
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
          @{p.username} · {[p.title || p.role, p.stack.slice(0, 2).join(', '), p.city].filter(Boolean).join(' · ')}
        </Text>
        <Text style={[type.caption, { color: c.ac }]} numberOfLines={1}>
          {p.reason}
        </Text>
      </View>
      <FollowButton userId={p.id} compact />
    </Pressable>
  );
}

/** Suggested people (same stack / college / city / goal, mentors, active this week). */
export function PeopleToFollowRow({ items, title = 'People to follow', limit = 10, cols }: { items?: PersonCard[] | null; title?: string; limit?: number; cols?: number }) {
  const { state, mode } = useStore();
  const me = useMe();
  const res = useFocusLoad(() => (items !== undefined ? Promise.resolve(items ?? []) : mode === 'cloud' ? loadPeople({ limit }) : Promise.resolve(localPeople(state, me, { limit }))), items !== undefined ? 'items' : mode);
  const list = (items ?? res.data ?? []).slice(0, limit);
  return (
    <View>
      <SectionHead label="Builders like you" title={title} action="All people" onAction={() => router.push('/explore/people')} />
      {list.length ? (
        <CardRail cols={cols}>
          {list.map((p) => (
            <PersonTile key={p.id} p={p} />
          ))}
        </CardRail>
      ) : items === null || (res.loading && items === undefined) ? (
        <Skeleton h={210} />
      ) : (
        <SoftEmpty icon={Users} title="No suggestions yet" body="Add your stack, city and college to your profile so we can find builders like you." cta="Edit profile" onPress={() => router.push('/edit-profile')} />
      )}
    </View>
  );
}

function Skeleton({ h }: { h: number }) {
  return <View style={{ height: h, borderRadius: 20, backgroundColor: c.s1 }} accessibilityLabel="Loading" />;
}

// ---------------------------------------------------------------- trending posts
export function TrendingPostItem({ p, rank }: { p: TrendingPost; rank: number }) {
  const { state } = useStore();
  const author = p.authorId ? state.users[p.authorId] : undefined;
  const thread = p.threadId ? state.threads.find((t) => t.id === p.threadId) : undefined;
  return (
    <Pressable onPress={() => router.push(`/post/${p.id}`)} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, paddingVertical: 11, opacity: pressed ? 0.75 : 1 })} accessibilityRole="link">
      <Text style={{ width: 26, fontSize: 22, lineHeight: 26, letterSpacing: -1, color: rank <= 3 ? c.ac : c.sub, ...weight(300) }}>{rank}</Text>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
          {thread ? `t/${thread.name}` : author ? author.username : 'Anonymous'} · {timeAgo(p.createdAt)}
        </Text>
        <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={2}>
          {p.title || p.body}
        </Text>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 2 }}>
          <Stat icon={TrendingUp} v={p.votes} label="votes" />
          <Stat icon={MessageCircle} v={p.comments} label="comments" />
          {p.saves ? <Stat icon={Flame} v={p.saves} label="saves" /> : null}
        </View>
      </View>
    </Pressable>
  );
}
function Stat({ icon, v, label }: { icon: LucideIcon; v: number; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityLabel={`${v} ${label}`}>
      <Icon as={icon} size={13} color={c.sub} />
      <Text style={[type.caption, { color: c.sub }]}>{fmtCount(v)}</Text>
    </View>
  );
}

export function TrendingPostsRow({ items, limit = 5, days = 7 }: { items?: TrendingPost[] | null; limit?: number; days?: number }) {
  const { state, mode } = useStore();
  const [now] = useState(() => Date.now());
  const res = useFocusLoad(() => (items !== undefined ? Promise.resolve(items ?? []) : mode === 'cloud' ? loadTrendingPosts(days, limit) : Promise.resolve(localTrendingPosts(state, now, days))), items !== undefined ? 'items' : mode);
  const list = (items ?? res.data ?? []).slice(0, limit);
  return (
    <View>
      <SectionHead label="Trending this week" title="What builders are upvoting" action="See all" onAction={() => router.push('/explore/trending')} />
      {list.length ? (
        <View style={[card, { paddingVertical: 4 }]}>
          {list.map((p, i) => (
            <TrendingPostItem key={p.id} p={p} rank={i + 1} />
          ))}
        </View>
      ) : items === null || (res.loading && items === undefined) ? (
        <Skeleton h={200} />
      ) : (
        <SoftEmpty icon={TrendingUp} title="Nothing posted this week yet" body="Start the conversation: a question, a ship log or a win." cta="Post" onPress={() => router.push('/compose')} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------- threads
export function ThreadCard({ t }: { t: TrendingThread }) {
  const { state, actions } = useStore();
  const local = state.threads.find((x) => x.id === t.id);
  const joined = local ? local.joined : t.joined;
  const members = local ? local.memberCount : t.memberCount;
  return (
    <Pressable onPress={() => router.push(`/thread/${t.id}`)} style={({ pressed }) => [card, { gap: 10, opacity: pressed ? 0.85 : 1, minHeight: 150 }]} accessibilityRole="link">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Tile seed={t.id} title={t.name} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
            t/{t.name}
          </Text>
          <MonoLabel style={{ fontSize: 9.5 }}>{categoryLabel(t.category)}</MonoLabel>
        </View>
      </View>
      <Text style={[type.footnote, { color: c.sub }]} numberOfLines={2}>
        {t.description || 'No description yet.'}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', gap: 8 }}>
        <Text style={[type.caption, { color: c.sub, flex: 1 }]} numberOfLines={1}>
          {fmtCount(members)} members
          {t.newMembers ? <Text style={{ color: c.ac }}> · +{t.newMembers} this week</Text> : null}
          {t.postsWeek ? ` · ${t.postsWeek} posts this week` : ''}
        </Text>
        {joined ? (
          <Text style={[type.caption, { color: c.sub }]}>{local?.myRole === 'owner' ? 'Owner' : local?.myRole === 'mod' ? 'Mod' : 'Joined'}</Text>
        ) : (
          <SmallPill
            label="Join"
            tone="accent"
            onPress={() => {
              haptic('success');
              actions.joinThread(t.id);
            }}
          />
        )}
      </View>
    </Pressable>
  );
}

export function TrendingThreadsRow({ items, limit = 6, cols }: { items?: TrendingThread[] | null; limit?: number; cols?: number }) {
  const { state, mode } = useStore();
  const [now] = useState(() => Date.now());
  const res = useFocusLoad(() => (items !== undefined ? Promise.resolve(items ?? []) : mode === 'cloud' ? loadTrendingThreads(limit) : Promise.resolve(localThreads(state, now))), items !== undefined ? 'items' : mode);
  const list = (items ?? res.data ?? []).slice(0, limit);
  return (
    <View>
      <SectionHead label="Trending Threads" title="Communities picking up" action="See all" onAction={() => router.push('/explore/trending?tab=threads')} />
      {list.length ? (
        <CardRail cols={cols}>
          {list.map((t) => (
            <ThreadCard key={t.id} t={t} />
          ))}
        </CardRail>
      ) : items === null || (res.loading && items === undefined) ? (
        <Skeleton h={150} />
      ) : (
        <SoftEmpty icon={Users} title="No Threads yet" body="Start one for your stack, city or college." cta="Create" onPress={() => router.push('/thread/new')} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------- live classes
export function ClassCard({ k, onChanged }: { k: LiveClass; onChanged?: () => void }) {
  const { showToast } = useStore();
  const [attending, setAttending] = useState(k.attending);
  const [going, setGoing] = useState(k.going);
  const [now] = useState(() => Date.now());
  const live = k.live || isLive({ ...k, podId: k.podId, going, attending }, now);
  const toggle = async () => {
    const next = !attending;
    setAttending(next);
    setGoing((g) => g + (next ? 1 : -1));
    haptic(next ? 'success' : 'tick');
    try {
      await rsvpClass(k.id, next);
      onChanged?.();
    } catch (e) {
      setAttending(!next);
      setGoing((g) => g + (next ? -1 : 1));
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  const join = async () => {
    haptic('press');
    try {
      await joinCall(`class_${k.id}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Pressable
      onPress={() => (k.podId ? router.push(`/learning/${k.podId}`) : router.navigate('/learn'))}
      style={({ pressed }) => [card, { gap: 10, minHeight: 168, opacity: pressed ? 0.85 : 1, borderColor: live ? sig.live : c.bd }]}
      accessibilityRole="link"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {live ? <LiveDot /> : <MonoLabel>{whenLabel(k.startsAt)}</MonoLabel>}
        <MonoLabel style={{ fontSize: 9.5 }}>{k.topicName}</MonoLabel>
      </View>
      <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={2}>
        {k.title}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Avatar name={k.hostName || k.hostUsername} userId={k.hostId} size={22} />
        <Text style={[type.caption, { color: c.sub, flex: 1 }]} numberOfLines={1}>
          @{k.hostUsername} · {k.minutes} min · {going} going
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 'auto' }}>
        {live ? <SmallPill label="Join now" tone="accent" icon={Radio} onPress={join} /> : null}
        <SmallPill label={attending ? 'Going' : 'Attend'} tone={attending ? 'quiet' : 'primary'} icon={attending ? Check : undefined} onPress={toggle} />
      </View>
    </Pressable>
  );
}

export function LiveClassesRow({ items, limit = 8, cols }: { items?: LiveClass[] | null; limit?: number; cols?: number }) {
  const { mode } = useStore();
  const res = useFocusLoad(() => (items !== undefined ? Promise.resolve(items ?? []) : mode === 'cloud' ? loadClasses(limit) : Promise.resolve([])), items !== undefined ? 'items' : mode);
  const list = (items ?? res.data ?? []).slice(0, limit);
  const liveNow = list.filter((k) => k.live).length;
  return (
    <View>
      <SectionHead label={liveNow ? `${liveNow} live now` : 'Live and upcoming'} title="Classes from the community" action="Learn" onAction={() => router.navigate('/learn')} />
      {list.length ? (
        <CardRail cols={cols}>
          {list.map((k) => (
            <ClassCard key={k.id} k={k} />
          ))}
        </CardRail>
      ) : items === null || (res.loading && items === undefined) ? (
        <Skeleton h={168} />
      ) : (
        <SoftEmpty icon={Radio} title="No classes scheduled" body="Mentors and sub-mentors teach live in Learning Pods. Join one to get notified." cta="Learn" onPress={() => router.navigate('/learn')} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------- wins
export function WinCard({ w, big }: { w: Win; big?: boolean }) {
  const { state, actions } = useStore();
  const u = state.users[w.userId];
  const me = state.meId!;
  const cheered = w.cheers.includes(me);
  if (!u) return null;
  // Solid surface card: violet is reserved for each screen's single hero card (DESIGN.md).
  return (
    <View style={[card, { gap: 10, minHeight: big ? 0 : 168, borderColor: w.type === 'job' ? c.ac : c.bd }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar name={u.name} userId={u.id} size={34} onPress={() => router.push(`/profile/${u.id}`)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
            {u.name}
          </Text>
          <Text style={[type.caption, { color: c.sub }]}>{timeAgo(w.createdAt)}</Text>
        </View>
        <MonoLabel color={c.ac} style={{ fontSize: 9.5 }}>
          {WIN_LABELS[w.type]}
        </MonoLabel>
      </View>
      <Text style={[big ? type.headline : type.body, { color: c.tx }]} numberOfLines={big ? undefined : 3}>
        {w.text}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {w.cheers.slice(0, 4).map((id, i) => (
            <View key={id} style={{ marginLeft: i ? -7 : 0, borderRadius: 12, borderWidth: 1.5, borderColor: c.s1 }}>
              <Avatar name={state.users[id]?.name ?? '?'} userId={id} size={20} />
            </View>
          ))}
          <Text style={[type.caption, { color: c.sub, marginLeft: w.cheers.length ? 6 : 0 }]}>
            {w.cheers.length} {w.cheers.length === 1 ? 'cheer' : 'cheers'}
          </Text>
        </View>
        {w.userId !== me ? (
          <PressableScale
            onPress={() => {
              haptic(cheered ? 'tick' : 'success');
              actions.cheerWin(w.id);
            }}
            accessibilityRole="button"
            accessibilityLabel={cheered ? 'Remove cheer' : 'Cheer'}
            accessibilityState={{ selected: cheered }}
            style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: cheered ? c.acSoft : c.tx }}
          >
            <Icon as={PartyPopper} size={14} color={cheered ? c.ac : c.bg} />
            <Text style={[type.buttonSmall, { color: cheered ? c.ac : c.bg }]}>{cheered ? 'Cheered' : 'Cheer'}</Text>
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

/** Got Hired wall preview: the latest real wins (hires and gigs first). */
export function GotHiredStrip({ limit = 8, cols }: { limit?: number; cols?: number }) {
  const { state } = useStore();
  const wins = state.wins
    .filter((w) => !state.blocked.includes(w.userId) && state.users[w.userId])
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
  return (
    <View>
      <SectionHead label="Got hired wall" title="Wins from the community" action="Open wall" onAction={() => router.push('/wins')} />
      {wins.length ? (
        <CardRail cols={cols}>
          {wins.map((w) => (
            <WinCard key={w.id} w={w} />
          ))}
        </CardRail>
      ) : (
        <SoftEmpty icon={PartyPopper} title="No wins posted yet" body="Cleared a round, shipped a project, landed a gig? Every win counts." cta="Share a win" onPress={() => router.push('/wins?compose=1')} />
      )}
    </View>
  );
}

// ---------------------------------------------------------------- rising builders
export function RisingBuildersRow({ items, limit = 6 }: { items?: Riser[] | null; limit?: number }) {
  const { mode } = useStore();
  const res = useFocusLoad(() => (items !== undefined ? Promise.resolve(items ?? []) : mode === 'cloud' ? loadRisers(limit) : Promise.resolve([])), items !== undefined ? 'items' : mode);
  const list = (items ?? res.data ?? []).slice(0, limit);
  return (
    <View>
      <SectionHead label="Rising builders" title="Most Rep gained this week" />
      {list.length ? (
        <View style={[card, { paddingVertical: 4 }]}>
          {list.map((r, i) => (
            <Pressable key={r.id} onPress={() => router.push(`/profile/${r.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, opacity: pressed ? 0.75 : 1 })}>
              <Text style={{ width: 20, fontSize: 17, color: i < 3 ? c.ac : c.sub, ...weight(300) }}>{i + 1}</Text>
              <Avatar name={r.name} userId={r.id} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
                  {r.name}
                </Text>
                <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
                  @{r.username}
                  {r.role ? ` · ${r.role}` : ''}
                </Text>
              </View>
              <Text style={[type.footnote, weight(500), { color: c.greenText }]}>+{fmtCount(r.gained)}</Text>
            </Pressable>
          ))}
        </View>
      ) : items === null || (res.loading && items === undefined) ? (
        <Skeleton h={180} />
      ) : (
        <SoftEmpty icon={TrendingUp} title="No Rep earned this week yet" body="Help someone, ship a project or get upvoted to be first on this list." />
      )}
    </View>
  );
}

// ---------------------------------------------------------------- open squads
export function SquadCard({ s }: { s: OpenSquad }) {
  return (
    <Pressable onPress={() => router.push(`/squad/${s.id}`)} style={({ pressed }) => [card, { gap: 10, minHeight: 168, opacity: pressed ? 0.85 : 1 }]} accessibilityRole="link">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Tile seed={s.id} title={s.name} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
            {s.name}
          </Text>
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
            {s.ideaType} · {s.members} {s.members === 1 ? 'member' : 'members'} · {s.status}
          </Text>
        </View>
      </View>
      <View style={{ gap: 5 }}>
        {s.openings.slice(0, 2).map((o) => (
          <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon as={Hammer} size={13} color={c.ac} />
            <Text style={[type.footnote, { color: c.tx, flex: 1 }]} numberOfLines={1}>
              {o.role}
              <Text style={{ color: c.sub }}>{o.commitment ? ` · ${o.commitment}` : ''}</Text>
            </Text>
          </View>
        ))}
        {s.openings.length > 2 ? <Text style={[type.caption, { color: c.sub }]}>+{s.openings.length - 2} more roles</Text> : null}
      </View>
      <Text style={[type.caption, { color: s.isMember ? c.sub : s.applied ? c.sub : c.ac, marginTop: 'auto' }]}>
        {s.isMember ? 'You are in this squad' : s.applied ? 'Applied' : s.match ? 'Matches your stack · View and apply' : 'View and apply'}
      </Text>
    </Pressable>
  );
}

export function OpenSquadsRow({ items, limit = 6, cols }: { items?: OpenSquad[] | null; limit?: number; cols?: number }) {
  const { state, mode } = useStore();
  const me = useMe();
  const res = useFocusLoad(() => (items !== undefined ? Promise.resolve(items ?? []) : mode === 'cloud' ? loadOpenSquads(limit) : Promise.resolve(localSquads(state, me))), items !== undefined ? 'items' : mode);
  const list = (items ?? res.data ?? []).slice(0, limit);
  return (
    <View>
      <SectionHead label="Squads looking for people" title="Build something together" action="Build" onAction={() => router.navigate('/build')} />
      {list.length ? (
        <CardRail cols={cols}>
          {list.map((s) => (
            <SquadCard key={s.id} s={s} />
          ))}
        </CardRail>
      ) : items === null || (res.loading && items === undefined) ? (
        <Skeleton h={168} />
      ) : (
        <SoftEmpty icon={Hammer} title="No open roles right now" body="Have an idea? Start a squad and list the roles you need." cta="New squad" onPress={() => router.push('/squad/new')} />
      )}
    </View>
  );
}

/** Columns for desktop grids given the content width (sidebar excluded). */
export function useExploreCols() {
  const { width } = useWindowDimensions();
  const wide = useWide();
  if (!wide) return 1;
  return width >= 1500 ? 3 : 2;
}
