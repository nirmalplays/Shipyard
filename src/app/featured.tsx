// Featured: Unstop-style discovery built from real data. Company hackathons, college hackathons and fests, closing soon,
// top internships and official Shipyard announcements. Sections with nothing in them are hidden.
import { router, useFocusEffect } from 'expo-router';
import { ArrowLeft, Megaphone } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OpportunityCard } from '../components/OpportunityCard';
import { AccentTitle, Button, Empty, Icon, MonoLabel, timeAgo, useWide } from '../components/ui';
import { isCollegeHackathon, isCompanyHackathon } from '../data/featured';
import { loadOpportunities, saveOpportunity, type Opportunity } from '../data/opportunities';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type } from '../theme/tokens';

interface Data {
  hackathons: Opportunity[];
  closing: Opportunity[];
  internships: Opportunity[];
}

export default function Featured() {
  const { state, mode, showToast } = useStore();
  const wide = useWide();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    if (mode !== 'cloud') return;
    Promise.all([
      loadOpportunities({ types: ['hackathon', 'hiring_hackathon'], sort: 'closing', limit: 100 }),
      loadOpportunities({ closingSoon: true, sort: 'closing', limit: 8 }),
      loadOpportunities({ types: ['internship'], sort: 'match', limit: 6 }),
    ])
      .then(([hackathons, closing, internships]) => {
        setData({ hackathons, closing, internships });
        setErr(null);
        setNow(Date.now());
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [mode]);
  useFocusEffect(load);

  const pinned = useMemo(() => state.posts.filter((p) => p.pinned && p.id.startsWith('ann_')).sort((a, b) => b.createdAt - a.createdAt), [state.posts]);

  const patch = (id: string, saved: boolean) =>
    setData((d) => {
      if (!d) return d;
      const f = (l: Opportunity[]) => l.map((x) => (x.id === id ? { ...x, saved } : x));
      return { hackathons: f(d.hackathons), closing: f(d.closing), internships: f(d.internships) };
    });
  const toggleSave = async (o: Opportunity) => {
    patch(o.id, !o.saved);
    try {
      await saveOpportunity(o.id, !o.saved);
    } catch (e) {
      patch(o.id, o.saved);
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  const company = data?.hackathons.filter(isCompanyHackathon).slice(0, 6) ?? [];
  const college = data?.hackathons.filter(isCollegeHackathon).slice(0, 6) ?? [];
  const nothing = !!data && !company.length && !college.length && !data.closing.length && !data.internships.length && !pinned.length;

  const list = (items: Opportunity[]) => (
    <View style={wide ? { flexDirection: 'row', flexWrap: 'wrap', gap: 12 } : undefined}>
      {items.map((o) => (
        <View key={o.id} style={wide ? { width: '48.5%', flexGrow: 1 } : undefined}>
          <OpportunityCard o={o} now={now} onToggleSave={toggleSave} boxed={wide} />
        </View>
      ))}
    </View>
  );
  const section = (label: string, sub: string, items: Opportunity[], more?: { title: string; href: string }) =>
    items.length ? (
      <View style={{ marginTop: 28 }} key={label}>
        <MonoLabel>{label}</MonoLabel>
        <Text style={[type.footnote, { color: c.sub, marginTop: 2, marginBottom: 6 }]}>{sub}</Text>
        {list(items)}
        {more ? (
          <View style={{ marginTop: 10, flexDirection: 'row' }}>
            <Button title={more.title} small variant="secondary" onPress={() => router.push(more.href as never)} />
          </View>
        ) : null}
      </View>
    ) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView showsVerticalScrollIndicator={!wide} contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingTop: 16, paddingBottom: 60 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/build'))} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} style={{ width: 36, height: 36, justifyContent: 'center' }}>
          <Icon as={ArrowLeft} size={22} color={c.tx} />
        </Pressable>
        <View style={{ marginTop: 6 }}>
          <AccentTitle text="Featured" accent="this week." />
        </View>
        <Text style={[type.body, { color: c.sub, marginTop: 8 }]}>Hackathons, fests, deadlines and top internships, picked from what is open right now.</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
          <Button title="Internships" small variant="secondary" onPress={() => router.push('/internships')} />
          <Button title="All opportunities" small variant="secondary" onPress={() => router.push('/build')} />
        </View>

        {pinned.length ? (
          <View style={{ marginTop: 28 }}>
            <MonoLabel>Pinned by Shipyard</MonoLabel>
            <View style={{ marginTop: 6 }}>
              {pinned.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    haptic('tick');
                    router.push(`/post/${p.id}`);
                  }}
                  accessibilityRole="link"
                  style={{ flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 0.5, borderBottomColor: c.bd }}
                >
                  <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: sig.violet, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon as={Megaphone} size={20} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: c.sub }}>{(p.flair ?? 'Announcement').toUpperCase()}</Text>
                    <Text style={[type.bodyMedium, { color: c.tx, fontSize: 16 }]} numberOfLines={2}>
                      {p.title ?? p.body}
                    </Text>
                    {p.title ? (
                      <Text style={[type.footnote, { color: c.sub }]} numberOfLines={2}>
                        {p.body}
                      </Text>
                    ) : null}
                    <Text style={[type.caption, { color: c.sub, marginTop: 4 }]}>{timeAgo(p.createdAt)} ago</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {mode !== 'cloud' ? (
          <Empty title="Featured needs an account" body="Sign up to see real hackathons, internships and deadlines." />
        ) : (
          <>
            {err ? <Text style={[type.footnote, { color: c.danger, marginTop: 12 }]}>{err}</Text> : null}
            {!data && !err ? <ActivityIndicator color={c.sub} style={{ marginTop: 30 }} /> : null}
            {section('Company hackathons', 'Hiring hackathons and challenges run by companies.', company)}
            {section('College hackathons & fests', 'Student-run hackathons and tech fests.', college)}
            {section('Closing soon', 'Deadlines in the next 7 days.', data?.closing ?? [])}
            {section('Top internships', 'Best matches for your stack first.', data?.internships ?? [], { title: 'See all internships', href: '/internships' })}
            {nothing ? (
              <View style={{ marginTop: 12, alignItems: 'center' }}>
                <Empty title="Nothing featured yet" body="Be the first. Post a hackathon your club runs, or an internship at your company, and it shows up here." />
                <Button title="Post an opportunity" onPress={() => router.push('/opportunities/new')} />
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
