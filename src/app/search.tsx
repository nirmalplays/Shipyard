// Unified search: people, Threads, posts, squads and opportunities. Signed in, it runs on the server
// (explore_search: people who turned off "appear in search", blocked members and banned accounts never show).
import { router, useLocalSearchParams } from 'expo-router';
import { Briefcase, ChevronLeft, Search as SearchIcon, Users } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonRow, SoftEmpty } from '../components/ExploreCards';
import { fmtCount, RankDot } from '../components/PostCard';
import { Avatar, Chip, Icon, MonoLabel, Tile, timeAgo } from '../components/ui';
import { localPeople, searchAll, type SearchResults } from '../data/explore';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';

type Scope = 'all' | 'people' | 'threads' | 'posts' | 'squads' | 'opportunities';
const SCOPES: { id: Scope; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'people', label: 'People' },
  { id: 'threads', label: 'Threads' },
  { id: 'posts', label: 'Posts' },
  { id: 'squads', label: 'Squads' },
  { id: 'opportunities', label: 'Opportunities' },
];

function ResultRow({ onPress, left, title, sub, right }: { onPress: () => void; left: React.ReactNode; title: string; sub: string; right?: React.ReactNode }) {
  return (
    <Pressable
      onPress={() => {
        haptic('tick');
        onPress();
      }}
      accessibilityRole="link"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, opacity: pressed ? 0.7 : 1 })}
    >
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.body, weight(500), { color: c.tx }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {right}
    </Pressable>
  );
}

const EMPTY: SearchResults = { people: [], threads: [], posts: [], squads: [], opportunities: [] };

export default function Search() {
  const params = useLocalSearchParams<{ q?: string; people?: string }>();
  const { state, mode, actions } = useStore();
  const me = useMe();
  const [q, setQ] = useState(params.q ?? '');
  const [scope, setScope] = useState<Scope>(params.people ? 'people' : 'all');
  const [remote, setRemote] = useState<{ term: string; res: SearchResults } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const term = q.trim();
  const cloud = mode === 'cloud';

  // Server search, debounced; results are tagged with the term they answer so stale responses are ignored.
  useEffect(() => {
    if (!cloud || term.length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      searchAll(term, 12)
        .then((res) => {
          if (!live) return;
          setRemote({ term, res });
          setError(null);
        })
        .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [cloud, term]);

  const local = useMemo<SearchResults>(() => {
    if (cloud || term.length < 2) return EMPTY;
    const has = (...f: (string | undefined)[]) => f.some((x) => x?.toLowerCase().includes(term.toLowerCase()));
    return {
      people: localPeople(state, me, { q: term, suggest: false, limit: 12 }),
      threads: state.threads.filter((t) => has(t.name, t.description)).map((t) => ({ id: t.id, slug: t.slug, name: t.name, description: t.description, category: 'general', memberCount: t.memberCount })),
      posts: state.posts
        .filter((p) => !state.blocked.includes(p.authorId) && has(p.title, p.body))
        .slice(0, 12)
        .map((p) => ({ id: p.id, title: p.title ?? null, body: p.body, score: p.score ?? 0, authorId: p.authorId, threadId: p.threadId ?? null, createdAt: p.createdAt, comments: p.comments.length })),
      squads: state.squads
        .filter((s) => has(s.name, s.description, s.ideaType, ...s.stack, ...s.openings.map((o) => o.role)))
        .map((s) => ({ id: s.id, name: s.name, ideaType: s.ideaType, status: s.status, roles: s.openings.filter((o) => o.status === 'open').map((o) => o.role) })),
      opportunities: [],
    };
  }, [cloud, term, state, me]);

  const res = cloud ? (remote && remote.term === term ? remote.res : EMPTY) : local;
  const searching = cloud && term.length >= 2 && (!remote || remote.term !== term) && !error;
  const groups = term.length >= 2
    ? state.conversations.filter((cv) => ['open', 'batch', 'stack', 'college'].includes(cv.kind) && `${cv.title} ${cv.description}`.toLowerCase().includes(term.toLowerCase()))
    : [];
  const show = (s: Scope) => scope === 'all' || scope === s;
  const total = res.people.length + res.threads.length + res.posts.length + res.squads.length + res.opportunities.length + groups.length;
  const cap = scope === 'all' ? 5 : 50;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 8, width: '100%', maxWidth: 1040, alignSelf: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 12 }}>
          <Icon as={SearchIcon} size={16} color={c.sub} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder={params.people ? 'Search people to message' : 'People, Threads, posts, squads, opportunities'}
            placeholderTextColor={c.sub}
            accessibilityLabel="Search"
            returnKeyType="search"
            style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0 }]}
          />
          {searching ? <ActivityIndicator size="small" color={c.sub} /> : null}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 6, width: '100%', maxWidth: 1040, alignSelf: 'center' }}>
        {SCOPES.map((s) => (
          <Chip key={s.id} label={s.label} selected={scope === s.id} onPress={() => setScope(s.id)} />
        ))}
      </ScrollView>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, width: '100%', maxWidth: 1040, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        {term.length < 2 ? (
          <View style={{ gap: 16, paddingTop: 12 }}>
            {me.stack.length || me.city || me.college ? (
              <View style={{ gap: 10 }}>
                <MonoLabel>From your profile</MonoLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[...me.stack.slice(0, 4), me.city, me.college].filter(Boolean).map((s) => (
                    <Chip key={s} label={s} onPress={() => setQ(s)} />
                  ))}
                </View>
              </View>
            ) : null}
            <SoftEmpty icon={Users} title="Browse everyone" body="Filter builders by stack, city, college, goal, open to work or mentors." cta="People" onPress={() => router.push('/explore/people')} />
          </View>
        ) : error ? (
          <SoftEmpty icon={SearchIcon} title="Search didn't go through" body={error} />
        ) : !searching && total === 0 ? (
          <View style={{ paddingTop: 12 }}>
            <SoftEmpty icon={SearchIcon} title={`No results for "${term}"`} body="Try a skill, a city or a Thread name. Or start the Thread yourself." cta="New Thread" onPress={() => router.push('/thread/new')} />
          </View>
        ) : null}

        {show('people') && res.people.length ? <MonoLabel style={{ marginTop: 16, marginBottom: 4 }}>People</MonoLabel> : null}
        {show('people') && res.people.slice(0, cap).map((p) => (params.people ? (
          <ResultRow key={p.id} onPress={() => router.push(`/profile/${p.id}`)} left={<Avatar name={p.name} userId={p.id} size={44} />} title={p.name} sub={`@${p.username} · ${p.role || p.stack.slice(0, 2).join(', ')}`} right={<RankDot rep={p.rep} />} />
        ) : (
          <PersonRow key={p.id} p={p} />
        )))}

        {show('threads') && res.threads.length ? <MonoLabel style={{ marginTop: 16, marginBottom: 4 }}>Threads</MonoLabel> : null}
        {show('threads') &&
          res.threads.slice(0, cap).map((t) => {
            const joined = state.threads.find((x) => x.id === t.id)?.joined;
            return (
              <ResultRow
                key={t.id}
                onPress={() => router.push(`/thread/${t.id}`)}
                left={<Tile seed={t.id} title={t.name} size={44} />}
                title={`t/${t.name}`}
                sub={`${fmtCount(t.memberCount)} members${t.description ? ` · ${t.description}` : ''}`}
                right={
                  joined ? (
                    <Text style={[type.caption, { color: c.sub }]}>Joined</Text>
                  ) : (
                    <Chip label="Join" onPress={() => actions.joinThread(t.id)} />
                  )
                }
              />
            );
          })}

        {show('posts') && res.posts.length ? <MonoLabel style={{ marginTop: 16, marginBottom: 4 }}>Posts</MonoLabel> : null}
        {show('posts') &&
          res.posts.slice(0, cap).map((p) => {
            const a = p.authorId ? state.users[p.authorId] : undefined;
            return (
              <ResultRow
                key={p.id}
                onPress={() => router.push(`/post/${p.id}`)}
                left={<Avatar name={a?.name ?? 'Anonymous'} userId={p.authorId ?? undefined} size={44} />}
                title={p.title || p.body}
                sub={`${a ? a.username : 'Anonymous'} · ${fmtCount(p.score)} votes · ${p.comments} comments · ${timeAgo(p.createdAt)}`}
              />
            );
          })}

        {show('squads') && res.squads.length ? <MonoLabel style={{ marginTop: 16, marginBottom: 4 }}>Squads and open roles</MonoLabel> : null}
        {show('squads') &&
          res.squads.slice(0, cap).map((s) => (
            <ResultRow key={s.id} onPress={() => router.push(`/squad/${s.id}`)} left={<Tile seed={s.id} title={s.name} size={44} />} title={s.name} sub={`${s.roles.join(', ') || 'No open roles'} · ${s.ideaType}`} />
          ))}

        {show('opportunities') && res.opportunities.length ? <MonoLabel style={{ marginTop: 16, marginBottom: 4 }}>Opportunities</MonoLabel> : null}
        {show('opportunities') &&
          res.opportunities.slice(0, cap).map((o) => (
            <ResultRow
              key={o.id}
              onPress={() => router.push(`/opportunities/${o.id}` as never)}
              left={
                <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon as={Briefcase} size={20} color={c.tx} />
                </View>
              }
              title={o.title}
              sub={o.sub || 'Opportunity'}
            />
          ))}

        {scope === 'all' && groups.length ? <MonoLabel style={{ marginTop: 16, marginBottom: 4 }}>Groups</MonoLabel> : null}
        {scope === 'all' &&
          groups.slice(0, cap).map((cv) => (
            <ResultRow key={cv.id} onPress={() => router.push(`/chat/${cv.id}`)} left={<Tile seed={cv.id} title={cv.title} size={44} />} title={cv.title} sub={`${cv.memberIds.length} members`} />
          ))}
        {scope === 'all' && res.people.length > cap ? <Chip label={`All ${res.people.length} people`} onPress={() => setScope('people')} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
