// Leaderboards: Rep, Helpers, Games, Mentors, Colleges, Ambassadors. Every number comes from an RPC over real rows.
// /leaderboard?board=games opens a tab directly.
import { router, useLocalSearchParams } from 'expo-router';
import { Award, ChevronLeft } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarWithFrame, NameWithFlair, TIER_COLOUR } from '../components/Flair';
import { RightRail } from '../components/RightRail';
import { AccentTitle, Button, Chip, Empty, Icon, MonoLabel, PressableScale, Tile, useWide } from '../components/ui';
import { BoardRow, CollegeRow, loadBoard, loadColleges, loadGameBoard, Period, Scope } from '../data/rewards';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';

type Tab = 'rep' | 'helpers' | 'games' | 'mentors' | 'colleges' | 'ambassadors';
const TABS: { key: Tab; label: string; periods: Period[]; scopes: Scope[]; unit: string; how: string; empty: string; cta?: { label: string; href: string } }[] = [
  { key: 'rep', label: 'Rep', periods: ['week', 'season', 'all'], scopes: ['everyone', 'pod', 'college', 'friends'], unit: 'Rep', how: 'Rep earned from helping, shipping, mentoring and endorsements.', empty: 'No Rep earned in this window yet.', cta: { label: 'Answer a question', href: '/' } },
  { key: 'helpers', label: 'Helpers', periods: ['week', 'season', 'all'], scopes: ['everyone', 'pod', 'college', 'friends'], unit: 'helpful', how: 'Answers and posts someone else marked Helpful.', empty: 'Nobody has a Helpful answer here yet.', cta: { label: 'Help someone in The Pool', href: '/inbox' } },
  { key: 'games', label: 'Games', periods: ['today', 'week', 'season'], scopes: ['everyone', 'pod', 'college', 'friends'], unit: 'pts', how: 'Daily game points: 10 per solve plus a speed bonus. Answers are checked on the server.', empty: 'No scores yet. Today’s games are waiting.', cta: { label: 'Play today’s games', href: '/play' } },
  { key: 'mentors', label: 'Mentors', periods: ['season', 'all'], scopes: ['everyone', 'college'], unit: 'pts', how: '10 points per live class taught plus 1 per learner in their Learning Pods.', empty: 'No mentors have taught yet.', cta: { label: 'Offer to mentor', href: '/learn' } },
  { key: 'colleges', label: 'Colleges', periods: ['week', 'season', 'all'], scopes: [], unit: 'Rep', how: 'The Rep of every member from that college, added up.', empty: 'No college has Rep yet. Add your college to your profile.', cta: { label: 'Edit profile', href: '/edit-profile' } },
  { key: 'ambassadors', label: 'Ambassadors', periods: ['season', 'all'], scopes: ['everyone', 'college'], unit: 'active', how: 'Referred members still active 14 days after joining. Tier and verified events alongside.', empty: 'No campus ambassadors yet.', cta: { label: 'Become an ambassador', href: '/ambassadors' } },
];
const PERIOD_LABEL: Record<Period, string> = { today: 'Today', week: 'This week', season: 'Season', all: 'All time' };
const SCOPE_LABEL: Record<Scope, string> = { everyone: 'All', pod: 'Pod', college: 'College', friends: 'Friends' };

export default function Leaderboard() {
  const params = useLocalSearchParams<{ board?: string }>();
  const { state, mode } = useStore();
  const wide = useWide();
  const me = state.meId!;
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.key === params.board) ? (params.board as Tab) : 'rep');
  const def = TABS.find((t) => t.key === tab)!;
  const [period, setPeriod] = useState<Period>('week');
  const [scope, setScope] = useState<Scope>('everyone');
  const [rows, setRows] = useState<BoardRow[] | null>(null);
  const [colleges, setColleges] = useState<CollegeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const p: Period = def.periods.includes(period) ? period : def.periods[0];
  const s: Scope = def.scopes.includes(scope) ? scope : 'everyone';

  useEffect(() => {
    if (mode !== 'cloud') return;
    let alive = true;
    const done = (fn: () => void) => alive && fn();
    const fail = (e: unknown) => done(() => setError(e instanceof Error ? e.message : String(e)));
    if (tab === 'colleges') {
      loadColleges(p === 'today' ? 'week' : (p as 'week' | 'season' | 'all'))
        .then((r) => done(() => { setColleges(r); setError(null); }))
        .catch(fail);
    } else if (tab === 'games') {
      loadGameBoard(p === 'all' ? 'season' : (p as 'today' | 'week' | 'season'), s)
        .then((r) => done(() => { setRows(r); setError(null); }))
        .catch(fail);
    } else {
      loadBoard(tab, p, s)
        .then((r) => done(() => { setRows(r); setError(null); }))
        .catch(fail);
    }
    return () => {
      alive = false;
    };
  }, [mode, tab, p, s]);

  const list = tab === 'colleges' ? null : rows;
  const mine = list?.find((r) => r.userId === me);
  const myCollege = colleges?.find((r) => r.mine);
  const top = (list ?? []).slice(0, 3);
  const rest = (list ?? []).slice(3);

  const pick = (t: Tab) => {
    haptic('tick');
    setRows(null);
    setColleges(null);
    setTab(t);
  };

  const hero = (
    <View style={{ marginTop: 16, borderRadius: 28, backgroundColor: sig.violet, padding: 20 }}>
      <MonoLabel color={sig.onVioletSub}>
        {def.label} · {PERIOD_LABEL[p]}
        {def.scopes.length ? ` · ${SCOPE_LABEL[s]}` : ''}
      </MonoLabel>
      {tab === 'colleges' ? (
        myCollege ? (
          <Text style={{ ...type.display, color: sig.onViolet, marginTop: 6 }}>
            #{myCollege.place} <Text style={{ fontSize: 20, color: sig.onVioletSub }}>{myCollege.college}</Text>
          </Text>
        ) : (
          <Text style={[type.title2, { color: sig.onViolet, marginTop: 6 }]}>{state.users[me]?.college ? 'Your college has no Rep in this window yet.' : 'Add your college to rally your campus.'}</Text>
        )
      ) : mine ? (
        <Text style={{ ...type.display, color: sig.onViolet, marginTop: 6 }}>
          #{mine.place} <Text style={{ fontSize: 20, color: sig.onVioletSub }}>with {mine.score.toLocaleString()} {def.unit}</Text>
        </Text>
      ) : (
        <Text style={[type.title2, { color: sig.onViolet, marginTop: 6 }]}>You&apos;re not on this board yet.</Text>
      )}
      <Text style={[type.footnote, { color: sig.onVioletSub, marginTop: 6 }]}>{def.how}</Text>
    </View>
  );

  const body = (
    <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 60 }} showsVerticalScrollIndicator={!wide}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <Button title="Badges" small variant="secondary" icon={Award} onPress={() => router.push('/badges')} />
      </View>
      <MonoLabel style={{ marginTop: 8 }}>Rankings</MonoLabel>
      <View style={{ marginTop: 4 }}>
        <AccentTitle text="Who's on" accent="top." />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 18, marginTop: 14, borderBottomWidth: 0.5, borderBottomColor: c.bd }} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => pick(t.key)} accessibilityRole="tab" accessibilityState={{ selected: tab === t.key }} style={{ height: 36, justifyContent: 'center', borderBottomWidth: tab === t.key ? 1.5 : 0, borderBottomColor: c.tx }}>
            <Text style={[type.callout, tab === t.key ? weight(500) : null, { color: tab === t.key ? c.tx : c.sub }]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'center' }}>
        {def.periods.map((x) => (
          <Chip key={x} label={PERIOD_LABEL[x]} selected={p === x} onPress={() => setPeriod(x)} />
        ))}
        {def.scopes.length ? <View style={{ width: 0.5, height: 20, backgroundColor: c.bd, marginHorizontal: 4 }} /> : null}
        {def.scopes.map((x) => (
          <Chip key={x} label={SCOPE_LABEL[x]} selected={s === x} onPress={() => setScope(x)} />
        ))}
      </View>

      {mode !== 'cloud' ? (
        <Empty title="Leaderboards need an account" body="Rankings are computed from real members' activity. Sign up to get on the board." />
      ) : (
        <>
          {hero}
          {error ? (
            <Empty title="Couldn't load this board" body={error} />
          ) : tab === 'colleges' ? (
            colleges === null ? (
              <Text style={[type.footnote, { color: c.sub, marginTop: 18 }]}>Loading…</Text>
            ) : colleges.length === 0 ? (
              <EmptyBoard text={def.empty} cta={def.cta} />
            ) : (
              <View style={{ marginTop: 14 }}>
                {colleges.map((r) => (
                  <View key={r.college} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 12, backgroundColor: r.mine ? c.s2 : 'transparent' }}>
                    <Place n={r.place} />
                    <Tile seed={r.college} title={r.college} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>{r.college}</Text>
                      <Text style={[type.caption, { color: c.sub }]}>{r.members} member{r.members === 1 ? '' : 's'}</Text>
                    </View>
                    <Text style={{ fontFamily: mono, fontSize: 14, color: c.tx }}>{r.score.toLocaleString()}</Text>
                  </View>
                ))}
              </View>
            )
          ) : list === null ? (
            <Text style={[type.footnote, { color: c.sub, marginTop: 18 }]}>Loading…</Text>
          ) : list.length === 0 ? (
            <EmptyBoard text={def.empty} cta={def.cta} />
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, alignItems: 'flex-end' }}>
                {[top[1], top[0], top[2]].map((r, i) =>
                  r ? <Podium key={r.userId} row={r} height={[96, 124, 80][i]} unit={def.unit} me={r.userId === me} /> : <View key={i} style={{ flex: 1 }} />,
                )}
              </View>
              <View style={{ marginTop: 14 }}>
                {rest.map((r) => (
                  <PressableScale
                    key={r.userId}
                    onPress={() => router.push(`/profile/${r.userId}`)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 12, backgroundColor: r.userId === me ? c.s2 : 'transparent' }}
                    accessibilityRole="button"
                    accessibilityLabel={`${r.place}. ${r.name}, ${r.score} ${def.unit}`}
                  >
                    <Place n={r.place} />
                    <AvatarWithFrame userId={r.userId} name={r.name} size={32} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <NameWithFlair userId={r.userId} name={r.userId === me ? 'You' : r.name} showRank textStyle={type.body} />
                      {r.detail || r.college ? (
                        <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>{r.detail ?? r.college}</Text>
                      ) : null}
                    </View>
                    <Text style={{ fontFamily: mono, fontSize: 14, color: c.tx }}>{r.score.toLocaleString()}</Text>
                  </PressableScale>
                ))}
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
          <RightRail />
        </View>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

function Place({ n }: { n: number }) {
  return <Text style={{ width: 28, fontFamily: mono, fontSize: 13, color: n === 1 ? sig.gold : n === 2 ? sig.silver : c.sub }}>{String(n).padStart(2, '0')}</Text>;
}

function Podium({ row, height, unit, me }: { row: BoardRow; height: number; unit: string; me: boolean }) {
  const col = row.place === 1 ? sig.gold : row.place === 2 ? sig.silver : TIER_COLOUR.bronze;
  return (
    <Pressable onPress={() => router.push(`/profile/${row.userId}`)} style={{ flex: 1, alignItems: 'center' }} accessibilityLabel={`Number ${row.place}: ${row.name}`}>
      <AvatarWithFrame userId={row.userId} name={row.name} size={row.place === 1 ? 56 : 44} live />
      <Text style={[type.footnote, weight(500), { color: c.tx, marginTop: 6, maxWidth: '100%' }]} numberOfLines={1}>
        {me ? 'You' : row.username ? `@${row.username}` : row.name}
      </Text>
      <Text style={{ fontFamily: mono, fontSize: 11, color: c.sub }}>
        {row.score.toLocaleString()} {unit}
      </Text>
      <View style={{ alignSelf: 'stretch', height, marginTop: 8, borderTopLeftRadius: 14, borderTopRightRadius: 14, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, alignItems: 'center', paddingTop: 10 }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: col, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: mono, fontSize: 13, color: row.place === 3 ? '#FFFFFF' : '#0A0A0A' }}>{row.place}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function EmptyBoard({ text, cta }: { text: string; cta?: { label: string; href: string } }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 32, gap: 12 }}>
      <Text style={[type.body, { color: c.sub, textAlign: 'center' }]}>{text}</Text>
      {cta ? <Button title={cta.label} small onPress={() => router.push(cta.href as never)} /> : null}
    </View>
  );
}
