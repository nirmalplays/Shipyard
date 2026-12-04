// Play (docs/design/screens/Play.dc.html): today's three games, countdown, leaderboard.
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RightRail } from '../../components/RightRail';
import { ChevronRight, Flame, Gamepad2, Trophy } from 'lucide-react-native';
import { HowToPlay } from '../../components/GameRules';
import { AccentTitle, Avatar, Icon, MonoLabel, PressableScale, useWide } from '../../components/ui';
import { dayIndex } from '../../data/games';
import { LeaderRow, useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

const SCOPES = [
  { key: 'pod', label: 'Pod' },
  { key: 'college', label: 'College' },
  { key: 'friends', label: 'Friends' },
  { key: 'everyone', label: 'All' },
] as const;

function untilMidnightIST(now: number) {
  const ist = now + 5.5 * 3600_000;
  const left = 86_400_000 - (ist % 86_400_000);
  const h = Math.floor(left / 3600_000);
  const m = Math.floor((left % 3600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  return [h, m, s].map((x) => String(x).padStart(2, '0')).join(':');
}

export default function Play() {
  const { state, actions } = useStore();
  const wide = useWide();
  const [now, setNow] = useState(() => Date.now());
  const [scope, setScope] = useState<(typeof SCOPES)[number]['key']>('pod');
  const [rows, setRows] = useState<LeaderRow[]>([]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    actions.leaderboard('week', scope).then(setRows).catch(() => setRows([]));
  }, [actions, scope, state.gamePlays]);

  const date = new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);
  const play = (t: string) => state.gamePlays.find((g) => g.type === t && g.key.endsWith(date));
  const stackle = play('stackle');
  // Real guesses only; before the first guess the board is empty tiles (no made-up progress).
  const grid = stackle?.guesses.length ? stackle.guesses.slice(-3).flatMap((g) => (g.marks ?? 'xxxxx').split('')) : Array.from({ length: 15 }, () => 'e');
  const col = { g: '#FFFFFF', y: '#A78BFA', x: 'rgba(255,255,255,0.16)', e: 'rgba(255,255,255,0.08)' } as Record<string, string>;
  const me = state.meId!;
  const meUser = state.users[me];
  const top = rows.slice(0, 3);
  const mine = rows.find((r) => r.userId === me);

  const games = [
    { type: 'output', name: 'Output', desc: 'Pick what the snippet prints' },
    { type: 'bug', name: 'Spot the Bug', desc: 'Find the broken line' },
  ];

  const body = (
    <ScrollView showsVerticalScrollIndicator={!wide} contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingTop: 22, paddingBottom: 48 }}>
      <MonoLabel>New games in {untilMidnightIST(now)}</MonoLabel>
      <View style={{ marginTop: 6 }}>
        <AccentTitle text="Today's" accent="games." />
      </View>

      <View style={{ flexDirection: 'row', marginTop: 16, borderWidth: 0.5, borderColor: c.bd, borderRadius: 16, overflow: 'hidden' }}>
        {[
          { k: 'GAME STREAK', v: `${meUser?.gameStreak ?? 0}d`, icon: Flame },
          { k: 'POINTS', v: (meUser?.gamePoints ?? 0).toLocaleString(), icon: Gamepad2 },
          { k: 'RANKINGS', v: 'Open', icon: Trophy, href: '/leaderboard?board=games' },
        ].map((s, i) => (
          <Pressable
            key={s.k}
            disabled={!s.href}
            onPress={() => {
              haptic('tap');
              if (s.href) router.push(s.href as never);
            }}
            accessibilityRole={s.href ? 'button' : undefined}
            accessibilityLabel={s.href ? 'Open all leaderboards' : `${s.k}: ${s.v}`}
            style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12, borderRightWidth: i < 2 ? 0.5 : 0, borderRightColor: c.bd }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Icon as={s.icon} size={12} color={s.href ? c.ac : c.sub} />
              <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1, color: c.sub }}>{s.k}</Text>
            </View>
            <Text style={{ fontSize: 20, letterSpacing: -0.5, color: s.href ? c.ac : c.tx, marginTop: 2, ...weight(400) }}>{s.v}</Text>
          </Pressable>
        ))}
      </View>
      {(meUser?.gameStreak ?? 0) > 0 && (meUser?.gameStreak ?? 0) < 30 ? (
        <Text style={[type.caption, { color: c.sub, marginTop: 6 }]}>
          {(meUser?.gameStreak ?? 0) < 7 ? `${7 - (meUser?.gameStreak ?? 0)} more days for the Puzzle Week badge and the Arcade frame.` : `${30 - (meUser?.gameStreak ?? 0)} more days for Puzzle Month and the Arcade cover.`}
        </Text>
      ) : null}

      <View style={{ marginTop: 14 }}>
        <HowToPlay game="all" />
      </View>

      <PressableScale
        onPress={() => {
          haptic('tap');
          router.push('/game/stackle');
        }}
        accessibilityRole="button"
        accessibilityLabel="Play Stackle"
        style={{ marginTop: 18, borderRadius: 22, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#141418', borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.12)' }}
      >
        <View>
          <MonoLabel color="rgba(255,255,255,0.75)">Stackle · #{dayIndex(now) + 1}</MonoLabel>
          <Text style={{ fontSize: 22, letterSpacing: -0.6, color: '#FFFFFF', marginTop: 6, marginBottom: 14 }}>Guess the tech word</Text>
          <View style={{ alignSelf: 'flex-start', height: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: '#FFFFFF', justifyContent: 'center' }}>
            <Text style={[type.callout, weight(500), { color: '#000000' }]}>
              {stackle?.finished ? (stackle.solved ? `Solved · ${stackle.points} pts` : 'See result') : stackle?.guesses.length ? 'Continue' : 'Play'}
            </Text>
          </View>
        </View>
        <View style={{ width: 5 * 20 + 4 * 4, flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
          {grid.slice(0, 15).map((m, i) => (
            <View key={i} style={{ width: 20, height: 20, borderRadius: 5, backgroundColor: col[m] ?? col.x }} />
          ))}
        </View>
      </PressableScale>

      <View style={{ marginTop: 8 }}>
        {games.map((g, i) => {
          const p = play(g.type);
          return (
            <Pressable
              key={g.type}
              onPress={() => {
                haptic('tap');
                router.push(`/game/${g.type}`);
              }}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: c.bd }}
            >
              <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: i === 0 ? '#6D28D9' : '#1E3A8A' }} />
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyMedium, { color: c.tx }]}>{g.name}</Text>
                <Text style={[type.footnote, { color: c.sub }]}>{g.desc}</Text>
              </View>
              {p?.finished ? (
                <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub }}>
                  {p.solved ? `Solved · 0:${String(p.seconds ?? 0).padStart(2, '0')}` : 'Missed'}
                </Text>
              ) : (
                <View style={{ height: 32, paddingHorizontal: 16, borderRadius: 16, backgroundColor: c.tx, justifyContent: 'center' }}>
                  <Text style={[type.buttonSmall, { color: c.bg }]}>Play</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 22, marginBottom: 6, gap: 4 }}>
        <MonoLabel>Leaderboard · this week</MonoLabel>
        <View style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: c.bd }} accessibilityRole="tablist">
          {SCOPES.map((s) => (
            <Pressable
              key={s.key}
              onPress={() => {
                haptic('tick');
                setScope(s.key);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: scope === s.key }}
              style={{ flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderBottomWidth: scope === s.key ? 1.5 : 0, borderBottomColor: c.tx }}
            >
              <Text style={[type.footnote, scope === s.key ? weight(500) : null, { color: scope === s.key ? c.tx : c.sub }]}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {[...top, ...(mine && !top.includes(mine) ? [mine] : [])].map((r) => {
        const isMe = r.userId === me;
        return (
          <View key={r.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 12, backgroundColor: isMe ? c.s2 : 'transparent' }}>
            <Text style={{ width: 24, fontFamily: mono, fontSize: 13, color: r.rank === 1 ? sig.gold : r.rank === 2 ? sig.silver : c.sub }}>{String(r.rank).padStart(2, '0')}</Text>
            <Avatar name={r.name} userId={r.userId} size={30} />
            <Text style={[type.body, { color: c.tx, flex: 1 }]}>{isMe ? 'you' : (state.users[r.userId]?.username ?? r.name)}</Text>
            <Text style={{ fontFamily: mono, fontSize: 14, color: c.tx }}>{r.points}</Text>
          </View>
        );
      })}
      {!rows.length ? <Text style={[type.footnote, { color: c.sub, paddingVertical: 10 }]}>No scores yet this week. Be the first.</Text> : null}
      <Pressable
        onPress={() => {
          haptic('tap');
          router.push('/leaderboard');
        }}
        accessibilityRole="button"
        style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, padding: 14 }}
      >
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]}>All leaderboards</Text>
          <Text style={[type.caption, { color: c.sub, marginTop: 2 }]}>Rep, helpers, mentors, colleges and ambassadors</Text>
        </View>
        <Icon as={ChevronRight} size={18} color={c.sub} />
      </Pressable>
      <Pressable
        onPress={() => {
          haptic('tap');
          router.push('/badges');
        }}
        accessibilityRole="button"
        style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, padding: 14 }}
      >
        <View style={{ flex: 1 }}>
          <Text style={[type.bodyMedium, { color: c.tx }]}>Badges</Text>
          <Text style={[type.caption, { color: c.sub, marginTop: 2 }]}>{meUser?.badges.length ? `${meUser.badges.length} earned. See what's next.` : 'Earn your first one today.'}</Text>
        </View>
        <Icon as={ChevronRight} size={18} color={c.sub} />
      </Pressable>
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
