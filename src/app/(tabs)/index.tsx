// Home feed (docs/design/screens/Main.dc.html): wordmark, search, inbox, stories with notes,
// Hot / New / Top / Following, Reddit-style posts.
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';
import { ClipsIcon } from '../../components/ClipsIcon';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Badge, useBadges } from '../../components/NavBar';
import { GotHiredStrip, LiveClassesRow, PeopleToFollowRow, TrendingThreadsRow } from '../../components/ExploreCards';
import { Ad, AdCard, useAds } from '../../components/AdCard';
import { PostCard } from '../../components/PostCard';
import { RightRail } from '../../components/RightRail';
import { StoriesRow } from '../../components/Stories';
import { VerifyCard } from '../../components/VerifyCard';
import { Avatar, Chip, Empty, Icon, T, useDesktop, useWide, Wordmark } from '../../components/ui';
import { loadSpotlight } from '../../data/growth';
import { useMe, useStore } from '../../data/store';
import { Ranked, Sort, SORTS, sortPosts } from '../../data/feed';
import { haptic } from '../../theme/haptics';
import { c } from '../../theme/tokens';

function InboxIcon() {
  return (
    <Svg width={25} height={25} viewBox="0 0 24 24">
      <Path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" fill="none" stroke={c.tx} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}

export default function Home() {
  const { state, mode } = useStore();
  const me = useMe();
  const wide = useWide();
  const { main } = useDesktop();
  const cols = wide && main >= 980 ? 2 : 1;
  const badges = useBadges();
  const [sort, setSort] = useState<Sort>('Hot');
  const [now, setNow] = useState(() => Date.now());
  const [ranks, setRanks] = useState<Ranked[] | null>(null);
  const { actions } = useStore();
  // Tap the logo (or pull down) to jump to the top and reload the feed, stories and ranking from the server.
  const listRef = useRef<{ scrollToOffset: (o: { offset: number; animated?: boolean }) => void } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [round, setRound] = useState(0);
  const refresh = async () => {
    if (refreshing) return;
    haptic('tick');
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    setRefreshing(true);
    try {
      await actions.reloadCloud();
    } catch {
      // keep what we have; the next refresh will try again
    } finally {
      setNow(Date.now());
      setRound((r) => r + 1);
      setRefreshing(false);
    }
  };
  // Keep the feed moving while it's open: re-rank (and re-shuffle) every 2 minutes.
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      setRound((r) => r + 1);
    }, 120_000);
    return () => clearInterval(t);
  }, []);
  // "Hot" on Home is the personalised For you ranking (server-side when signed in).
  useEffect(() => {
    if (sort !== 'Hot') return;
    let live = true;
    actions.feedForYou().then((r) => live && setRanks(r));
    return () => {
      live = false;
    };
  }, [actions, sort, state.posts.length, state.feedFeedback?.length, state.threads, state.blocked.length, round]);
  // Official announcements and ads (admin_announce) stay pinned at the top of Home until unpinned.
  const pinned = useMemo(() => state.posts.filter((p) => p.pinned && p.id.startsWith('ann_')).sort((a, b) => b.createdAt - a.createdAt), [state.posts]);
  const sorted = useMemo(() => {
    const hidden = new Set((state.feedFeedback ?? []).filter((f) => f.kind === 'hide_post').map((f) => f.target));
    const visible = state.posts.filter((p) => !state.blocked.includes(p.authorId) && !hidden.has(p.id) && !(p.pinned && p.id.startsWith('ann_')));
    if (sort === 'Hot' && ranks) {
      const order = new Map(ranks.map((r, i) => [r.id, i]));
      // Posts that arrived after the last ranking (last 3 hours) go on top straight away, newest first.
      const fresh = visible.filter((p) => !order.has(p.id) && now - p.createdAt < 3 * 3600_000).sort((a, b) => b.createdAt - a.createdAt);
      return [...fresh, ...visible.filter((p) => order.has(p.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!)];
    }
    const joined = new Set(state.threads.filter((t) => t.joined).map((t) => t.id));
    return sortPosts(visible, sort, now, (p) => me.following.includes(p.authorId) || (!!p.threadId && joined.has(p.threadId)));
  }, [state.posts, state.blocked, state.threads, state.feedFeedback, sort, now, me.following, ranks]);
  // Project of the Week: the admin's pick (or the week's best project post) sits under the announcements.
  const [spot, setSpot] = useState<{ post_id: string; note: string; picked: boolean } | null>(null);
  useEffect(() => {
    if (mode !== 'cloud') return;
    let live = true;
    loadSpotlight()
      .then((s) => live && setSpot(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mode, round]);
  const spotPost = useMemo(
    () => (spot && sort !== 'Following' ? state.posts.find((p) => p.id === spot.post_id && !state.blocked.includes(p.authorId)) : undefined),
    [spot, sort, state.posts, state.blocked],
  );
  // Project of the Week sits a few posts down (not on top), so the top of Home is always the freshly shuffled feed.
  const posts = useMemo(() => {
    const rest = sorted.filter((p) => p.id !== spotPost?.id);
    if (!spotPost) return [...pinned, ...rest];
    return [...pinned, ...rest.slice(0, 3), spotPost, ...rest.slice(3)];
  }, [pinned, sorted, spotPost]);
  // Sponsored / collab ads (admin site) every N items, rotating through active campaigns. Never in Following.
  const ads = useAds(mode === 'cloud');
  const feed = useMemo(() => {
    type Item = { kind: 'post'; id: string; post: (typeof posts)[number] } | { kind: 'ad'; id: string; ad: Ad };
    const out: Item[] = [];
    const every = ads[0]?.every_n ?? 6;
    let k = 0;
    posts.forEach((p, i) => {
      out.push({ kind: 'post', id: p.id, post: p });
      if (ads.length && sort !== 'Following' && (i + 1) % every === 0) {
        const ad = ads[k++ % ads.length];
        out.push({ kind: 'ad', id: `ad-${ad.id}-${i}`, ad });
      }
    });
    return out;
  }, [posts, ads, sort]);
  const reasons = useMemo(() => {
    const m = new Map((ranks ?? []).map((r) => [r.id, r.reason]));
    for (const p of pinned) m.set(p.id, `Pinned by Shipyard · ${p.flair ?? 'Announcement'}`);
    if (spotPost) m.set(spotPost.id, `🏆 Project of the Week${spot?.note ? ` · ${spot.note}` : ''}`);
    return m;
  }, [ranks, pinned, spotPost, spot]);

  const header = (
    <View>
      {!wide ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingRight: 10, paddingBottom: 2, paddingLeft: 16 }}>
          <Pressable onPress={refresh} accessibilityRole="button" accessibilityLabel="Shipyard. Tap to refresh the feed" hitSlop={8}>
            <Wordmark />
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => router.push('/clips')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Clips">
              <Icon as={ClipsIcon} size={24} color={c.tx} />
            </Pressable>
            <Pressable onPress={() => router.push('/search')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Search">
              <Icon as={Search} size={24} color={c.tx} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/inbox')}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
              accessibilityLabel={`Inbox${badges.inbox ? `, ${badges.inbox} unread` : ''}`}
            >
              <InboxIcon />
              <Badge n={badges.inbox} />
            </Pressable>
            <Pressable
              onPress={() => router.push(`/profile/${me.id}`)}
              accessibilityLabel="Your profile"
              style={{ marginHorizontal: 7, borderRadius: 16, borderWidth: 1.5, borderColor: c.tx, padding: 1 }}
            >
              <Avatar name={me.name} userId={me.id} size={27} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 22 }}>
          <T variant="h1">Feed</T>
          <Pressable onPress={() => router.push('/search')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, borderRadius: 19, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 14, width: 260 }}>
            <Icon as={Search} size={16} color={c.sub} />
            <T variant="muted">Search people, Harbors, posts</T>
          </Pressable>
        </View>
      )}
      <StoriesRow key={round} />
      <VerifyCard />
      {cols > 1 ? (
        <View style={{ paddingHorizontal: 24, gap: 24, marginBottom: 16 }}>
          <LiveClassesRow cols={2} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: wide ? 24 : 14, paddingTop: 6, paddingBottom: 10, marginBottom: cols > 1 ? 16 : 0, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
        {SORTS.map((s) => (
          <Chip key={s} label={s} selected={sort === s} onPress={() => setSort(s)} />
        ))}
      </View>
    </View>
  );

  const list = (
    <FlatList
      ref={(r) => {
        listRef.current = r;
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.sub} colors={[c.ac]} />}
      data={feed}
      keyExtractor={(x) => x.id}
      ListHeaderComponent={header}
      key={cols}
      numColumns={cols}
      columnWrapperStyle={cols > 1 ? { gap: 16, paddingHorizontal: 24 } : undefined}
      renderItem={({ item: row, index }) => {
        const inner = row.kind === 'ad' ? <AdCard ad={row.ad} /> : <PostCard post={row.post} reason={sort === 'Hot' || row.post.pinned || row.post.id === spotPost?.id ? reasons.get(row.post.id) : undefined} />;
        const card =
          cols > 1 ? (
            <View style={{ flex: 1, minWidth: 0, marginBottom: 16, borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, overflow: 'hidden' }}>
              {inner}
            </View>
          ) : (
            inner
          );
        if (cols > 1) return card;
        // Discovery mixed into the phone feed (each section hides itself when it has nothing real to show).
        const slot =
          index === 2 ? <LiveClassesRow limit={6} /> : index === 5 ? <PeopleToFollowRow limit={8} /> : index === 9 ? <TrendingThreadsRow limit={6} /> : index === 14 ? <GotHiredStrip limit={6} /> : null;
        return slot ? (
          <View>
            {card}
            <View style={{ paddingHorizontal: 16, paddingVertical: 18, backgroundColor: c.bg }}>{slot}</View>
          </View>
        ) : (
          card
        );
      }}
      ListFooterComponent={
        posts.length < 15 ? (
          <View style={{ padding: wide ? 24 : 16, gap: 28 }}>
            <PeopleToFollowRow limit={8} cols={cols > 1 ? 3 : undefined} />
            <TrendingThreadsRow limit={6} cols={cols > 1 ? 3 : undefined} />
            <GotHiredStrip limit={6} />
          </View>
        ) : undefined
      }
      ItemSeparatorComponent={cols > 1 ? undefined : () => <View style={{ height: 6, backgroundColor: c.s1 }} />}
      showsVerticalScrollIndicator={!wide}
      ListEmptyComponent={
        <Empty
          title={sort === 'Following' ? 'Nothing from people you follow yet' : 'No posts yet'}
          body={sort === 'Following' ? 'Join a few Harbors or follow builders to fill this up.' : 'Be the first to post.'}
        />
      }
      contentContainerStyle={{ paddingBottom: 40 }}
      style={{ flex: 1 }}
    />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{list}</View>

          <RightRail />
        </View>
      ) : (
        list
      )}
    </SafeAreaView>
  );
}
