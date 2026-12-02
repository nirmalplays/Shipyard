// Thread page (docs/design/screens/Feed.dc.html): violet banner, tile, Join, Hot / New / Top / Wiki,
// pinned post, posts with a vote column.
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, PenLine, Search, Shield } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fmtCount, PostCard } from '../../components/PostCard';
import { RightRail } from '../../components/RightRail';
import { Button, Chip, Empty, Icon, MonoLabel, PressableScale, Tile, useWide } from '../../components/ui';
import { sortPosts } from '../../data/feed';
import { threadOnlineCount } from '../../data/moderation';
import { useMe, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, sig, type, weight } from '../../theme/tokens';

const SORTS = ['Hot', 'New', 'Top', 'Wiki'] as const;

export default function ThreadPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, mode, actions } = useStore();
  const me = useMe();
  const wide = useWide();
  const thread = state.threads.find((t) => t.id === id || t.slug.toLowerCase() === String(id).toLowerCase());
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Hot');
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const [now] = useState(() => Date.now());
  // Real count (B-15): members seen in the last 5 minutes who show their online status. Cloud only.
  const [online, setOnline] = useState<number | null>(null);
  const threadId = thread?.id;
  useEffect(() => {
    if (mode !== 'cloud' || !threadId) return;
    let alive = true;
    const load = () =>
      threadOnlineCount(threadId)
        .then((n) => alive && setOnline(n))
        .catch(() => {});
    load();
    const timer = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [mode, threadId]);
  const canMod = mode === 'cloud' && !!thread && (thread.myRole === 'owner' || thread.myRole === 'mod' || !!me?.isAdmin || !!me?.isPoolMod);

  const posts = useMemo(() => {
    if (!thread) return [];
    const list = state.posts.filter(
      (p) => p.threadId === thread.id && !state.blocked.includes(p.authorId) && (!q || `${p.title} ${p.body}`.toLowerCase().includes(q.toLowerCase())),
    );
    return sortPosts(list, sort, now);
  }, [state.posts, state.blocked, thread, sort, q, now]);

  if (!thread) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Empty title="Thread not found" body="It may have been removed." />
        <Button title="All Threads" onPress={() => router.replace('/threads')} style={{ margin: 16 }} />
      </SafeAreaView>
    );
  }
  const creator = thread.createdBy ? state.users[thread.createdBy] : undefined;
  const pinned = posts.find((p) => p.pinned);

  const header = (
    <View>
      <View style={{ height: 120, backgroundColor: sig.violet }}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/threads'))}
          accessibilityLabel="Back"
          style={{ position: 'absolute', left: 12, top: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon as={ChevronLeft} size={20} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={() => setSearching((s) => !s)}
          accessibilityLabel="Search this thread"
          style={{ position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon as={Search} size={18} color="#FFFFFF" />
        </Pressable>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -30 }}>
          <View style={{ borderWidth: 4, borderColor: c.bg, borderRadius: 22 }}>
            <Tile seed={thread.id} title={thread.name} size={56} />
          </View>
          {thread.joined ? (
            <Button
              title={thread.myRole === 'owner' ? 'Owner' : 'Joined'}
              variant="secondary"
              small
              onPress={() => {
                if (thread.myRole !== 'owner') actions.leaveThread(thread.id);
              }}
            />
          ) : (
            <Button
              title="Join"
              small
              onPress={() => {
                haptic('success');
                actions.joinThread(thread.id);
              }}
            />
          )}
        </View>
        <Text style={{ fontSize: 22, letterSpacing: -0.6, color: c.tx, marginTop: 8, ...weight(500) }}>t/{thread.name}</Text>
        <Text style={[type.footnote, { color: c.sub, marginTop: 2 }]}>
          {thread.official ? <Text style={{ color: c.ac, ...weight(500) }}>Official · </Text> : null}
          {fmtCount(thread.memberCount)} members
          {online !== null ? (
            <Text>
              {' · '}
              <Text style={{ color: sig.openToWork }}>●</Text> {online} online
            </Text>
          ) : null}
          {creator ? ` · made by @${creator.username}` : ''}
        </Text>
        {canMod ? (
          <Pressable
            onPress={() => {
              haptic('tap');
              router.push(`/mod/thread/${thread.id}`);
            }}
            accessibilityRole="button"
            accessibilityLabel="Mod tools"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 12, height: 30, borderRadius: 15, borderWidth: 0.5, borderColor: c.bd }}
          >
            <Icon as={Shield} size={14} color={c.ac} />
            <Text style={[type.footnote, { color: c.ac }]}>Mod tools</Text>
          </Pressable>
        ) : null}
        <Text style={[type.callout, { color: c.tx, marginTop: 8 }]}>{thread.description}</Text>
      </View>
      {searching ? (
        <View style={{ marginHorizontal: 16, marginTop: 12, height: 38, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 12, justifyContent: 'center' }}>
          <TextInput
            autoFocus
            value={q}
            onChangeText={setQ}
            placeholder={`Search t/${thread.name}`}
            placeholderTextColor={c.sub}
            style={[type.body, { color: c.tx, paddingVertical: 0 }]}
          />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
        {SORTS.map((s) => (
          <Chip key={s} label={s} selected={sort === s} onPress={() => setSort(s)} />
        ))}
      </View>
      {pinned && sort !== 'Wiki' ? (
        <Pressable
          onPress={() => router.push(`/post/${pinned.id}`)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: c.bd }}
        >
          <MonoLabel color={c.ac}>Pinned</MonoLabel>
          <Text style={[type.callout, { color: c.tx, flex: 1 }]} numberOfLines={1}>
            {pinned.title ?? pinned.body}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, flexDirection: wide ? 'row' : 'column' }} edges={['top']}>
      <View style={{ flex: 1 }}>
        {sort === 'Wiki' ? (
          <FlatList
            data={[]}
            renderItem={() => null}
            ListHeaderComponent={
              <View>
                {header}
                <View style={{ padding: 16, gap: 10 }}>
                  <MonoLabel>Rules</MonoLabel>
                  <Text style={[type.body, { color: c.tx }]}>{thread.rules || 'Be kind. Stay on topic. No spam or self-promo without context.'}</Text>
                  <MonoLabel style={{ marginTop: 10 }}>About</MonoLabel>
                  <Text style={[type.body, { color: c.sub }]}>{thread.description}</Text>
                </View>
              </View>
            }
          />
        ) : (
          <FlatList
            data={posts.filter((p) => p !== pinned)}
            keyExtractor={(p) => p.id}
            ListHeaderComponent={header}
            renderItem={({ item }) => <PostCard post={item} column />}
            ListEmptyComponent={<Empty title="No posts yet" body={thread.joined ? 'Start the first conversation.' : 'Join to post here.'} />}
            contentContainerStyle={{ paddingBottom: 100 }}
          />
        )}
      </View>
      {thread.joined ? (
        <PressableScale
          onPress={() => {
            haptic('tap');
            router.push({ pathname: '/compose', params: { thread: thread.id } });
          }}
          accessibilityRole="button"
          accessibilityLabel={`Post in t/${thread.name}`}
          style={{ position: 'absolute', right: wide ? 318 : 18, bottom: 28, height: 50, paddingHorizontal: 20, borderRadius: 25, backgroundColor: c.tx, flexDirection: 'row', alignItems: 'center', gap: 8 }}
        >
          <Icon as={PenLine} size={18} color={c.bg} />
          <Text style={[type.button, { color: c.bg }]}>Post</Text>
        </PressableScale>
      ) : null}
      {wide ? <RightRail /> : null}
    </SafeAreaView>
  );
}
