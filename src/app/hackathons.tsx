// Hackathons hub: every open hackathon and hiring hackathon, filtered by when it runs. Admins post from here or the admin panel.
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Plus } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OpportunityCard } from '../components/OpportunityCard';
import { AccentTitle, Button, Empty, Icon, useWide } from '../components/ui';
import { loadOpportunities, saveOpportunity, type Opportunity } from '../data/opportunities';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';

type Filter = 'all' | 'live' | 'upcoming' | 'hiring' | 'saved';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'live', label: 'Live now' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'hiring', label: 'Hiring' },
  { key: 'saved', label: 'Saved' },
];

export default function Hackathons() {
  const { state, mode, showToast } = useStore();
  const wide = useWide();
  const [items, setItems] = useState<Opportunity[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const isAdmin = !!state.users[state.meId ?? '']?.isAdmin;

  const load = useCallback(async () => {
    if (mode !== 'cloud') return;
    try {
      setItems(await loadOpportunities({ types: ['hackathon', 'hiring_hackathon'], sort: 'closing', limit: 100 }));
      setErr(null);
      setNow(Date.now());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  }, [mode]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const toggleSave = async (o: Opportunity) => {
    const flip = (saved: boolean) => setItems((l) => l?.map((x) => (x.id === o.id ? { ...x, saved } : x)) ?? l);
    flip(!o.saved);
    try {
      await saveOpportunity(o.id, !o.saved);
    } catch (e) {
      flip(o.saved);
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  const shown = (items ?? []).filter((o) => {
    const started = o.startsAt != null && o.startsAt <= now;
    const ended = o.endsAt != null && o.endsAt < now;
    if (filter === 'live') return started && !ended;
    if (filter === 'upcoming') return !started;
    if (filter === 'hiring') return o.type === 'hiring_hackathon';
    if (filter === 'saved') return o.saved;
    return true;
  });
  const pad = wide ? 32 : 16;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 60, width: '100%', maxWidth: 960, alignSelf: 'center' }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.sub} />}
      >
        <View style={{ paddingHorizontal: pad, paddingTop: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/build'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
              <Icon as={ArrowLeft} size={22} color={c.tx} />
            </Pressable>
            <View style={{ flex: 1 }} />
            {isAdmin ? (
              <Button title="Post hackathon" small icon={Plus} onPress={() => router.push({ pathname: '/opportunities/new', params: { type: 'hackathon' } })} />
            ) : null}
          </View>
          <AccentTitle text="Hackathons," accent="all in one place." />
          <Text style={[type.callout, { color: c.sub, marginTop: 6 }]}>Find one, form a team in the app, and track it like any application.</Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: pad, marginTop: 18 }}>
          {FILTERS.map((f) => {
            const on = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => { haptic('tick'); setFilter(f.key); }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: on ? c.tx : c.s2 }}
              >
                <Text style={[type.footnote, weight(500), { color: on ? c.bg : c.tx }]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={{ paddingHorizontal: pad, marginTop: 14 }}>
          {mode !== 'cloud' ? <Empty title="Hackathons need an account" body="Sign up to see and join hackathons." /> : null}
          {err ? <Text style={[type.callout, { color: c.sub }]}>{err}</Text> : null}
          {mode === 'cloud' && !items && !err ? <ActivityIndicator color={c.sub} style={{ marginTop: 30 }} /> : null}
          {items && !shown.length ? (
            <Empty title={filter === 'all' ? 'No hackathons right now' : 'Nothing here'} body="New hackathons are posted every week. Check back soon." />
          ) : null}
          <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : undefined}>
            {shown.map((o) => (
              <View key={o.id} style={wide ? { width: '48.5%', flexGrow: 1 } : undefined}>
                <OpportunityCard o={o} now={now} onToggleSave={toggleSave} boxed={wide} />
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
