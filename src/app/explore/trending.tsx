// Trending: posts ranked by votes, saves and comments (this week / this month) and Threads ranked by
// new members + posts this week. All counts come from trending_posts / trending_threads (0011_explore.sql).
import { router, useLocalSearchParams } from 'expo-router';
import { TrendingUp, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SoftEmpty, ThreadCard, TrendingPostItem } from '../../components/ExploreCards';
import { PostCard } from '../../components/PostCard';
import { AccentTitle, Chip, Header, MonoLabel, useWide } from '../../components/ui';
import { CATEGORIES, loadTrendingPosts, loadTrendingThreads, localThreads, localTrendingPosts, useFocusLoad } from '../../data/explore';
import { useStore } from '../../data/store';
import { c, type } from '../../theme/tokens';

export default function Trending() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const { state, mode } = useStore();
  const wide = useWide();
  const [tab, setTab] = useState<'posts' | 'threads'>(params.tab === 'threads' ? 'threads' : 'posts');
  const [days, setDays] = useState<7 | 30>(7);
  const [cat, setCat] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const cloud = mode === 'cloud';
  const posts = useFocusLoad(() => (cloud ? loadTrendingPosts(days, 50) : Promise.resolve(localTrendingPosts(state, now, days))), `${mode}:${days}`);
  const threads = useFocusLoad(() => (cloud ? loadTrendingThreads(100, cat ?? undefined) : Promise.resolve(localThreads(state, now))), `${mode}:${cat}`);
  const pList = posts.data ?? [];
  const tList = threads.data ?? [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 48 }}>
        <Header title="" back />
        <AccentTitle text="What's" accent="trending." />
        <Text style={[type.callout, { color: c.sub, marginTop: 6 }]}>
          {tab === 'posts' ? 'Ranked by upvotes, saves and comments.' : 'Ranked by new members and posts this week.'}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
          <Chip label="Posts" selected={tab === 'posts'} onPress={() => setTab('posts')} />
          <Chip label="Threads" selected={tab === 'threads'} onPress={() => setTab('threads')} />
          <View style={{ width: 1, backgroundColor: c.bd, marginHorizontal: 4 }} />
          {tab === 'posts' ? (
            <>
              <Chip label="This week" selected={days === 7} onPress={() => setDays(7)} />
              <Chip label="This month" selected={days === 30} onPress={() => setDays(30)} />
            </>
          ) : (
            <>
              <Chip label="All" selected={!cat} onPress={() => setCat(null)} />
              {cloud
                ? CATEGORIES.map((k) => <Chip key={k.id} label={k.label} selected={cat === k.id} onPress={() => setCat(k.id)} />)
                : null}
            </>
          )}
        </View>

        {tab === 'posts' ? (
          <View style={{ marginTop: 18 }}>
            {pList.length ? (
              wide ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
                  {pList.map((p, i) => {
                    const full = state.posts.find((x) => x.id === p.id);
                    return (
                      <View key={p.id} style={{ flexBasis: '48%', flexGrow: 1, borderRadius: 20, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, overflow: 'hidden' }}>
                        <MonoLabel style={{ paddingHorizontal: 14, paddingTop: 12 }}>#{i + 1} · {p.comments} comments this {days === 7 ? 'week' : 'month'}</MonoLabel>
                        {full ? <PostCard post={full} /> : <View style={{ paddingHorizontal: 14 }}><TrendingPostItem p={p} rank={i + 1} /></View>}
                      </View>
                    );
                  })}
                </View>
              ) : (
                <View style={{ borderRadius: 20, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 14, paddingVertical: 4 }}>
                  {pList.map((p, i) => (
                    <TrendingPostItem key={p.id} p={p} rank={i + 1} />
                  ))}
                </View>
              )
            ) : posts.loading ? null : (
              <SoftEmpty
                icon={TrendingUp}
                title={`Nothing posted this ${days === 7 ? 'week' : 'month'} yet`}
                body="Ask a question, share a ship log or post a win. The first posts set the tone."
                cta="Post"
                onPress={() => router.push('/compose')}
              />
            )}
          </View>
        ) : (
          <View style={{ marginTop: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {tList.map((t) => (
              <View key={t.id} style={{ width: wide ? '32%' : '100%', flexGrow: 1 }}>
                <ThreadCard t={t} />
              </View>
            ))}
            {!tList.length && !threads.loading ? (
              <View style={{ width: '100%' }}>
                <SoftEmpty
                  icon={Users}
                  title={cat ? `No ${CATEGORIES.find((k) => k.id === cat)?.label ?? ''} Threads yet` : 'No Threads yet'}
                  body="Start the one you wish existed."
                  cta="Create"
                  onPress={() => router.push('/thread/new')}
                />
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
