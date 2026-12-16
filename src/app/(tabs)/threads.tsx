// Explore hub (compass tab): search, the week's pulse, live classes, trending posts and Harbors, your Harbors,
// Harbors by category, people to follow, rising builders, the Got Hired wall and squads looking for people.
// Every count is real (src/data/explore.ts → 0011_explore.sql). Phone: carousels and lists; desktop: a 2-3 column grid.
import { router } from 'expo-router';
import { Bell, Compass, PartyPopper, Plus, Search, TrendingUp, Users } from 'lucide-react-native';
import { ClipsIcon } from '../../components/ClipsIcon';
import React, { useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  GotHiredStrip,
  LiveClassesRow,
  OpenSquadsRow,
  PeopleToFollowRow,
  RisingBuildersRow,
  SectionHead,
  SoftEmpty,
  ThreadCard,
  TrendingPostsRow,
  TrendingThreadsRow,
  useExploreCols,
} from '../../components/ExploreCards';
import { fmtCount } from '../../components/PostCard';
import { AccentTitle, Chip, Icon, MonoLabel, PressableScale, Tile, useWide } from '../../components/ui';
import { CATEGORIES, loadExploreHub, type ExploreData, type ThreadCategory, useFocusLoad } from '../../data/explore';
import { trendingHashtags } from '../../data/growth';
import { openTag } from '../../components/Mentions';
import { useMe, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, sig, type, weight } from '../../theme/tokens';

function Pulse({ data }: { data: ExploreData | null }) {
  const p = data?.pulse;
  const stats: [string, number][] = p
    ? [
        ['Online now', p.online],
        ['Posts this week', p.postsWeek],
        ['Wins this week', p.winsWeek],
        ['New builders', p.membersWeek],
      ]
    : [];
  const quiet = !!p && p.postsWeek + p.winsWeek + p.membersWeek === 0;
  return (
    <View style={{ borderRadius: 28, backgroundColor: sig.violet, padding: 20, gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p?.online ? sig.openToWork : sig.onVioletSub }} />
        <MonoLabel color={sig.onVioletSub}>This week on Shipyard</MonoLabel>
      </View>
      {p ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24 }}>
          {stats.map(([label, n]) => (
            <View key={label} style={{ minWidth: 92 }}>
              <Text style={{ fontSize: 36, lineHeight: 40, letterSpacing: -1.5, color: '#FFFFFF', ...weight(300) }}>{fmtCount(n)}</Text>
              <MonoLabel color={sig.onVioletSub} style={{ fontSize: 10 }}>
                {label}
              </MonoLabel>
            </View>
          ))}
        </View>
      ) : (
        <View style={{ height: 54 }} />
      )}
      <Text style={{ fontSize: 17, lineHeight: 23, color: '#FFFFFF', ...weight(400) }}>
        {quiet ? 'Shipyard is brand new. The first builders here set the tone: post, help, and share your wins.' : 'Devs helping devs get hired. Jump into a Harbor, follow builders like you, cheer a win.'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(
          [
            ['Find people', Users, '/explore/people'],
            ['Trending', TrendingUp, '/explore/trending'],
            ['Share a win', PartyPopper, '/wins?compose=1'],
          ] as const
        ).map(([label, icon, href], i) => (
          <PressableScale
            key={label}
            onPress={() => {
              haptic('tap');
              router.push(href as never);
            }}
            accessibilityRole="button"
            style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: i ? 'rgba(255,255,255,0.16)' : '#FFFFFF' }}
          >
            <Icon as={icon} size={15} color={i ? '#FFFFFF' : sig.violet} />
            <Text style={[type.buttonSmall, { color: i ? '#FFFFFF' : sig.violet }]}>{label}</Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

/** The most used #tags this week. Hidden until there are some. */
function TrendingTags() {
  const { mode } = useStore();
  const [tags, setTags] = useState<{ tag: string; posts: number }[]>([]);
  useEffect(() => {
    if (mode !== 'cloud') return;
    let live = true;
    trendingHashtags(7, 12)
      .then((t) => live && setTags(t ?? []))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mode]);
  if (!tags.length) return null;
  return (
    <View>
      <SectionHead label="Trending tags" title="What people are posting about" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {tags.map((t) => (
          <Pressable
            key={t.tag}
            onPress={() => openTag(t.tag)}
            accessibilityRole="link"
            accessibilityLabel={`#${t.tag}, ${t.posts} posts`}
            style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}
          >
            <Text style={[type.footnote, weight(600), { color: c.ac }]}>#{t.tag}</Text>
            <Text style={[type.caption, { color: c.sub }]}>{t.posts}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function YourThreads() {
  const { state } = useStore();
  const [now] = useState(() => Date.now());
  const mine = state.threads.filter((t) => t.joined).sort((a, b) => b.memberCount - a.memberCount);
  return (
    <View>
      <SectionHead label="Your Harbors" title={mine.length ? `${mine.length} joined` : 'Nothing joined yet'} />
      {mine.length ? (
        <View style={{ borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 14, paddingVertical: 4 }}>
          {mine.slice(0, 8).map((t) => {
            const week = state.posts.filter((p) => p.threadId === t.id && now - p.createdAt < 7 * 86_400_000).length;
            return (
              <Pressable key={t.id} onPress={() => router.push(`/thread/${t.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, opacity: pressed ? 0.7 : 1 })}>
                <Tile seed={t.id} title={t.name} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.footnote, weight(500), { color: c.tx }]} numberOfLines={1}>
                    t/{t.name}
                  </Text>
                  <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
                    {fmtCount(t.memberCount)} members · {week ? `${week} posts this week` : 'quiet this week'}
                  </Text>
                </View>
                {!week ? (
                  <Pressable onPress={() => router.push(`/compose?thread=${t.id}`)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Post in t/${t.name}`}>
                    <Text style={[type.caption, weight(500), { color: c.ac }]}>Be the first</Text>
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : (
        <SoftEmpty icon={Compass} title="Join a Harbor or two" body="Harbors are where your stack, your city and your job hunt meet. Pick from trending or the categories." />
      )}
    </View>
  );
}

function DiscoverByCategory({ data, cols }: { data: ExploreData | null; cols: number }) {
  const { state, mode } = useStore();
  const [cat, setCat] = useState<ThreadCategory | 'all'>('all');
  const all = (data?.threads ?? []).filter((t) => !(state.threads.find((x) => x.id === t.id)?.joined ?? t.joined));
  const list = cat === 'all' ? all : all.filter((t) => t.category === cat);
  const counts = new Map<string, number>();
  for (const t of data?.threads ?? []) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  const label = CATEGORIES.find((k) => k.id === cat)?.label;
  return (
    <View>
      <SectionHead label="Discover Harbors" title="Browse by category" action="Create" onAction={() => router.push('/thread/new')} />
      {mode === 'cloud' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8 }}>
          <Chip label="All" selected={cat === 'all'} onPress={() => setCat('all')} />
          {CATEGORIES.map((k) => (
            <Chip key={k.id} label={counts.get(k.id) ? `${k.label} ${counts.get(k.id)}` : k.label} selected={cat === k.id} onPress={() => setCat(k.id)} />
          ))}
        </ScrollView>
      ) : null}
      {list.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {list.slice(0, cols > 1 ? 9 : 6).map((t) => (
            <View key={t.id} style={{ width: cols > 1 ? `${100 / Math.min(cols, 3) - 2}%` : '100%', flexGrow: 1 }}>
              <ThreadCard t={t} />
            </View>
          ))}
        </View>
      ) : (
        <SoftEmpty
          icon={Plus}
          title={cat === 'all' ? "You've joined every Harbor" : `No ${label} Harbors yet`}
          body={cat === 'all' ? 'Start a new one for a topic nobody covers yet.' : `Be the first: start a ${label} Harbor and invite people in.`}
          cta="Create"
          onPress={() => router.push('/thread/new')}
        />
      )}
    </View>
  );
}

export default function Explore() {
  const { state, mode } = useStore();
  const me = useMe();
  const wide = useWide();
  const cols = useExploreCols();
  const [q, setQ] = useState('');
  const hub = useFocusLoad(() => loadExploreHub(mode === 'cloud', state, me), mode);
  const data = hub.data;
  const unread = state.notifications.filter((n) => !n.read).length;
  const pad = wide ? 32 : 16;
  const gap = wide ? 34 : 28;

  const search = () => {
    const term = q.trim();
    haptic('tap');
    router.push(term ? `/search?q=${encodeURIComponent(term)}` : '/search');
  };
  const pair = (a: React.ReactNode, b: React.ReactNode) =>
    wide ? (
      <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 0 }}>{a}</View>
        <View style={{ flex: 1, minWidth: 0 }}>{b}</View>
      </View>
    ) : (
      <>
        {a}
        {b}
      </>
    );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={!wide}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={hub.loading && !!data} onRefresh={hub.refresh} tintColor={c.sub} />}
        contentContainerStyle={{ paddingHorizontal: pad, paddingTop: 18, paddingBottom: 56, gap }}
      >
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AccentTitle text="Explore the" accent="yard." size={30} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <Pressable onPress={() => router.push('/notifications')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ''}`}>
                <Icon as={Bell} size={23} color={c.tx} />
                {unread ? (
                  <View style={{ position: 'absolute', top: 5, right: 4, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: c.badge, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={[type.badge, { color: '#FFFFFF', fontSize: 10, lineHeight: 12 }]}>{unread > 99 ? '99+' : unread}</Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => router.push('/clips')}
                accessibilityRole="button"
                accessibilityLabel="Clips"
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon as={ClipsIcon} size={19} color={c.tx} />
              </Pressable>
              <Pressable
                onPress={() => router.push('/thread/new')}
                accessibilityRole="button"
                accessibilityLabel="Start a Harbor"
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon as={Plus} size={21} color={c.tx} />
              </Pressable>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 14, backgroundColor: c.s2, paddingHorizontal: 14 }}>
            <Icon as={Search} size={17} color={c.sub} />
            <TextInput
              value={q}
              onChangeText={setQ}
              onSubmitEditing={search}
              returnKeyType="search"
              placeholder="Search people, Harbors, posts, squads, opportunities"
              placeholderTextColor={c.sub}
              accessibilityLabel="Search Shipyard"
              style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0 }]}
            />
            {q.trim() ? (
              <Pressable onPress={search} hitSlop={8} accessibilityRole="button">
                <Text style={[type.footnote, weight(500), { color: c.ac }]}>Search</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <Pulse data={data} />
        {mode === 'demo' ? (
          <Text style={[type.caption, { color: c.sub, marginTop: -gap + 10 }]}>Demo mode: sample data. Classes, rising builders and live counts need an account.</Text>
        ) : null}

        <LiveClassesRow items={data ? data.classes : null} cols={cols} />
        {pair(<TrendingPostsRow items={data ? data.posts : null} limit={6} />, <RisingBuildersRow items={data ? data.risers : null} limit={6} />)}
        <TrendingTags />
        <TrendingThreadsRow items={data ? data.threads.slice(0, cols > 2 ? 6 : 4) : null} limit={6} cols={cols} />
        {wide ? (
          <View style={{ flexDirection: 'row', gap: 24, alignItems: 'flex-start' }}>
            <View style={{ width: cols > 2 ? '32%' : '40%' }}>
              <YourThreads />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <DiscoverByCategory data={data} cols={cols > 2 ? 2 : 1} />
            </View>
          </View>
        ) : (
          <>
            <YourThreads />
            <DiscoverByCategory data={data} cols={1} />
          </>
        )}
        <PeopleToFollowRow items={data ? data.people : null} limit={cols > 2 ? 9 : 8} cols={cols} />
        <GotHiredStrip cols={cols} limit={cols > 2 ? 6 : 8} />
        <OpenSquadsRow items={data ? data.squads : null} cols={cols} />
      </ScrollView>
    </SafeAreaView>
  );
}
