// #tag: every post that uses a hashtag, newest first. Opened by tapping a #tag in any post or from Trending in Explore.
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Hash } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PostCard } from '../../components/PostCard';
import { Empty, Icon } from '../../components/ui';
import { fetchTagPosts } from '../../data/cloud';
import { useStore } from '../../data/store';
import type { Post } from '../../data/types';
import { c, type, weight } from '../../theme/tokens';

export default function TagScreen() {
  const { tag: raw } = useLocalSearchParams<{ tag: string }>();
  const tag = String(raw ?? '').replace(/^#/, '').toLowerCase();
  const { state, mode } = useStore();
  const [fetched, setFetched] = useState<Post[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cloud = mode === 'cloud' && !!state.meId;
  // Demo mode: search what's already loaded.
  const local = useMemo(() => {
    if (cloud) return null;
    const re = new RegExp(`(^|[^A-Za-z0-9_&#])#${tag}(?![A-Za-z0-9_])`, 'i');
    return state.posts.filter((p) => re.test(`${p.title ?? ''} ${p.body}`));
  }, [cloud, tag, state.posts]);
  const posts = local ?? fetched;

  useEffect(() => {
    if (!cloud || !state.meId) return;
    let live = true;
    fetchTagPosts(tag, state.meId)
      .then((p) => live && setFetched(p))
      .catch((e) => live && setErr(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [tag, cloud, state.meId]);

  // Keep votes / saves / new comments in sync with the store copy when it has the post.
  const merged = (posts ?? []).filter((p) => !state.blocked.includes(p.authorId)).map((p) => state.posts.find((x) => x.id === p.id) ?? p);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, height: 52 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 40, height: 40, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ArrowLeft} size={22} color={c.tx} />
        </Pressable>
        <Icon as={Hash} size={20} color={c.ac} />
        <Text style={[type.headline, weight(600), { color: c.tx, flex: 1 }]} numberOfLines={1}>
          {tag}
        </Text>
        {posts ? <Text style={[type.footnote, { color: c.sub }]}>{merged.length} {merged.length === 1 ? 'post' : 'posts'}</Text> : null}
      </View>
      {!posts && !err ? <ActivityIndicator color={c.sub} style={{ marginTop: 40 }} /> : null}
      {err ? <Text style={[type.callout, { color: c.sub, padding: 16 }]}>{err}</Text> : null}
      {posts ? (
        <FlatList
          data={merged}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => <PostCard post={item} />}
          contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: 680, alignSelf: 'center' }}
          ListEmptyComponent={<Empty title={`No posts with #${tag} yet`} body="Add it to a post to start the conversation." />}
        />
      ) : null}
    </SafeAreaView>
  );
}
