// Internships: a dedicated, filterable list of real internship posts (opportunity_feed, type = internship).
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Plus, Search } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OpportunityCard } from '../components/OpportunityCard';
import { AccentTitle, Button, Chip, Empty, Icon, MonoLabel, useWide } from '../components/ui';
import { loadOpportunities, saveOpportunity, type FeedFilters, type Opportunity } from '../data/opportunities';
import { useMe, useStore } from '../data/store';
import { c, type } from '../theme/tokens';

export default function Internships() {
  const { mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [workMode, setWorkMode] = useState<FeedFilters['mode']>(null);
  const [nearMe, setNearMe] = useState(false);
  const [paid, setPaid] = useState(false);
  const [closingSoon, setClosingSoon] = useState(false);
  const [matchOnly, setMatchOnly] = useState(false);
  const [sort, setSort] = useState<NonNullable<FeedFilters['sort']>>('new');
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Opportunity[] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const filters: FeedFilters = {
    types: ['internship'],
    mode: workMode,
    city: nearMe && me.city ? me.city : null,
    paid: paid ? true : null,
    closingSoon,
    matchOnly,
    sort,
    query: query || null,
    limit: 100,
  };
  const key = JSON.stringify(filters);
  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    const f = JSON.parse(key) as FeedFilters;
    loadOpportunities(f)
      .then((r) => {
        setRows(r);
        setErr(null);
        setLoadedKey(key);
        setNow(Date.now());
      })
      .catch((e) => {
        setErr(e instanceof Error ? e.message : String(e));
        setLoadedKey(key);
      });
  }, [mode, key]);
  useFocusEffect(load);
  const loading = mode === 'cloud' && loadedKey !== key;

  const toggleSave = async (o: Opportunity) => {
    setRows((list) => (list ? list.map((x) => (x.id === o.id ? { ...x, saved: !o.saved } : x)) : list));
    try {
      await saveOpportunity(o.id, !o.saved);
    } catch (e) {
      setRows((list) => (list ? list.map((x) => (x.id === o.id ? { ...x, saved: o.saved } : x)) : list));
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  const filtered = !!(workMode || nearMe || paid || closingSoon || matchOnly || query);
  const post = () => (mode === 'cloud' ? router.push('/opportunities/new') : showToast('Posting needs an account.'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={!wide} contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingTop: 16, paddingBottom: 60 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/build'))} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} style={{ width: 36, height: 36, justifyContent: 'center' }}>
          <Icon as={ArrowLeft} size={22} color={c.tx} />
        </Pressable>
        <View style={{ marginTop: 6 }}>
          <AccentTitle text="Find an" accent="internship." />
        </View>
        <Text style={[type.body, { color: c.sub, marginTop: 8 }]}>
          Real internships posted by companies, startups and clubs. Stipend is shown up front. Never pay to apply.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          <Button title="Post an internship" icon={Plus} small onPress={post} />
          <Button title="Featured" small variant="secondary" onPress={() => router.push('/featured')} />
        </View>

        {mode !== 'cloud' ? (
          <Empty title="Internships need an account" body="Sign up to browse real internships and to post your own." />
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, height: 44, paddingHorizontal: 12, borderRadius: 14, borderWidth: 0.5, borderColor: c.bd }}>
              <Icon as={Search} size={18} color={c.sub} />
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={() => setQuery(draft.trim())}
                onBlur={() => setQuery(draft.trim())}
                placeholder="Search role, company or skill"
                placeholderTextColor={c.faint}
                returnKeyType="search"
                autoCapitalize="none"
                accessibilityLabel="Search internships"
                style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0, outlineStyle: 'none' } as object]}
              />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={{ gap: 6 }}>
              {(['remote', 'hybrid', 'onsite'] as const).map((m) => (
                <Chip key={m} label={m === 'onsite' ? 'On-site' : m[0].toUpperCase() + m.slice(1)} selected={workMode === m} onPress={() => setWorkMode(workMode === m ? null : m)} />
              ))}
              {me.city ? <Chip label={`In ${me.city}`} selected={nearMe} onPress={() => setNearMe(!nearMe)} /> : null}
              <Chip label="Paid only" selected={paid} onPress={() => setPaid(!paid)} />
              <Chip label="Closing in 7 days" selected={closingSoon} onPress={() => setClosingSoon(!closingSoon)} />
              <Chip label="Matches my stack" selected={matchOnly} onPress={() => setMatchOnly(!matchOnly)} />
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
              <MonoLabel style={{ marginRight: 4 }}>Sort</MonoLabel>
              {(
                [
                  ['new', 'Newest'],
                  ['closing', 'Closing first'],
                  ['match', 'Best match'],
                ] as const
              ).map(([k, label]) => (
                <Chip key={k} label={label} selected={sort === k} onPress={() => setSort(k)} />
              ))}
            </ScrollView>

            {err ? <Text style={[type.footnote, { color: c.danger, marginTop: 12 }]}>{err}</Text> : null}
            {loading && !rows ? <ActivityIndicator color={c.sub} style={{ marginTop: 30 }} /> : null}
            {rows && rows.length > 0 ? (
              <MonoLabel style={{ marginTop: 16 }}>
                {rows.length} {rows.length === 1 ? 'internship' : 'internships'}
              </MonoLabel>
            ) : null}
            {rows && rows.length === 0 && !loading ? (
              <View style={{ marginTop: 8, alignItems: 'center' }}>
                <Empty
                  title={filtered ? 'No internships match these filters' : 'No internships posted yet'}
                  body={
                    filtered
                      ? 'Try fewer filters. Or know a team that is hiring interns? Post it for everyone.'
                      : 'Run an internship at your startup, club or company? Post it and reach students and fresh grads across India.'
                  }
                />
                <Button title="Post an internship" icon={Plus} onPress={post} />
              </View>
            ) : null}
            {rows && rows.length ? (
              <View style={{ marginTop: 4, opacity: loading ? 0.5 : 1, ...(wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : null) }}>
                {rows.map((o) => (
                  <View key={o.id} style={wide ? { width: '48.5%', flexGrow: 1 } : undefined}>
                    <OpportunityCard o={o} now={now} onToggleSave={toggleSave} boxed={wide} />
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
