// Study Buddy: set what you're studying, watch the scanner find this week's picks, then "Study together" or
// "Not this week" on each card (drag or tap). A mutual yes plays the match moment and ends in a plan for the first session.
import { router, useLocalSearchParams } from 'expo-router';
import { BookOpen, Check, ChevronLeft, Clock, Flame, Languages, MessageCircle, Settings2, Sparkles, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated as RNAnimated, Dimensions, Easing as REasing, PanResponder, Pressable, ScrollView, Switch, Text, TextInput, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Avatar, Button, Empty, Icon, MonoLabel } from '../components/ui';
import { useMe, useStore } from '../data/store';
import {
  daysToRefresh,
  endStudyBuddy,
  goalLabel,
  GOALS,
  LANGS,
  levelLabel,
  LEVELS,
  loadStudy,
  logStudySession,
  matchReason,
  saveStudyPrefs,
  slotLabel,
  SLOTS,
  studySwipe,
  TOPICS,
  type StudyPick,
  type StudyPrefs,
  type StudyState,
} from '../data/studyBuddy';
import { haptic } from '../theme/haptics';
import { mono, serifItalic, sig, type, weight } from '../theme/tokens';

const BG = '#0D0B1A';
const INK = '#F5F3FF';
const SUB = '#A9A4C7';
const CARD_COLS: [string, string][] = [
  ['#5B3DF5', '#2A1C8F'],
  ['#0E8F74', '#06483B'],
  ['#C2336B', '#5E0F31'],
  ['#2563EB', '#0F2C6E'],
  ['#9333EA', '#43106E'],
  ['#D9622B', '#6B2408'],
];
const GLYPHS = ['{ }', '</>', ';', '++', 'λ', '#', '=>', '[ ]', '✓', '01', '( )', '&&'];
const DEFAULT_PREFS: StudyPrefs = { open: true, goal: 'dsa', topics: [], level: 'intermediate', slots: [], languages: ['English'], same_college_only: false, note: '' };

type Phase = 'loading' | 'setup' | 'finding' | 'deck';

// Sample people for ?preview=1: shows the scanner, cards and match moment without touching the database.
const SAMPLE: StudyPick[] = [
  { id: 'sample_aanya', name: 'Aanya Rao', username: 'aanya.codes', college: 'VIT Chennai', goal: 'dsa', topics: ['Graphs', 'DP', 'Trees'], level: 'intermediate', slots: ['evenings', 'weekends'], languages: ['English', 'Tamil'], note: "Striver's sheet, 3 a day. I explain out loud, you catch my bugs.", stack: ['C++'], score: 22, shared_topics: ['Graphs', 'DP'], shared_slots: ['evenings'], same_college: true, same_goal: true },
  { id: 'sample_kabir', name: 'Kabir Shah', username: 'kabir.dev', college: 'IIIT Hyderabad', goal: 'dsa', topics: ['Arrays', 'Graphs', 'Greedy'], level: 'advanced', slots: ['late', 'weekends'], languages: ['English', 'Hindi'], note: 'Prepping for Google. Weekly mock rounds?', stack: ['Java'], score: 17, shared_topics: ['Graphs'], shared_slots: ['weekends'], same_college: false, same_goal: true },
  { id: 'sample_meera', name: 'Meera Iyer', username: 'meera.builds', college: 'SRM', goal: 'dsa', topics: ['DP', 'Recursion'], level: 'intermediate', slots: ['evenings'], languages: ['English'], note: '', stack: ['Python'], score: 14, shared_topics: ['DP'], shared_slots: ['evenings'], same_college: false, same_goal: true },
];

export default function StudyBuddy() {
  const { mode, actions } = useStore();
  const me = useMe();
  const [data, setData] = useState<StudyState | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [deck, setDeck] = useState<StudyPick[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<StudyPick | null>(null);
  const [editing, setEditing] = useState(false);
  const preview = useLocalSearchParams<{ preview?: string }>().preview === '1';

  const refresh = useCallback(
    (animate: boolean) =>
      loadStudy()
        .then((d) => {
          setData(d);
          setError(null);
          if (!d.prefs) return setPhase('setup');
          setDeck(d.picks);
          setPhase(animate && d.picks.length ? 'finding' : 'deck');
        })
        .catch((e) => {
          setError(e instanceof Error ? e.message : String(e));
          setPhase('deck');
        }),
    [],
  );
  useEffect(() => {
    if (preview) {
      const t = setTimeout(() => {
        setData({ prefs: DEFAULT_PREFS, picks: SAMPLE, buddies: [], week: '', pool: SAMPLE.length });
        setDeck(SAMPLE);
        setPhase('finding');
      }, 0);
      return () => clearTimeout(t);
    }
    if (mode === 'cloud') refresh(true);
  }, [mode, refresh, preview]);

  const decide = async (p: StudyPick, yes: boolean) => {
    setDeck((d) => d.filter((x) => x.id !== p.id));
    if (preview) {
      if (yes) setTimeout(() => setMatch(p), 200);
      return;
    }
    try {
      const r = await studySwipe(p.id, yes);
      if (r.matched) {
        setMatch(p);
        loadStudy().then((d) => setData(d));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const openChat = async (userId: string) => {
    try {
      const cid = await actions.openDM(userId);
      router.push(`/chat/${cid}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  if (mode !== 'cloud' && !preview) {
    return (
      <Shell title="Study Buddy">
        <Empty title="Sign in to find a study buddy" body="Study Buddy matches real members, so it needs an account." />
      </Shell>
    );
  }

  if (phase === 'setup' || editing) {
    return (
      <Setup
        initial={data?.prefs ?? DEFAULT_PREFS}
        first={!data?.prefs}
        onCancel={data?.prefs ? () => setEditing(false) : undefined}
        onSaved={() => {
          setEditing(false);
          setPhase('loading');
          refresh(true);
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <TopBar title="Study Buddy" right={data?.prefs ? <IconBtn icon={Settings2} label="Study Buddy settings" onPress={() => setEditing(true)} /> : null} />
        {phase === 'loading' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: mono, color: SUB, letterSpacing: 1.2, fontSize: 11 }}>LOADING</Text>
          </View>
        ) : phase === 'finding' ? (
          <Scanner me={me} picks={deck} goal={data?.prefs?.goal ?? 'dsa'} pool={data?.pool ?? deck.length} onDone={() => setPhase('deck')} />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
            {error ? <Text style={[type.footnote, { color: '#FF8A9A', textAlign: 'center', marginHorizontal: 20 }]}>{error}</Text> : null}
            <Deck picks={deck} pool={data?.pool ?? 0} onDecide={decide} />
            <Buddies
              rows={data?.buddies ?? []}
              onMessage={openChat}
              onLog={async (id) => {
                haptic('success');
                await logStudySession(id).catch((e) => setError(e instanceof Error ? e.message : String(e)));
                refresh(false);
              }}
              onEnd={async (id) => {
                await endStudyBuddy(id).catch(() => {});
                refresh(false);
              }}
            />
          </ScrollView>
        )}
      </SafeAreaView>
      {match ? <MatchMoment me={me} buddy={match} onMessage={() => { const id = match.id; setMatch(null); if (!preview) openChat(id); }} onClose={() => setMatch(null)} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------- chrome
function Backdrop() {
  return (
    <Svg style={{ position: 'absolute', left: 0, top: 0 }} width="100%" height="100%">
      <Defs>
        <RadialGradient id="sbglow" cx="50%" cy="22%" r="70%">
          <Stop offset="0" stopColor="#3B2A9E" stopOpacity="0.85" />
          <Stop offset="0.55" stopColor="#1A1440" stopOpacity="0.6" />
          <Stop offset="1" stopColor={BG} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#sbglow)" />
    </Svg>
  );
}
function TopBar({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, paddingVertical: 4 }}>
      <IconBtn icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/learn'))} />
      <Text style={[type.navTitle, { color: INK }]}>{title}</Text>
      <View style={{ width: 44 }}>{right}</View>
    </View>
  );
}
function IconBtn({ icon, label, onPress }: { icon: typeof X; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} accessibilityRole="button" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Icon as={icon} size={22} color={INK} />
    </Pressable>
  );
}
function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <TopBar title={title} />
        {children}
      </SafeAreaView>
    </View>
  );
}
function Chip({ label, on, onPress, small }: { label: string; on?: boolean; onPress?: () => void; small?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { selected: !!on } : undefined}
      style={{
        paddingHorizontal: small ? 10 : 14,
        height: small ? 28 : 36,
        borderRadius: 18,
        justifyContent: 'center',
        backgroundColor: on ? sig.lime : 'rgba(255,255,255,0.08)',
        borderWidth: 1,
        borderColor: on ? sig.lime : 'rgba(255,255,255,0.14)',
      }}
    >
      <Text style={[small ? type.caption : type.callout, weight(500), { color: on ? '#0B0A12' : INK }]}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------- setup
function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
  <Animated.View entering={FadeInDown.delay(80 * n).duration(400)} style={{ gap: 10, marginTop: 22 }}>
    <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.3, color: SUB }}>
      {String(n).padStart(2, '0')} · {title.toUpperCase()}
    </Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
  </Animated.View>
  );
}

function Setup({ initial, first, onSaved, onCancel }: { initial: StudyPrefs; first: boolean; onSaved: () => void; onCancel?: () => void }) {
  const [p, setP] = useState<StudyPrefs>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (k: 'topics' | 'slots' | 'languages', v: string, max = 8) => {
    haptic('tick');
    setP((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v].slice(-max) }));
  };
  const ready = p.topics.length > 0 && p.slots.length > 0;
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await saveStudyPrefs(p);
      haptic('success');
      onSaved();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <TopBar title={first ? '' : 'Your study profile'} right={onCancel ? <IconBtn icon={X} label="Close" onPress={onCancel} /> : null} />
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
          {first ? (
            <Animated.View entering={FadeIn.duration(500)}>
              <MonoLabel color={SUB}>STUDY BUDDY · NEW EVERY WEEK</MonoLabel>
              <Text style={{ fontSize: 38, lineHeight: 42, letterSpacing: -1.4, color: INK, marginTop: 8, ...weight(400) }}>
                Study with <Text style={[serifItalic, { fontSize: 44, color: sig.lime }]}>someone.</Text>
              </Text>
              <Text style={[type.body, { color: SUB, marginTop: 8 }]}>
                {"Tell us what you're learning. Every Monday you get a few people studying the same thing at the same times. Both tap Study together and you're buddies."}
              </Text>
            </Animated.View>
          ) : null}
          <Section n={1} title="What are you studying">
            {GOALS.map((g) => (
              <Chip key={g.key} label={g.label} on={p.goal === g.key} onPress={() => { haptic('tick'); setP((x) => ({ ...x, goal: g.key, topics: x.goal === g.key ? x.topics : [] })); }} />
            ))}
          </Section>
          <Section n={2} title="Topics right now">
            {(TOPICS[p.goal] ?? []).map((t) => (
              <Chip key={t} label={t} on={p.topics.includes(t)} onPress={() => toggle('topics', t)} />
            ))}
          </Section>
          <Section n={3} title="Your level">
            {LEVELS.map((l) => (
              <Chip key={l.key} label={l.label} on={p.level === l.key} onPress={() => { haptic('tick'); setP((x) => ({ ...x, level: l.key })); }} />
            ))}
          </Section>
          <Section n={4} title="When you're free">
            {SLOTS.map((s) => (
              <Chip key={s.key} label={s.label} on={p.slots.includes(s.key)} onPress={() => toggle('slots', s.key)} />
            ))}
          </Section>
          <Section n={5} title="Languages you can study in">
            {LANGS.map((l) => (
              <Chip key={l} label={l} on={p.languages.includes(l)} onPress={() => toggle('languages', l, 5)} />
            ))}
          </Section>
          <Animated.View entering={FadeInDown.delay(480).duration(400)} style={{ marginTop: 22, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={[type.bodyMedium, { color: INK }]}>Only people from my college</Text>
                <Text style={[type.footnote, { color: SUB }]}>Fewer picks, easier to meet up.</Text>
              </View>
              <Switch value={p.same_college_only} onValueChange={(v) => setP((x) => ({ ...x, same_college_only: v }))} trackColor={{ true: sig.violet }} />
            </View>
            {!first ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[type.bodyMedium, { color: INK }]}>Show me in picks</Text>
                  <Text style={[type.footnote, { color: SUB }]}>Turn off to take a break. Your buddies stay.</Text>
                </View>
                <Switch value={p.open} onValueChange={(v) => setP((x) => ({ ...x, open: v }))} trackColor={{ true: sig.violet }} />
              </View>
            ) : null}
            <View>
              <Text style={[type.bodyMedium, { color: INK, marginBottom: 6 }]}>A line about how you study (optional)</Text>
              <TextInput
                value={p.note}
                onChangeText={(t) => setP((x) => ({ ...x, note: t.slice(0, 140) }))}
                placeholder="e.g. Doing Striver's sheet, 2 problems a day, like explaining out loud"
                placeholderTextColor="#6F6A90"
                multiline
                style={[type.body, { color: INK, minHeight: 70, borderRadius: 14, padding: 12, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', textAlignVertical: 'top' }]}
              />
            </View>
            <Text style={[type.caption, { color: SUB }]}>Study Buddy is for studying. Flirting, harassment or anything creepy gets you removed. Report from any card or chat.</Text>
          </Animated.View>
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10 }}>
          {err ? <Text style={[type.footnote, { color: '#FF8A9A', marginBottom: 8 }]}>{err}</Text> : null}
          {!ready ? <Text style={[type.caption, { color: SUB, textAlign: 'center', marginBottom: 8 }]}>Pick at least one topic and one free time.</Text> : null}
          <Pressable
            disabled={!ready || busy}
            onPress={save}
            accessibilityRole="button"
            style={{ height: 54, borderRadius: 27, backgroundColor: ready ? sig.lime : 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Text style={[{ fontSize: 16, color: ready ? '#0B0A12' : SUB }, weight(600)]}>{busy ? 'Saving…' : first ? 'Find my study buddy' : 'Save'}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

// ---------------------------------------------------------------- the scanner ("finding your buddy")
// A radar sweep over everyone who is looking this week. Topic chips pop in, the checklist ticks, then this
// week's picks lock into a triangle around you with a double shockwave.
const GHOSTS = ['Riya S', 'Arjun K', 'Neha P', 'Dev M', 'Ishaan R', 'Zoya F', 'Rahul T', 'Sana Q'];
const SCAN_STEPS = ['Your goal and level', 'Topics and free times', "This week's picks"];
const CONVERGE_AT = 2900;
const LOCK = [-90, 30, 150].map((d) => (d * Math.PI) / 180);
const pt = (cx: number, cy: number, r: number, a: number) => `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
const wedge = (cx: number, cy: number, r: number, a0: number, a1: number) => `M ${cx} ${cy} L ${pt(cx, cy, r, a0)} A ${r} ${r} 0 0 1 ${pt(cx, cy, r, a1)} Z`;

function Scanner({ me, picks, goal, pool, onDone }: { me: { id: string; name: string }; picks: StudyPick[]; goal: string; pool: number; onDone: () => void }) {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [locked, setLocked] = useState(false);
  const sweep = useSharedValue(0);
  const spin = useSharedValue(0);
  const ring = useSharedValue(1);
  const core = useSharedValue(1);
  const prog = useSharedValue(0);
  useEffect(() => {
    haptic('tick');
    prog.value = withTiming(1, { duration: CONVERGE_AT, easing: Easing.inOut(Easing.quad) });
    if (!reduced) {
      sweep.value = withRepeat(withTiming(360, { duration: 2100, easing: Easing.linear }), -1);
      spin.value = withRepeat(withTiming(-360, { duration: 18000, easing: Easing.linear }), -1);
      core.value = withRepeat(withSequence(withTiming(1.06, { duration: 650 }), withTiming(1, { duration: 650 })), -1);
    }
    const ts = [
      setTimeout(() => {
        setStep(1);
        haptic('tick');
      }, 950),
      setTimeout(() => {
        setStep(2);
        haptic('press');
      }, 1900),
      setTimeout(() => {
        setStep(3);
        setLocked(true);
        haptic('thud');
        ring.value = withTiming(0, { duration: 520, easing: Easing.in(Easing.quad) });
        core.value = withSequence(withTiming(1.18, { duration: 140 }), withSpring(1.08, { damping: 8 }));
      }, CONVERGE_AT),
      setTimeout(onDone, CONVERGE_AT + 1550),
    ];
    return () => ts.forEach(clearTimeout);
  }, [reduced, sweep, spin, ring, core, prog, onDone]);

  const { width: WW, height: WH } = Dimensions.get('window');
  const S = Math.max(270, Math.min(Math.min(WW, 440) - 20, WH - 400));
  const C = S / 2;
  const top3 = picks.slice(0, 3);
  const chips = (TOPICS[goal] ?? []).slice(0, 4);
  const CHIP_AT: [number, number][] = [
    [0.13, 0.08],
    [0.86, 0.15],
    [0.1, 0.9],
    [0.87, 0.84],
  ];
  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${sweep.value}deg` }], opacity: ring.value }));
  const ghostStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }, { scale: 0.7 + 0.3 * ring.value }], opacity: ring.value }));
  const innerStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-spin.value * 1.7}deg` }], opacity: 0.85 * ring.value }));
  const coreStyle = useAnimatedStyle(() => ({ transform: [{ scale: core.value }] }));
  const progStyle = useAnimatedStyle(() => ({ width: `${Math.round(prog.value * 100)}%` }));
  const lockR = S * 0.31;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ alignItems: 'center', paddingHorizontal: 20, marginTop: 4 }}>
        <Animated.Text key={`l${locked}`} entering={FadeIn.duration(300)} style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.5, color: locked ? sig.lime : SUB }}>
          {locked ? 'MATCHED ON WHAT YOU STUDY' : 'SCANNING THIS WEEK'}
        </Animated.Text>
        <Animated.View key={`t${locked}`} entering={locked ? FadeInDown.duration(380).springify().damping(14) : FadeIn.duration(300)}>
          <Text style={{ marginTop: 8, fontSize: 34, lineHeight: 40, letterSpacing: -1.3, color: INK, textAlign: 'center', ...weight(400) }}>
            {locked ? (
              <>
                <Text style={[serifItalic, { fontSize: 42, color: sig.lime }]}>
                  {top3.length} great {top3.length === 1 ? 'fit' : 'fits'}
                </Text>{' '}
                this week.
              </>
            ) : (
              <>
                Finding your <Text style={[serifItalic, { fontSize: 42, color: sig.lime }]}>study buddy.</Text>
              </>
            )}
          </Text>
        </Animated.View>
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: S, height: S }}>
          {/* rings + center glow */}
          <Svg style={{ position: 'absolute' }} width={S} height={S}>
            <Defs>
              <RadialGradient id="scglow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#7B5CFF" stopOpacity="0.55" />
                <Stop offset="0.55" stopColor="#3B2A9E" stopOpacity="0.18" />
                <Stop offset="1" stopColor={BG} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx={C} cy={C} r={C} fill="url(#scglow)" />
            <Circle cx={C} cy={C} r={S * 0.46} stroke="rgba(185,168,255,0.28)" strokeWidth={1.2} fill="none" strokeDasharray="2 7" />
            <Circle cx={C} cy={C} r={S * 0.33} stroke="rgba(185,168,255,0.22)" strokeWidth={1} fill="none" />
            <Circle cx={C} cy={C} r={S * 0.2} stroke="rgba(185,168,255,0.18)" strokeWidth={1} fill="none" />
          </Svg>
          {/* radar sweep: a fading trail of thin wedges behind a bright leading edge */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: S, height: S }, sweepStyle]}>
            <Svg width={S} height={S}>
              {Array.from({ length: 14 }, (_, i) => {
                const a1 = (-i * 4 * Math.PI) / 180;
                const a0 = a1 - (4.4 * Math.PI) / 180;
                return <Path key={i} d={wedge(C, C, S * 0.47, a0, a1)} fill={sig.lime} opacity={0.3 * (1 - i / 14) ** 1.6} />;
              })}
              <Line x1={C} y1={C} x2={C + S * 0.47} y2={C} stroke={sig.lime} strokeWidth={2.5} strokeLinecap="round" />
            </Svg>
          </Animated.View>
          {!reduced && !locked ? [0, 1].map((i) => <Pulse key={i} size={S * 0.9} delay={i * 1100} reduced={reduced} />) : null}
          {/* everyone else looking this week */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: S, height: S }, ghostStyle]}>
            {GHOSTS.map((g, i) => {
              const a = (i / GHOSTS.length) * Math.PI * 2 + 0.2;
              const r = S * 0.46;
              return (
                <Upright key={g} spin={spin} style={{ position: 'absolute', left: C + Math.cos(a) * r - 18, top: C + Math.sin(a) * r - 18, borderRadius: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', opacity: 0.8 }}>
                  <Avatar name={g} userId={`ghost_${g}`} size={34} />
                </Upright>
              );
            })}
          </Animated.View>
          {/* your picks, still unconfirmed */}
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, top: 0, width: S, height: S }, innerStyle]}>
            {top3.map((p, i) => {
              const a = (i / Math.max(top3.length, 1)) * Math.PI * 2;
              return (
                <View key={p.id} style={{ position: 'absolute', left: C + Math.cos(a) * S * 0.28 - 22, top: C + Math.sin(a) * S * 0.28 - 22, borderRadius: 24, borderWidth: 2, borderColor: 'rgba(200,255,77,0.55)' }}>
                  <Avatar name={p.name} userId={p.id} size={44} />
                </View>
              );
            })}
          </Animated.View>
          {/* lock: lines out to each pick, double shockwave */}
          {locked ? (
            <>
              <Animated.View entering={FadeIn.duration(260)} pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
                <Svg width={S} height={S}>
                  {top3.map((p, i) => (
                    <Line key={p.id} x1={C} y1={C} x2={C + Math.cos(LOCK[i]) * lockR} y2={C + Math.sin(LOCK[i]) * lockR} stroke={sig.lime} strokeWidth={2} strokeDasharray="5 6" opacity={0.85} />
                  ))}
                </Svg>
              </Animated.View>
              {reduced ? null : (
                <>
                  <Shock size={S * 0.95} delay={0} color={sig.lime} />
                  <Shock size={S * 0.95} delay={170} color="#B9A8FF" />
                </>
              )}
              {top3.map((p, i) => (
                <LockedPick key={p.id} p={p} x={C + Math.cos(LOCK[i]) * lockR} y={C + Math.sin(LOCK[i]) * lockR} delay={reduced ? 0 : 90 + i * 130} />
              ))}
            </>
          ) : null}
          {/* topic chips, drawn above everything */}
          {chips.map((t, i) => (
            <TopicPop key={t} label={t} x={S * CHIP_AT[i][0]} y={S * CHIP_AT[i][1]} delay={reduced ? 0 : 250 + i * 420} gone={locked} />
          ))}
          <Animated.View style={[{ position: 'absolute', left: C - 48, top: C - 48, width: 96, height: 96, borderRadius: 48, padding: 4, backgroundColor: sig.lime, shadowColor: sig.lime, shadowOpacity: 0.9, shadowRadius: 26 }, coreStyle]}>
            <Avatar name={me.name} userId={me.id} size={88} />
          </Animated.View>
        </View>
      </View>

      <View style={{ marginHorizontal: 20, marginBottom: 26, borderRadius: 22, padding: 16, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', gap: 10 }}>
        {SCAN_STEPS.map((s, i) => {
          const done = step > i;
          const active = step === i;
          return (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? sig.lime : 'transparent', borderWidth: done ? 0 : 1.5, borderColor: active ? sig.lime : 'rgba(255,255,255,0.25)' }}>
                {done ? <Icon as={Check} size={14} color="#0B0A12" /> : active ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sig.lime }} /> : null}
              </View>
              <Text style={[type.callout, weight(done || active ? 500 : 400), { color: done ? INK : active ? INK : SUB, flex: 1 }]}>{s}</Text>
              {done ? (
                <Animated.Text entering={FadeIn.duration(250)} style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: sig.lime }}>
                  {i === 0 ? goalLabel(goal).split(' ')[0].toUpperCase() : i === 1 ? `${chips.length} TOPICS` : `${top3.length} PICKS`}
                </Animated.Text>
              ) : null}
            </View>
          );
        })}
        <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden', marginTop: 2 }}>
          <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: sig.lime }, progStyle]} />
        </View>
        <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.1, color: SUB }}>
          {locked ? `CHECKED ${Math.max(pool, top3.length)} LEARNERS · NEW PICKS IN ${daysToRefresh()} ${daysToRefresh() === 1 ? 'DAY' : 'DAYS'}` : 'MATCHING ON TOPICS, FREE TIMES AND LEVEL'}
        </Text>
      </View>
    </View>
  );
}
/** Keeps an orbiting avatar upright by undoing its ring's rotation. */
function Upright({ spin, style, children }: { spin: SharedValue<number>; style: ViewStyle; children: React.ReactNode }) {
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${-spin.value}deg` }] }));
  return <Animated.View style={[style, st]}>{children}</Animated.View>;
}
function Pulse({ size, delay, reduced }: { size: number; delay: number; reduced: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!reduced) t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2200, easing: Easing.out(Easing.quad) }), -1));
  }, [delay, reduced, t]);
  const st = useAnimatedStyle(() => ({ opacity: 0.45 * (1 - t.value), transform: [{ scale: 0.2 + t.value * 0.9 }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: '50%', top: '50%', width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderRadius: size, borderWidth: 1.5, borderColor: sig.lime }, st]} />;
}
/** One-shot ring that blasts out from the centre. */
function Shock({ size, delay, color }: { size: number; delay: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [delay, t]);
  const st = useAnimatedStyle(() => ({ opacity: t.value === 0 ? 0 : 0.95 * (1 - t.value), borderWidth: 6 * (1 - t.value) + 1, transform: [{ scale: 0.15 + t.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: '50%', top: '50%', width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2, borderRadius: size, borderColor: color }, st]} />;
}
function LockedPick({ p, x, y, delay }: { p: StudyPick; x: number; y: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withSpring(1, { damping: 9, stiffness: 170 }));
    const h = setTimeout(() => haptic('tick'), delay);
    return () => clearTimeout(h);
  }, [delay, t]);
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value * 1.6), transform: [{ scale: 0.3 + 0.7 * t.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 50, top: y - 32, width: 100, alignItems: 'center' }, st]}>
      <View style={{ borderRadius: 34, borderWidth: 3, borderColor: sig.lime, shadowColor: sig.lime, shadowOpacity: 0.8, shadowRadius: 14 }}>
        <Avatar name={p.name} userId={p.id} size={58} />
        <View style={{ position: 'absolute', right: -4, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: sig.lime, borderWidth: 2, borderColor: BG, alignItems: 'center', justifyContent: 'center' }}>
          <Icon as={Check} size={12} color="#0B0A12" />
        </View>
      </View>
      <View style={{ marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 9, backgroundColor: 'rgba(8,6,20,0.85)', borderWidth: 1, borderColor: 'rgba(200,255,77,0.45)' }}>
        <Text style={[type.caption, weight(600), { color: INK }]}>{p.name.split(' ')[0]}</Text>
      </View>
    </Animated.View>
  );
}
function TopicPop({ label, x, y, delay, gone }: { label: string; x: number; y: number; delay: number; gone: boolean }) {
  const t = useSharedValue(0);
  const bob = useSharedValue(0);
  useEffect(() => {
    t.value = gone ? withTiming(0, { duration: 260 }) : withDelay(delay, withSpring(1, { damping: 10, stiffness: 180 }));
    bob.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 1100 }), withTiming(0, { duration: 1100 })), -1));
  }, [delay, gone, t, bob]);
  const st = useAnimatedStyle(() => ({ opacity: Math.min(1, t.value), transform: [{ translateY: -5 * bob.value }, { scale: 0.5 + 0.5 * t.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: x - 60, top: y - 15, width: 120, alignItems: 'center' }, st]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, height: 30, borderRadius: 15, backgroundColor: '#1D1748', borderWidth: 1.5, borderColor: sig.lime, shadowColor: sig.lime, shadowOpacity: 0.45, shadowRadius: 10 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: sig.lime }} />
        <Text style={[type.caption, weight(600), { color: '#FFFFFF' }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Animated.View>
  );
}

// ---------------------------------------------------------------- the deck
const WATERMARK: Record<string, string> = { dsa: '{ }', placements: '✓', web: '</>', app: '[ ]', ml: 'λ', cs: '01', exams: '#', system: '=>' };
const hashId = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};
type Fling = (yes: boolean) => void;

function Deck({ picks, pool, onDecide }: { picks: StudyPick[]; pool: number; onDecide: (p: StudyPick, yes: boolean) => void }) {
  const [drag] = useState(() => new RNAnimated.Value(0));
  const flingRef = useRef<Fling | null>(null);
  const [top, next, third] = picks;
  if (!top) {
    return (
      <Animated.View entering={FadeIn.duration(400)} style={{ margin: 20, borderRadius: 26, padding: 22, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', gap: 10 }}>
        <Icon as={Sparkles} size={26} color={sig.lime} />
        <Text style={{ fontSize: 26, lineHeight: 30, letterSpacing: -0.8, color: INK, ...weight(400) }}>
          {pool ? "That's this week's" : "You're"} <Text style={[serifItalic, { fontSize: 30, color: sig.lime }]}>{pool ? 'picks.' : 'early.'}</Text>
        </Text>
        <Text style={[type.body, { color: SUB }]}>
          New people arrive in {daysToRefresh()} {daysToRefresh() === 1 ? 'day' : 'days'}. {pool ? `${pool} ${pool === 1 ? 'person is' : 'people are'} looking for a buddy right now.` : "You're one of the first here. The moment someone studying the same thing joins, they show up. Invite a friend to get it going."}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          <Pill label="Find a Pod" primary onPress={() => router.push('/pods')} />
          <Pill label="Invite a friend" onPress={() => router.push('/ambassadors')} />
        </View>
      </Animated.View>
    );
  }
  const WH = Dimensions.get('window').height;
  const h = Math.max(390, Math.min(600, WH - 300));
  return (
    <Animated.View entering={FadeInDown.duration(420).springify().damping(16)} style={{ paddingHorizontal: 18, paddingTop: 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.3, color: SUB }}>{"THIS WEEK'S PICKS"}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {picks.slice(0, 6).map((p, i) => (
            <View key={p.id} style={{ width: i === 0 ? 18 : 7, height: 7, borderRadius: 4, backgroundColor: i === 0 ? sig.lime : 'rgba(255,255,255,0.3)' }} />
          ))}
          <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1, color: INK, marginLeft: 4 }}>{picks.length} LEFT</Text>
        </View>
      </View>
      <View style={{ height: h + 28, marginTop: 14 }}>
        {third ? <Behind key={third.id + '_b2'} p={third} h={h} level={2} drag={drag} /> : null}
        {next ? <Behind key={next.id + '_b1'} p={next} h={h} level={1} drag={drag} /> : null}
        <SwipeCard key={top.id} p={top} h={h} drag={drag} flingRef={flingRef} onDecide={(yes) => onDecide(top, yes)} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 26, marginTop: 4 }}>
        <RoundBtn label="Not this week" icon={X} onPress={() => flingRef.current?.(false)} />
        <RoundBtn label="Study together" icon={BookOpen} primary onPress={() => flingRef.current?.(true)} />
      </View>
    </Animated.View>
  );
}
/** A card waiting underneath; it grows into place as you drag the top one away. */
function Behind({ p, h, level, drag }: { p: StudyPick; h: number; level: 1 | 2; drag: RNAnimated.Value }) {
  const s0 = level === 1 ? 0.95 : 0.9;
  const s1 = level === 1 ? 1 : 0.95;
  const ty = (s: number, k: number) => (h * (1 - s)) / 2 + k * 13;
  const scale = drag.interpolate({ inputRange: [0, 1], outputRange: [s0, s1] });
  const translateY = drag.interpolate({ inputRange: [0, 1], outputRange: [ty(s0, level), ty(s1, level - 1)] });
  const dim = drag.interpolate({ inputRange: [0, 1], outputRange: level === 1 ? [1, 0] : [1, 1] });
  return (
    <RNAnimated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, transform: [{ translateY }, { scale }] }}>
      <PickCard p={p} h={h} dim={dim} />
    </RNAnimated.View>
  );
}
function Pill({ label, primary, onPress }: { label: string; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ height: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', backgroundColor: primary ? sig.lime : 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: primary ? sig.lime : 'rgba(255,255,255,0.2)' }}>
      <Text style={[type.callout, weight(600), { color: primary ? '#0B0A12' : INK }]}>{label}</Text>
    </Pressable>
  );
}
function RoundBtn({ label, icon, primary, onPress }: { label: string; icon: typeof X; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ alignItems: 'center', gap: 6, transform: [{ scale: pressed ? 0.92 : 1 }] })}>
      <View
        style={{
          width: primary ? 74 : 62,
          height: primary ? 74 : 62,
          borderRadius: 40,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: primary ? sig.lime : 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          borderColor: primary ? sig.lime : 'rgba(255,255,255,0.22)',
          shadowColor: primary ? sig.lime : '#000',
          shadowOpacity: primary ? 0.55 : 0.3,
          shadowRadius: primary ? 18 : 10,
        }}
      >
        <Icon as={icon} size={primary ? 30 : 24} color={primary ? '#0B0A12' : INK} />
      </View>
      <Text style={[type.caption, weight(600), { color: primary ? sig.lime : SUB }]}>{label}</Text>
    </Pressable>
  );
}

const SWIPE = 110;
// Web: stop a mouse drag from selecting the card text instead of moving the card.
const NO_SELECT = { userSelect: 'none', cursor: 'grab' } as unknown as ViewStyle;
function SwipeCard({ p, h, drag, flingRef, onDecide }: { p: StudyPick; h: number; drag: RNAnimated.Value; flingRef: React.RefObject<Fling | null>; onDecide: (yes: boolean) => void }) {
  const [pos] = useState(() => new RNAnimated.ValueXY());
  const [lift] = useState(() => new RNAnimated.Value(0));
  const [gone] = useState(() => new Set<string>());
  const fling = useCallback(
    (yes: boolean) => {
      if (gone.has('x')) return;
      gone.add('x');
      haptic(yes ? 'success' : 'tick');
      RNAnimated.parallel([
        RNAnimated.timing(pos, { toValue: { x: (yes ? 1 : -1) * 560, y: 70 }, duration: 300, easing: REasing.in(REasing.quad), useNativeDriver: false }),
        RNAnimated.timing(lift, { toValue: 1, duration: 120, useNativeDriver: false }),
      ]).start(() => onDecide(yes));
    },
    [pos, lift, gone, onDecide],
  );
  useLayoutEffect(() => {
    drag.setValue(0);
    const id = pos.x.addListener(({ value }) => drag.setValue(Math.min(1, Math.abs(value) / (SWIPE * 1.7))));
    flingRef.current = fling;
    return () => pos.x.removeListener(id);
  }, [pos, drag, flingRef, fling]);
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: () => {
          RNAnimated.spring(lift, { toValue: 1, friction: 6, useNativeDriver: false }).start();
        },
        onPanResponderMove: RNAnimated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > SWIPE || Math.abs(g.vx) > 0.8) fling(g.dx > 0);
          else {
            RNAnimated.parallel([
              RNAnimated.spring(pos, { toValue: { x: 0, y: 0 }, friction: 5, tension: 70, useNativeDriver: false }),
              RNAnimated.spring(lift, { toValue: 0, friction: 6, useNativeDriver: false }),
            ]).start();
          }
        },
      }),
    [pos, lift, fling],
  );
  const rotate = pos.x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-13deg', '0deg', '13deg'] });
  const yesOp = pos.x.interpolate({ inputRange: [16, SWIPE], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOp = pos.x.interpolate({ inputRange: [-SWIPE, -16], outputRange: [1, 0], extrapolate: 'clamp' });
  const yesScale = pos.x.interpolate({ inputRange: [16, SWIPE], outputRange: [0.6, 1], extrapolate: 'clamp' });
  const noScale = pos.x.interpolate({ inputRange: [-SWIPE, -16], outputRange: [1, 0.6], extrapolate: 'clamp' });
  const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });
  return (
    <RNAnimated.View {...pan.panHandlers} style={[NO_SELECT, { position: 'absolute', left: 0, right: 0, top: 0, height: h, transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }, { scale }] }]}>
      <PickCard p={p} h={h} />
      <RNAnimated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 28, borderWidth: 3, borderColor: sig.lime, backgroundColor: 'rgba(200,255,77,0.10)', opacity: yesOp }} />
      <RNAnimated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 28, borderWidth: 3, borderColor: 'rgba(255,255,255,0.75)', backgroundColor: 'rgba(8,6,20,0.25)', opacity: noOp }} />
      <RNAnimated.View pointerEvents="none" style={{ position: 'absolute', bottom: 132, left: 18, opacity: yesOp, transform: [{ rotate: '-7deg' }, { scale: yesScale }] }}>
        <Stamp text="STUDY TOGETHER" icon={BookOpen} bg={sig.lime} />
      </RNAnimated.View>
      <RNAnimated.View pointerEvents="none" style={{ position: 'absolute', bottom: 132, right: 18, opacity: noOp, transform: [{ rotate: '7deg' }, { scale: noScale }] }}>
        <Stamp text="NOT THIS WEEK" icon={X} bg="#FFFFFF" />
      </RNAnimated.View>
    </RNAnimated.View>
  );
}
function Stamp({ text, icon, bg }: { text: string; icon: typeof X; bg: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, paddingHorizontal: 16, height: 44, backgroundColor: bg, borderWidth: 3, borderColor: BG, shadowColor: bg, shadowOpacity: 0.7, shadowRadius: 16 }}>
      <Icon as={icon} size={20} color="#0B0A12" />
      <Text style={{ fontFamily: mono, fontSize: 17, letterSpacing: 1.4, color: '#0B0A12', ...weight(600) }}>{text}</Text>
    </View>
  );
}
function PickCard({ p, h, dim }: { p: StudyPick; h: number; dim?: RNAnimated.AnimatedInterpolation<number> }) {
  const [c1, c2] = CARD_COLS[hashId(p.id) % CARD_COLS.length];
  const fit = Math.max(1, Math.min(5, Math.round(p.score / 4.5)));
  const fitWord = fit >= 5 ? 'Great fit' : fit >= 4 ? 'Strong fit' : fit >= 3 ? 'Good fit' : 'Worth a try';
  const gid = p.id.replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={{ height: h, borderRadius: 28, backgroundColor: c2, shadowColor: c1, shadowOpacity: 0.6, shadowRadius: 26, shadowOffset: { width: 0, height: 14 }, elevation: 12 }}>
      <View style={{ flex: 1, borderRadius: 28, overflow: 'hidden' }}>
        <Svg style={{ position: 'absolute' }} width="100%" height="100%">
          <Defs>
            <LinearGradient id={`pc${gid}`} x1="0" y1="0" x2="0.45" y2="1">
              <Stop offset="0" stopColor={c1} />
              <Stop offset="1" stopColor={c2} />
            </LinearGradient>
            <LinearGradient id={`pl${gid}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0.2" />
              <Stop offset="0.32" stopColor="#FFFFFF" stopOpacity="0" />
            </LinearGradient>
            <RadialGradient id={`pr${gid}`} cx="92%" cy="4%" r="60%">
              <Stop offset="0" stopColor={sig.lime} stopOpacity="0.26" />
              <Stop offset="1" stopColor={sig.lime} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#pc${gid})`} />
          <Rect width="100%" height="100%" fill={`url(#pr${gid})`} />
          <Rect width="100%" height="100%" fill={`url(#pl${gid})`} />
        </Svg>
        <Text pointerEvents="none" style={{ position: 'absolute', right: -6, bottom: 70, fontFamily: mono, fontSize: 170, lineHeight: 190, color: 'rgba(255,255,255,0.07)', ...weight(600) }}>
          {WATERMARK[p.goal] ?? '{ }'}
        </Text>
        <View style={{ flex: 1, padding: 22 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ borderRadius: 34, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)' }}>
              <Avatar name={p.name} userId={p.id} size={60} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={[{ fontSize: 21, lineHeight: 25, letterSpacing: -0.4, color: '#FFFFFF' }, weight(600)]}>{p.name}</Text>
              <Text style={[type.footnote, { color: 'rgba(255,255,255,0.78)' }]}>@{p.username}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
            <Badge text={levelLabel(p.level)} />
            {p.college ? <Badge text={p.college} lime={p.same_college} /> : null}
          </View>

          <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.4, color: 'rgba(255,255,255,0.72)', marginTop: 22 }}>WHY YOU TWO</Text>
          <Text style={{ fontSize: 26, lineHeight: 31, letterSpacing: -0.9, color: '#FFFFFF', marginTop: 6, ...weight(600) }}>{cap(matchReason(p))}.</Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
            <Tag label={goalLabel(p.goal)} strong />
            {p.topics.slice(0, 5).map((t) => (
              <Tag key={t} label={t} lime={p.shared_topics.includes(t)} />
            ))}
          </View>

          <View style={{ marginTop: 'auto', gap: 9 }}>
            {p.note ? (
              <View style={{ borderRadius: 16, padding: 12, backgroundColor: 'rgba(0,0,0,0.22)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' }}>
                <Text style={[type.callout, { color: '#FFFFFF', fontStyle: 'italic' }]} numberOfLines={3}>
                  “{p.note}”
                </Text>
              </View>
            ) : null}
            <Row icon={Clock} text={p.slots.length ? p.slots.map(slotLabel).join(' · ') : 'Flexible'} />
            {p.languages.length ? <Row icon={Languages} text={p.languages.join(' · ')} /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.2, color: 'rgba(255,255,255,0.75)', marginRight: 3 }}>STUDY FIT</Text>
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} style={{ flex: 1, maxWidth: 26, height: 7, borderRadius: 4, backgroundColor: i < fit ? sig.lime : 'rgba(255,255,255,0.22)' }} />
              ))}
              <Text style={[type.caption, weight(600), { color: sig.lime, marginLeft: 6 }]}>{fitWord}</Text>
            </View>
          </View>
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }} />
        {dim ? <RNAnimated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8,6,20,0.42)', opacity: dim }} /> : null}
      </View>
    </View>
  );
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function Badge({ text, lime }: { text: string; lime?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, backgroundColor: lime ? 'rgba(200,255,77,0.2)' : 'rgba(0,0,0,0.24)', borderWidth: 1, borderColor: lime ? 'rgba(200,255,77,0.7)' : 'rgba(255,255,255,0.18)' }}>
      {lime ? <Icon as={Check} size={11} color={sig.lime} /> : null}
      <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 0.9, color: lime ? sig.lime : '#FFFFFF' }}>{text.toUpperCase()}</Text>
    </View>
  );
}
function Tag({ label, strong, lime }: { label: string; strong?: boolean; lime?: boolean }) {
  return (
    <View style={{ borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: lime ? sig.lime : strong ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.2)', borderWidth: lime || strong ? 0 : 1, borderColor: 'rgba(255,255,255,0.3)' }}>
      <Text style={[type.caption, weight(lime ? 600 : 500), { color: lime ? '#0B0A12' : '#FFFFFF' }]}>{lime ? `✓ ${label}` : label}</Text>
    </View>
  );
}
function Row({ icon, text }: { icon: typeof X; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Icon as={icon} size={15} color="rgba(255,255,255,0.85)" />
      <Text style={[type.footnote, { color: 'rgba(255,255,255,0.92)', flex: 1 }]}>{text}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- your buddies
function Buddies({ rows, onMessage, onLog, onEnd }: { rows: StudyState['buddies']; onMessage: (id: string) => void; onLog: (id: string) => void; onEnd: (id: string) => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  if (!rows.length) return null;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <View style={{ marginTop: 30, paddingHorizontal: 20, gap: 12 }}>
      <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.3, color: SUB }}>YOUR STUDY BUDDIES</Text>
      {rows.map((b) => {
        const done = b.last_session === today;
        return (
          <View key={b.id} style={{ borderRadius: 20, padding: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar name={b.name} userId={b.buddy} size={48} onPress={() => router.push(`/profile/${b.buddy}`)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.bodyMedium, { color: INK }]} numberOfLines={1}>
                  {b.name}
                </Text>
                <Text style={[type.footnote, { color: SUB }]} numberOfLines={1}>
                  {b.goal ? goalLabel(b.goal) : 'Studying'} · {b.sessions} {b.sessions === 1 ? 'session' : 'sessions'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 30, borderRadius: 15, backgroundColor: b.streak ? 'rgba(255,138,61,0.18)' : 'rgba(255,255,255,0.08)' }}>
                <Icon as={Flame} size={15} color={b.streak ? '#FF8A3D' : SUB} />
                <Text style={[type.callout, weight(600), { color: b.streak ? '#FFB27A' : SUB }]}>{b.streak}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => onMessage(b.buddy)} accessibilityRole="button" style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: sig.lime, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
                <Icon as={MessageCircle} size={16} color="#0B0A12" />
                <Text style={[type.callout, weight(600), { color: '#0B0A12' }]}>Message</Text>
              </Pressable>
              <Pressable
                onPress={() => !done && onLog(b.id)}
                accessibilityRole="button"
                accessibilityState={{ disabled: done }}
                style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon as={Check} size={16} color={done ? sig.lime : INK} />
                <Text style={[type.callout, weight(500), { color: done ? sig.lime : INK }]}>{done ? 'Studied today' : 'We studied today'}</Text>
              </Pressable>
            </View>
            {confirm === b.id ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[type.footnote, { color: SUB, flex: 1 }]}>End this buddy? No hard feelings, you both get new picks.</Text>
                <Button title="End" small variant="secondary" onPress={() => { setConfirm(null); onEnd(b.id); }} />
                <Button title="Keep" small onPress={() => setConfirm(null)} />
              </View>
            ) : (
              <Pressable onPress={() => setConfirm(b.id)} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
                <Text style={[type.caption, { color: SUB }]}>Not working out? End buddy</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- the match moment
// The two of you accelerate into each other, squash on impact, the screen kicks, a flash and two shockwaves
// go out, code tiles and confetti burst behind the title, then the plan for your first session slides up.
function MatchMoment({ me, buddy, onMessage, onClose }: { me: { id: string; name: string }; buddy: StudyPick; onMessage: () => void; onClose: () => void }) {
  const reduced = useReducedMotion();
  const WW = Math.min(Dimensions.get('window').width, 480);
  const bg = useSharedValue(0);
  const left = useSharedValue(reduced ? 0 : 1);
  const right = useSharedValue(reduced ? 0 : 1);
  const squash = useSharedValue(0);
  const flash = useSharedValue(0);
  const shake = useSharedValue(0);
  const rays = useSharedValue(0);
  const badge = useSharedValue(reduced ? 1 : 0);
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    bg.value = withTiming(1, { duration: 220 });
    if (reduced) return;
    rays.value = withRepeat(withTiming(360, { duration: 26000, easing: Easing.linear }), -1);
    left.value = withDelay(150, withTiming(0, { duration: 340, easing: Easing.in(Easing.cubic) }));
    right.value = withDelay(150, withTiming(0, { duration: 340, easing: Easing.in(Easing.cubic) }));
    const t = setTimeout(() => {
      haptic('thud');
      setBurst(true);
      squash.value = withSequence(withTiming(1, { duration: 60 }), withSpring(0, { damping: 5, stiffness: 260 }));
      flash.value = withSequence(withTiming(1, { duration: 50 }), withTiming(0, { duration: 450 }));
      shake.value = withSequence(withTiming(-10, { duration: 40 }), withTiming(9, { duration: 55 }), withTiming(-6, { duration: 55 }), withTiming(4, { duration: 55 }), withTiming(0, { duration: 60 }));
      badge.value = withDelay(140, withSequence(withSpring(1.3, { damping: 6 }), withSpring(1)));
      setTimeout(() => haptic('success'), 180);
    }, 490);
    return () => clearTimeout(t);
  }, [reduced, bg, left, right, squash, flash, shake, rays, badge]);
  const bgStyle = useAnimatedStyle(() => ({ opacity: bg.value }));
  const raysStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rays.value}deg` }] }));
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const lStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -50 - left.value * WW * 0.75 }, { rotate: `${-7 - left.value * 25}deg` }, { scaleX: 1 - 0.12 * squash.value }, { scaleY: 1 + 0.08 * squash.value }] }));
  const rStyle = useAnimatedStyle(() => ({ transform: [{ translateX: 50 + right.value * WW * 0.75 }, { rotate: `${7 + right.value * 25}deg` }, { scaleX: 1 - 0.12 * squash.value }, { scaleY: 1 + 0.08 * squash.value }] }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value, transform: [{ scale: 0.4 + flash.value * 1.4 }] }));
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badge.value }], opacity: Math.min(1, badge.value) }));
  const slots = buddy.shared_slots.length ? buddy.shared_slots : buddy.slots.slice(0, 3);
  const [slot, setSlot] = useState<string | null>(slots[0] ?? null);
  const topic = buddy.shared_topics[0] ?? buddy.topics[0];
  const first = buddy.name.split(' ')[0];
  const RAY = WW * 1.5;
  const bits = useMemo(() => Array.from({ length: 44 }, (_, i) => i), []);

  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: '#0A0818' }, bgStyle]}>
      <Svg style={{ position: 'absolute' }} width="100%" height="100%">
        <Defs>
          <RadialGradient id="mmglow" cx="50%" cy="36%" r="62%">
            <Stop offset="0" stopColor="#6D4BFF" stopOpacity="0.85" />
            <Stop offset="0.45" stopColor="#2A1C8F" stopOpacity="0.45" />
            <Stop offset="1" stopColor="#0A0818" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#mmglow)" />
      </Svg>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ alignItems: 'flex-end', paddingHorizontal: 6 }}>
          <IconBtn icon={X} label="Close" onPress={onClose} />
        </View>
        <Animated.View style={[{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 }, shakeStyle]}>
          <Animated.Text entering={FadeIn.delay(560).duration(300)} style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.6, color: sig.lime }}>
            MATCHED ON {goalLabel(buddy.goal).toUpperCase()}
          </Animated.Text>
          <View style={{ height: 220, width: '100%', alignItems: 'center', justifyContent: 'center', marginTop: 6 }}>
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: RAY, height: RAY }, raysStyle]}>
              <Svg width={RAY} height={RAY}>
                {Array.from({ length: 16 }, (_, i) => {
                  const a0 = (i / 16) * Math.PI * 2;
                  return <Path key={i} d={wedge(RAY / 2, RAY / 2, RAY / 2, a0, a0 + Math.PI / 22)} fill={i % 2 ? '#B9A8FF' : sig.lime} opacity={i % 2 ? 0.07 : 0.06} />;
                })}
              </Svg>
            </Animated.View>
            {burst && !reduced ? (
              <>
                <Shock size={200} delay={0} color={sig.lime} />
                <Shock size={200} delay={150} color="#B9A8FF" />
                {bits.map((i) => (
                  <Confetto key={i} i={i} />
                ))}
              </>
            ) : null}
            <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFFFFF', shadowColor: '#FFFFFF', shadowOpacity: 1, shadowRadius: 40 }, flashStyle]} />
            <Animated.View style={[{ position: 'absolute' }, lStyle]}>
              <View style={{ borderRadius: 66, borderWidth: 5, borderColor: '#FFFFFF', shadowColor: '#8F73FF', shadowOpacity: 1, shadowRadius: 24 }}>
                <Avatar name={me.name} userId={me.id} size={118} />
              </View>
            </Animated.View>
            <Animated.View style={[{ position: 'absolute' }, rStyle]}>
              <View style={{ borderRadius: 66, borderWidth: 5, borderColor: sig.lime, shadowColor: sig.lime, shadowOpacity: 0.9, shadowRadius: 24 }}>
                <Avatar name={buddy.name} userId={buddy.id} size={118} />
              </View>
            </Animated.View>
            <Animated.View style={[{ position: 'absolute', bottom: 14, width: 54, height: 54, borderRadius: 27, backgroundColor: sig.lime, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#0A0818', shadowColor: sig.lime, shadowOpacity: 0.9, shadowRadius: 16 }, badgeStyle]}>
              <Icon as={BookOpen} size={24} color="#0B0A12" />
            </Animated.View>
          </View>
          <View style={{ alignItems: 'center', marginTop: 6 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {['You', 'two', 'are'].map((w, i) => (
                <Animated.Text key={w} entering={FadeInDown.delay(640 + i * 90).duration(380).springify().damping(14)} style={{ fontSize: 40, lineHeight: 46, letterSpacing: -1.5, color: INK, ...weight(500) }}>
                  {w}
                </Animated.Text>
              ))}
            </View>
            <Animated.Text entering={FadeInDown.delay(940).duration(460).springify().damping(11)} style={[serifItalic, { fontSize: 52, lineHeight: 58, color: sig.lime, textShadowColor: 'rgba(200,255,77,0.55)', textShadowRadius: 22 }]}>
              study buddies.
            </Animated.Text>
          </View>
          <Animated.Text entering={FadeIn.delay(1150).duration(400)} style={[type.body, { color: '#D6D1F2', textAlign: 'center', marginTop: 8 }]}>
            {cap(matchReason(buddy))}.
          </Animated.Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(1250).duration(520).springify().damping(16)} style={{ marginHorizontal: 16, marginBottom: 14, borderRadius: 26, padding: 18, backgroundColor: '#17132F', borderWidth: 1, borderColor: 'rgba(200,255,77,0.28)', gap: 12, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flexDirection: 'row' }}>
              <View style={{ borderRadius: 16, borderWidth: 2, borderColor: '#17132F' }}>
                <Avatar name={me.name} userId={me.id} size={28} />
              </View>
              <View style={{ marginLeft: -10, borderRadius: 16, borderWidth: 2, borderColor: '#17132F' }}>
                <Avatar name={buddy.name} userId={buddy.id} size={28} />
              </View>
            </View>
            <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.3, color: INK, flex: 1 }}>PLAN YOUR FIRST SESSION</Text>
          </View>
          {slots.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {slots.map((s) => (
                <Chip
                  key={s}
                  small
                  label={slotLabel(s)}
                  on={slot === s}
                  onPress={() => {
                    haptic('tick');
                    setSlot(s);
                  }}
                />
              ))}
            </View>
          ) : null}
          {topic ? (
            <Text style={[type.callout, { color: '#D6D1F2' }]}>
              Start with <Text style={[weight(600), { color: INK }]}>2 problems on {topic}</Text>, 45 minutes, then explain one to each other.
            </Text>
          ) : null}
          <Pressable onPress={onMessage} accessibilityRole="button" style={({ pressed }) => ({ height: 54, borderRadius: 27, backgroundColor: sig.lime, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.97 : 1 }], shadowColor: sig.lime, shadowOpacity: 0.5, shadowRadius: 16 })}>
            <Icon as={MessageCircle} size={18} color="#0B0A12" />
            <Text style={[{ fontSize: 16, color: '#0B0A12' }, weight(600)]}>
              Message {first}
              {slot ? ` about ${slotLabel(slot).toLowerCase()}` : ''}
            </Text>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Icon as={Flame} size={14} color="#FF8A3D" />
              <Text style={[type.caption, { color: SUB }]}>Your buddy streak starts at your first session.</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" style={{ paddingVertical: 6, paddingLeft: 10 }}>
              <Text style={[type.callout, weight(600), { color: INK }]}>Back to picks</Text>
            </Pressable>
          </View>
        </Animated.View>
      </SafeAreaView>
    </Animated.View>
  );
}
const CONFETTI_COLS = [sig.lime, '#FFFFFF', '#B9A8FF', '#7CF5D2', '#FF8AC8', '#FFD25A'];
/** A code tile or a scrap of confetti flung out of the collision, falling with gravity. */
function Confetto({ i }: { i: number }) {
  const t = useSharedValue(0);
  const [m] = useState(() => {
    const tile = i < 14;
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7;
    return {
      tile,
      text: GLYPHS[i % GLYPHS.length],
      a,
      d: (tile ? 120 : 140) + Math.random() * 150,
      spin: (Math.random() - 0.5) * (tile ? 300 : 900),
      col: CONFETTI_COLS[i % CONFETTI_COLS.length],
      w: tile ? 0 : 5 + Math.random() * 6,
      h: tile ? 0 : 9 + Math.random() * 9,
      dur: 1500 + Math.random() * 700,
    };
  });
  useEffect(() => {
    t.value = withTiming(1, { duration: m.dur, easing: Easing.out(Easing.quad) });
  }, [t, m.dur]);
  const st = useAnimatedStyle(() => ({
    opacity: t.value < 0.65 ? 1 : 1 - (t.value - 0.65) / 0.35,
    transform: [{ translateX: Math.cos(m.a) * m.d * t.value }, { translateY: Math.sin(m.a) * m.d * t.value + 260 * t.value * t.value }, { rotate: `${m.spin * t.value}deg` }, { scale: 0.5 + 0.5 * Math.min(1, t.value * 5) }],
  }));
  if (m.tile) {
    return (
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', paddingHorizontal: 8, height: 28, borderRadius: 8, justifyContent: 'center', backgroundColor: m.col, shadowColor: m.col, shadowOpacity: 0.8, shadowRadius: 8 }, st]}>
        <Text style={{ fontFamily: mono, fontSize: 13, color: '#0B0A12', ...weight(600) }}>{m.text}</Text>
      </Animated.View>
    );
  }
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: m.w, height: m.h, borderRadius: 2, backgroundColor: m.col }, st]} />;
}
