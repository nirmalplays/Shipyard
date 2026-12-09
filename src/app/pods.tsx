// Discover Pods: recommendations first (why each one fits you), then every public Pod with search and categories,
// then every topic so you can start or join a Pod on anything. Ranking lives in recommend_pods() (0040).
import { router, useFocusEffect } from 'expo-router';
import { ChevronLeft, GraduationCap, Search, Sparkles, Users } from 'lucide-react-native';
import { ClipsIcon } from '../components/ClipsIcon';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { HRow } from '../components/HRow';
import { Avatar, Button, Empty, Icon, MonoLabel, useWide } from '../components/ui';
import { joinLearning, whenLabel } from '../data/learning';
import { lookFor, PodDiscovery, PodPick, recommendPods, TopicPick } from '../data/pods';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, mono, serifItalic, type, weight } from '../theme/tokens';

export default function Pods() {
  const { mode, state, showToast } = useStore();
  const wide = useWide();
  const [data, setData] = useState<PodDiscovery | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await recommendPods());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (mode === 'cloud') load();
    }, [mode, load]),
  );

  const join = async (key: string, opts: { podId?: string; topic?: string }) => {
    setBusy(key);
    try {
      const r = await joinLearning(opts);
      haptic('success');
      if (r.status === 'waitlisted') showToast(`You're on the waitlist. We'll open a Pod when ${r.waiting ?? 'a few'} more people want it.`);
      else if (r.pod_id) router.push(`/learning/${r.pod_id}`);
      load();
    } catch (e) {
      haptic('error');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const pods = useMemo(() => data?.pods ?? [], [data]);
  const forYou = pods.filter((p) => !p.mine && !p.full).slice(0, 8);
  const mine = pods.filter((p) => p.mine);
  const cats = useMemo(() => ['All', ...Array.from(new Set((data?.topics ?? []).map((t) => t.category)))], [data]);
  const term = q.trim().toLowerCase();
  const match = (name: string, category: string | null) => (cat === 'All' || category === cat) && (!term || name.toLowerCase().includes(term) || (category ?? '').toLowerCase().includes(term));
  const allPods = pods.filter((p) => match(p.title ?? p.topic_name ?? p.topic, p.category));
  const topics = (data?.topics ?? []).filter((t) => match(t.name, t.category));
  const name = (id: string) => state?.users[id]?.name ?? 'Member';
  const pad = wide ? 32 : 16;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 60 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.sub} />}
      >
        <View style={{ paddingHorizontal: pad, flexDirection: 'row', alignItems: 'center', paddingTop: 8 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/learn'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: pad }}>
          <MonoLabel>Pods · {pods.length} open · {(data?.topics ?? []).length} topics</MonoLabel>
          <Text style={[{ fontSize: 34, letterSpacing: -1, color: c.tx, marginTop: 4 }, weight(500)]}>
            Find your <Text style={[serifItalic, { color: c.ac }]}>people.</Text>
          </Text>
          <Text style={[type.callout, { color: c.sub, marginTop: 6 }]}>Small groups that learn one thing together: a chat, live classes and a mentor. Picked for you from your stack, your weak spots, who you know and your college.</Text>
          <Pressable onPress={() => router.push('/study-buddy')} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, alignSelf: 'flex-start' }}>
            <Icon as={Sparkles} size={15} color={c.ac} />
            <Text style={[type.callout, weight(500), { color: c.ac }]}>Rather study 1:1? Find a study buddy</Text>
          </Pressable>
          <Pressable onPress={() => router.push('/clips')} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, alignSelf: 'flex-start' }}>
            <Icon as={ClipsIcon} size={15} color={c.ac} />
            <Text style={[type.callout, weight(500), { color: c.ac }]}>Watch Clips from builders</Text>
          </Pressable>
        </View>

        {mode !== 'cloud' ? (
          <View style={{ paddingHorizontal: pad, marginTop: 20 }}>
            <Empty title="Pods need an account" body="Sign up to join Pods with people learning what you're learning." />
          </View>
        ) : error ? (
          <View style={{ paddingHorizontal: pad, marginTop: 20 }}>
            <Empty title="Couldn't load Pods" body={error} />
          </View>
        ) : !data ? (
          <ActivityIndicator color={c.sub} style={{ marginTop: 40 }} />
        ) : (
          <>
            {!data.has_college ? (
              <Pressable onPress={() => router.push('/edit-profile')} style={{ marginHorizontal: pad, marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 1, borderColor: c.ac + '55' }} accessibilityRole="button">
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.ac + '22', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon as={GraduationCap} size={20} color={c.ac} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[type.callout, weight(600), { color: c.tx }]}>Add your college</Text>
                  <Text style={[type.caption, { color: c.sub }]}>See Pods your classmates are in, and your campus ambassador.</Text>
                </View>
                <Text style={[type.footnote, weight(600), { color: c.ac }]}>Add</Text>
              </Pressable>
            ) : null}

            {/* For you */}
            {forYou.length ? (
              <>
                <View style={{ paddingHorizontal: pad, marginTop: 24, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon as={Sparkles} size={14} color={c.ac} />
                  <MonoLabel>For you</MonoLabel>
                </View>
                <HRow arrowTop={10} contentContainerStyle={{ paddingHorizontal: pad, gap: 12, paddingTop: 10 }} snapToInterval={Platform.OS === 'web' ? undefined : 292} decelerationRate="fast">
                  {forYou.map((p, i) => (
                    <PodHero key={p.pod_id} p={p} first={i === 0} busy={busy === p.pod_id} onJoin={() => join(p.pod_id, { podId: p.pod_id })} onOpen={() => router.push(`/learning/${p.pod_id}`)} name={name} />
                  ))}
                </HRow>
              </>
            ) : null}

            {mine.length ? (
              <View style={{ paddingHorizontal: pad, marginTop: 24, gap: 8 }}>
                <MonoLabel>Your Pods</MonoLabel>
                {mine.map((p) => (
                  <PodRow key={p.pod_id} p={p} busy={false} onJoin={() => {}} onOpen={() => router.push(`/learning/${p.pod_id}`)} />
                ))}
              </View>
            ) : null}

            {/* Search + categories */}
            <View style={{ paddingHorizontal: pad, marginTop: 26 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 14, backgroundColor: c.s1, paddingHorizontal: 12, borderWidth: 0.5, borderColor: c.bd }}>
                <Icon as={Search} size={16} color={c.sub} />
                <TextInput value={q} onChangeText={setQ} placeholder="Search Pods and topics: React, DSA, system design..." placeholderTextColor={c.faint} style={[type.callout, { flex: 1, color: c.tx }]} autoCapitalize="none" />
              </View>
            </View>
            <HRow contentContainerStyle={{ paddingHorizontal: pad, gap: 8, paddingVertical: 12 }}>
              {cats.map((k) => {
                const on = k === cat;
                const look = lookFor(k);
                return (
                  <Pressable key={k} onPress={() => { haptic('tick'); setCat(k); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: on ? (k === 'All' ? c.tx : look.a) : c.s1, borderWidth: 0.5, borderColor: on ? 'transparent' : c.bd }}>
                    <Text style={[type.footnote, weight(on ? 600 : 400), { color: on ? (k === 'All' ? c.bg : '#FFFFFF') : c.tx }]}>{k}</Text>
                  </Pressable>
                );
              })}
            </HRow>

            <View style={{ paddingHorizontal: pad, gap: 8 }}>
              <MonoLabel>All Pods · {allPods.length}</MonoLabel>
              {allPods.length ? (
                allPods.map((p) => <PodRow key={p.pod_id} p={p} busy={busy === p.pod_id} onJoin={() => join(p.pod_id, { podId: p.pod_id })} onOpen={() => router.push(`/learning/${p.pod_id}`)} />)
              ) : (
                <Text style={[type.footnote, { color: c.sub }]}>No Pod matches yet. Start one from a topic below.</Text>
              )}
            </View>

            <View style={{ paddingHorizontal: pad, marginTop: 26, gap: 10 }}>
              <MonoLabel>Start or join by topic · {topics.length}</MonoLabel>
              <Text style={[type.footnote, { color: c.sub }]}>Tap a topic: you get a seat in a Pod with room, or we open a new one when enough people want it.</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {topics.map((t) => (
                  <TopicTile key={t.topic} t={t} busy={busy === 't' + t.topic} onPress={() => join('t' + t.topic, { topic: t.topic })} width={wide ? 200 : undefined} />
                ))}
              </View>
              <Pressable onPress={() => router.push('/learn')} style={{ marginTop: 6 }}>
                <Text style={[type.footnote, { color: c.ac }]}>Have a private Pod code? Join it on Learn →</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Bg({ a, b, w, h, seed }: { a: string; b: string; w: number; h: number; seed: number }) {
  const id = `pg${seed}`;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2={w} y2={h} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={a} />
          <Stop offset="1" stopColor={b} />
        </LinearGradient>
      </Defs>
      <Rect width={w} height={h} fill={`url(#${id})`} />
      <Circle cx={w * 0.85} cy={h * 0.1} r={h * 0.55} fill="#FFFFFF" opacity={0.08} />
      <Circle cx={w * 0.95} cy={h * 0.25} r={h * 0.3} fill="#FFFFFF" opacity={0.07} />
      <Circle cx={w * 0.05} cy={h * 1.05} r={h * 0.4} fill="#000000" opacity={0.12} />
    </Svg>
  );
}

function Faces({ ids, size = 26, name }: { ids: string[]; size?: number; name: (id: string) => string }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {ids.slice(0, 5).map((id, i) => (
        <View key={id} style={{ marginLeft: i ? -size * 0.32 : 0, borderRadius: size, borderWidth: 2, borderColor: 'rgba(0,0,0,0.25)' }}>
          <Avatar userId={id} name={name(id)} size={size} />
        </View>
      ))}
    </View>
  );
}

function PodHero({ p, first, busy, onJoin, onOpen, name }: { p: PodPick; first: boolean; busy: boolean; onJoin: () => void; onOpen: () => void; name: (id: string) => string }) {
  const look = lookFor(p.category);
  const W = 280;
  const H = 230;
  const seed = p.pod_id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const friend = p.friends[0] ? name(p.friends[0]).split(' ')[0] : null;
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${p.topic_name} Pod ${p.letter}`} style={({ pressed }) => ({ width: W, height: H, borderRadius: 24, overflow: 'hidden', transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Bg a={look.a} b={look.b} w={W} h={H} seed={seed} />
      <View style={{ flex: 1, padding: 16, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.25)' }}>
            <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: '#FFFFFF' }}>{first ? 'TOP PICK' : look.short} · POD {p.letter}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.active ? '#4ADE80' : 'rgba(255,255,255,0.5)' }} />
            <Text style={[type.caption, weight(600), { color: '#FFFFFF' }]}>{p.active} active</Text>
          </View>
        </View>
        <View>
          <Text style={[{ fontSize: 24, lineHeight: 28, letterSpacing: -0.5, color: '#FFFFFF' }, weight(600)]} numberOfLines={2}>
            {p.title ?? p.topic_name ?? p.topic}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {(friend ? [`${friend}${p.friends.length > 1 ? ` +${p.friends.length - 1}` : ''} is here`, ...p.reasons.filter((r) => !/you know/.test(r))] : p.reasons).slice(0, 3).map((r) => (
              <View key={r} style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                <Text style={[type.caption, { color: '#FFFFFF' }]} numberOfLines={1}>
                  {r}
                </Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {p.members.length ? <Faces ids={p.members} name={name} /> : null}
            <Text style={[type.caption, { color: 'rgba(255,255,255,0.85)' }]}>
              {p.learners}/{p.max}
            </Text>
          </View>
          <Pressable onPress={onJoin} disabled={busy} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: '#FFFFFF', justifyContent: 'center' }}>
            {busy ? <ActivityIndicator color={look.b} /> : <Text style={[type.footnote, weight(600), { color: look.b }]}>Join</Text>}
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

function PodRow({ p, busy, onJoin, onOpen }: { p: PodPick; busy: boolean; onJoin: () => void; onOpen: () => void }) {
  const look = lookFor(p.category);
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: 0.5, borderColor: c.bd })}>
      <View style={{ width: 48, height: 48, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Bg a={look.a} b={look.b} w={48} h={48} seed={p.letter.charCodeAt(0)} />
        <Text style={{ fontFamily: mono, fontSize: 11, color: '#FFFFFF', ...weight(600) }}>{look.short}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.callout, weight(600), { color: c.tx }]} numberOfLines={1}>
          {p.title ?? p.topic_name ?? p.topic} <Text style={{ color: c.sub, ...weight(400) }}>· Pod {p.letter}</Text>
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <Icon as={Users} size={12} color={c.sub} />
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
            {p.learners} learner{p.learners === 1 ? '' : 's'} · {p.active} active{p.next_class ? ` · class ${whenLabel(new Date(p.next_class).getTime())}` : ''}
            {p.reasons[0] ? ` · ${p.reasons[0]}` : ''}
          </Text>
        </View>
      </View>
      {p.mine ? (
        <Text style={[type.footnote, weight(600), { color: c.ac }]}>Open</Text>
      ) : p.full ? (
        <Text style={[type.caption, { color: c.sub }]}>Full</Text>
      ) : (
        <Button title="Join" small variant="secondary" loading={busy} onPress={onJoin} />
      )}
    </Pressable>
  );
}

function TopicTile({ t, busy, onPress, width }: { t: TopicPick; busy: boolean; onPress: () => void; width?: number }) {
  const look = lookFor(t.category);
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={`${t.name}. ${t.learners} learners`}
      style={({ pressed }) => ({ width: width ?? '47.5%', padding: 12, borderRadius: 16, backgroundColor: pressed ? c.s2 : c.s1, borderWidth: t.weak ? 1.5 : 0.5, borderColor: t.weak ? look.a : c.bd, gap: 6 })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: look.a }} />
        <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1, color: c.sub }} numberOfLines={1}>
          {t.weak ? 'FOR YOUR WEAK SPOT' : t.category.toUpperCase()}
        </Text>
      </View>
      <Text style={[type.callout, weight(600), { color: c.tx }]} numberOfLines={2}>
        {t.name}
      </Text>
      <Text style={[type.caption, { color: c.sub }]}>{busy ? 'Joining…' : t.learners ? `${t.learners} learning · ${t.pods} Pod${t.pods === 1 ? '' : 's'}` : 'Be the first'}</Text>
    </Pressable>
  );
}
