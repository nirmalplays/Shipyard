// People directory: everyone who appears in search, ranked by how much you have in common, with filters
// (stack, city, college, goal, open to work, mentors) and Follow / Add friend on every card.
import { router } from 'expo-router';
import { Search, Users } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonRow, PersonTile, SoftEmpty } from '../../components/ExploreCards';
import { AccentTitle, Button, Chip, Header, Icon, MonoLabel, useWide } from '../../components/ui';
import { loadPeople, localPeople, type PeopleFilters, type PersonCard } from '../../data/explore';
import { useMe, useStore } from '../../data/store';
import { c, type } from '../../theme/tokens';

const PAGE = 30;
const STACKS = ['React', 'Node.js', 'Python', 'Java', 'Flutter', 'Kotlin', 'Go', 'DevOps', 'ML', 'UI/UX'];
const GOALS: { id: string; label: string }[] = [
  { id: 'job', label: 'Job' },
  { id: 'internship', label: 'Internship' },
  { id: 'freelance', label: 'Freelance' },
  { id: 'learning', label: 'Learning' },
];

export default function People() {
  const { state, mode } = useStore();
  const me = useMe();
  const wide = useWide();
  const [q, setQ] = useState('');
  const [f, setF] = useState<PeopleFilters>({});
  const [rows, setRows] = useState<{ key: string; list: PersonCard[]; more: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify({ q: q.trim(), ...f });
  const stacks = [...new Set([...me.stack, ...STACKS])].slice(0, 12);

  useEffect(() => {
    let live = true;
    const args: PeopleFilters = { ...f, q: q.trim() || undefined, suggest: false, limit: PAGE, offset: page * PAGE };
    const t = setTimeout(() => {
      const p = mode === 'cloud' ? loadPeople(args) : Promise.resolve(localPeople(state, me, args));
      p.then((list) => {
        if (!live) return;
        setError(null);
        setRows((cur) => ({ key, list: page && cur?.key === key ? [...cur.list, ...list] : list, more: list.length === PAGE }));
      }).catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // state/me are read for demo mode only; reloading on every store change would thrash the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page, mode]);

  const set = (patch: PeopleFilters) => {
    setPage(0);
    setF((cur) => ({ ...cur, ...patch }));
  };
  const list = rows?.key === key ? rows.list : [];
  const loading = !error && rows?.key !== key;
  const active = Object.values(f).some(Boolean) || !!q.trim();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 48 }}>
        <Header title="" back />
        <AccentTitle text="Find your" accent="people." />
        <Text style={[type.callout, { color: c.sub, marginTop: 6 }]}>Builders, job hunters and mentors. Ranked by what you have in common.</Text>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 42, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 12, marginTop: 16 }}>
          <Icon as={Search} size={16} color={c.sub} />
          <TextInput
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(0);
            }}
            placeholder="Name, handle, role, stack or city"
            placeholderTextColor={c.sub}
            accessibilityLabel="Search people"
            style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0 }]}
          />
          {loading ? <ActivityIndicator size="small" color={c.sub} /> : null}
        </View>

        <View style={{ gap: 10, marginTop: 14 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Open to work" selected={!!f.open} onPress={() => set({ open: !f.open })} />
            <Chip label="Mentors" selected={!!f.mentors} onPress={() => set({ mentors: !f.mentors })} />
            {me.city ? <Chip label={`In ${me.city}`} selected={f.city === me.city} onPress={() => set({ city: f.city ? undefined : me.city })} /> : null}
            {me.college && me.showCollege !== false ? <Chip label={me.college} selected={f.college === me.college} onPress={() => set({ college: f.college ? undefined : me.college })} /> : null}
          </View>
          <MonoLabel>Stack</MonoLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {stacks.map((s) => (
              <Chip key={s} label={s} selected={f.stack === s} onPress={() => set({ stack: f.stack === s ? undefined : s })} />
            ))}
          </ScrollView>
          <MonoLabel>Goal</MonoLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {GOALS.map((g) => (
              <Chip key={g.id} label={g.label} selected={f.goal === g.id} onPress={() => set({ goal: f.goal === g.id ? undefined : g.id })} />
            ))}
            {active ? (
              <Chip
                label="Clear filters"
                onPress={() => {
                  setQ('');
                  setPage(0);
                  setF({});
                }}
              />
            ) : null}
          </View>
        </View>

        <MonoLabel style={{ marginTop: 22, marginBottom: 8 }}>{loading ? 'Searching' : `${list.length}${rows?.more ? '+' : ''} ${list.length === 1 ? 'person' : 'people'}`}</MonoLabel>
        {error ? <SoftEmpty icon={Users} title="Couldn't load people" body={error} /> : null}
        {wide ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {list.map((p) => (
              <View key={p.id} style={{ flexBasis: '31%', flexGrow: 1, maxWidth: '33.3%' }}>
                <PersonTile p={p} />
              </View>
            ))}
          </View>
        ) : (
          list.map((p) => <PersonRow key={p.id} p={p} />)
        )}
        {!loading && !error && !list.length ? (
          active ? (
            <SoftEmpty icon={Users} title="Nobody matches these filters yet" body="Try fewer filters. Shipyard is new and growing every day." />
          ) : (
            <SoftEmpty icon={Users} title="You're early" body="Only a few builders have joined so far. Invite a friend who's job hunting too." cta="Share a win" onPress={() => router.push('/wins?compose=1')} />
          )
        ) : null}
        {rows?.more && rows.key === key ? (
          <View style={{ marginTop: 16, alignItems: 'center' }}>
            <Button title="Load more" variant="secondary" small onPress={() => setPage((p) => p + 1)} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
