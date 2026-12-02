// Skill Check (docs/ui-motion-spec.md "Skill Check"): 10 questions, 45 s each, scored on the server.
// Results are honest but never shaming: strengths + "areas to strengthen", each paired with a next step.
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccentTitle, Button, Chip, Icon, MonoLabel, PressableScale } from '../components/ui';
import { offerMentor, QuizResult, QuizStart, setLearningCurve, startSkillCheck, submitSkillCheck } from '../data/learning';
import { STACKS } from '../data/seed';
import { useMe, useStore } from '../data/store';
import { haptic, winPattern } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';

type Phase = 'pick' | 'quiz' | 'result' | 'curve' | 'mentor' | 'done';
const LEVEL_NEXT: Record<string, string> = {
  Explorer: 'Builder',
  Builder: 'Shipper',
  Shipper: 'Expert',
  Expert: 'Elite',
};

export default function SkillCheck() {
  const { mode, actions } = useStore();
  const me = useMe();
  const [phase, setPhase] = useState<Phase>('pick');
  const [stack, setStack] = useState(me.stack.find((s) => STACKS.includes(s)) ?? 'React');
  const [quiz, setQuiz] = useState<QuizStart | null>(null);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [deadline, setDeadline] = useState(0);
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const bar = useSharedValue(1);
  const barStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: bar.value }] }));

  const q = quiz?.questions[i];
  const submit = async (final: Record<string, number>) => {
    if (!quiz) return;
    clearInterval(timer.current);
    setBusy(true);
    try {
      const r = await submitSkillCheck(quiz.attempt_id, final);
      setResult(r);
      setPhase('result');
      winPattern();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  /** Starts the 45-second clock for the current question (called from event handlers, not effects). */
  const startClock = (secs: number) => {
    setDeadline(Date.now() + secs * 1000);
    setTick(Date.now());
    bar.set(1);
    bar.set(withTiming(0, { duration: secs * 1000, easing: Easing.linear }));
  };
  const next = (picked?: number) => {
    if (!quiz || !q) return;
    const a = picked === undefined ? answers : { ...answers, [q.id]: picked };
    setAnswers(a);
    if (i + 1 >= quiz.questions.length) submit(a);
    else {
      setI(i + 1);
      startClock(quiz.seconds_per_question);
    }
  };
  const left = Math.max(0, Math.ceil((deadline - tick) / 1000));

  // Ticks twice a second; when time runs out the question counts as unanswered and we move on.
  const nextRef = useRef(next);
  const deadlineRef = useRef(deadline);
  useEffect(() => {
    nextRef.current = next;
    deadlineRef.current = deadline;
  });
  useEffect(() => {
    if (phase !== 'quiz') return;
    timer.current = setInterval(() => {
      const n = Date.now();
      setTick(n);
      if (deadlineRef.current && n >= deadlineRef.current) {
        deadlineRef.current = n + 60_000; // guard against double-advance before the next render
        haptic('warning');
        nextRef.current();
      }
    }, 500);
    return () => clearInterval(timer.current);
  }, [phase]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/learn'));
  const name = (id: string) => result?.topics.find((x) => x.topic === id)?.name ?? id;

  if (mode !== 'cloud') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20, gap: 14 }}>
        <Pressable onPress={back} style={{ width: 40, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <AccentTitle text="Skill" accent="Check." />
        <Text style={[type.body, { color: c.sub }]}>The Skill Check is scored on our server, so it needs a real account. Sign up with email or Google to take it.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingBottom: 30, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={back} style={{ width: 40, height: 44, marginLeft: -8, justifyContent: 'center' }} accessibilityLabel="Close">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <MonoLabel>{phase === 'quiz' && quiz ? `Question ${i + 1} of ${quiz.questions.length}` : 'Skill Check'}</MonoLabel>
          <View style={{ width: 40 }} />
        </View>

        {phase === 'pick' ? (
          <View style={{ flex: 1, gap: 16, paddingTop: 18 }}>
            <AccentTitle text="Find your" accent="level." />
            <Text style={[type.body, { color: c.sub, lineHeight: 22 }]}>
              10 questions, 45 seconds each: 7 from your stack, 3 general. You get a level, your strengths and the areas to work on next. Retake every 14 days.
            </Text>
            <MonoLabel style={{ marginTop: 10 }}>Which stack?</MonoLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {STACKS.map((s) => (
                <Chip key={s} label={s} selected={stack === s} onPress={() => setStack(s)} />
              ))}
            </View>
            {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
            <View style={{ flex: 1, minHeight: 20 }} />
            <Button
              title="Start"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                setErr(null);
                try {
                  const qz = await startSkillCheck(stack);
                  setQuiz(qz);
                  setI(0);
                  setAnswers({});
                  setPhase('quiz');
                  startClock(qz.seconds_per_question);
                  haptic('tap');
                } catch (e) {
                  setErr(e instanceof Error ? e.message : String(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
          </View>
        ) : null}

        {phase === 'quiz' && q ? (
          <View style={{ flex: 1, gap: 14, paddingTop: 10 }}>
            <View style={{ height: 3, borderRadius: 2, backgroundColor: c.s2, overflow: 'hidden' }}>
              <Animated.View style={[{ height: 3, backgroundColor: left <= 10 ? c.danger : c.ac, transformOrigin: 'left' }, barStyle]} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <MonoLabel>{q.topic_name}</MonoLabel>
              <Text style={{ fontFamily: mono, fontSize: 12, color: left <= 10 ? c.danger : c.sub }}>0:{String(Math.max(0, left)).padStart(2, '0')}</Text>
            </View>
            <Text style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: c.tx, ...weight(400) }}>{q.prompt}</Text>
            {q.code ? (
              <View style={{ borderRadius: 14, backgroundColor: '#0D0D10', padding: 14, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.14)' }}>
                <Text style={{ fontFamily: mono, fontSize: 13, lineHeight: 20, color: '#E4E4E7' }}>{q.code}</Text>
              </View>
            ) : null}
            <View style={{ gap: 8, marginTop: 4 }}>
              {q.options.map((o, k) => (
                <PressableScale
                  key={k}
                  disabled={busy}
                  onPress={() => {
                    haptic('tick');
                    next(k);
                  }}
                  accessibilityRole="button"
                  style={{ minHeight: 52, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center', backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}
                >
                  <Text style={[type.body, { color: c.tx }]}>{o}</Text>
                </PressableScale>
              ))}
            </View>
            <Pressable onPress={() => next()} style={{ alignSelf: 'center', padding: 12 }}>
              <Text style={[type.footnote, { color: c.sub }]}>Skip this one</Text>
            </Pressable>
            {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
          </View>
        ) : null}

        {phase === 'result' && result ? (
          <View style={{ flex: 1, gap: 16, paddingTop: 14 }}>
            <View style={{ borderRadius: 28, padding: 22, backgroundColor: sig.violet, gap: 6 }}>
              <MonoLabel color="rgba(255,255,255,0.75)">{stack} · your level</MonoLabel>
              <Text style={{ fontSize: 44, letterSpacing: -1.8, color: '#FFFFFF', ...weight(400) }}>{result.level}</Text>
              <Text style={[type.callout, { color: sig.onVioletSub }]}>
                {result.correct} of {result.total} today.{' '}
                {result.level === 'Expert' ? 'Top tier. Consider mentoring others.' : `${LEVEL_NEXT[result.level]} is next.`}
              </Text>
            </View>
            {result.strengths.length ? (
              <View style={{ gap: 8 }}>
                <MonoLabel>Strengths</MonoLabel>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {result.strengths.map((s) => (
                    <View key={s} style={{ borderRadius: 15, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: c.s2 }}>
                      <Text style={[type.footnote, { color: c.tx }]}>strong in {name(s)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            <View style={{ gap: 8 }}>
              <MonoLabel>Areas to strengthen</MonoLabel>
              {result.weak.length ? (
                <>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {result.weak.map((s) => (
                      <View key={s} style={{ borderRadius: 15, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 0.5, borderColor: c.bd }}>
                        <Text style={[type.footnote, { color: c.tx }]}>{name(s)}</Text>
                      </View>
                    ))}
                  </View>
                  <Text style={[type.callout, { color: c.sub }]}>You&apos;re weak in these right now. 15 minutes a day on them moves you up.</Text>
                </>
              ) : (
                <Text style={[type.callout, { color: c.sub }]}>Nothing stood out as weak today. Push for the next level.</Text>
              )}
            </View>
            <Text style={[type.footnote, { color: c.sub }]}>You&apos;ve also joined a Skill Pod with people at the same {stack} level.</Text>
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button title="Continue" onPress={() => setPhase(result.weak.length ? 'curve' : result.strengths.length ? 'mentor' : 'done')} />
          </View>
        ) : null}

        {phase === 'curve' && result ? (
          <View style={{ flex: 1, gap: 14, paddingTop: 18 }}>
            <AccentTitle text="Want a learning" accent="curve?" />
            <Text style={[type.body, { color: c.sub, lineHeight: 22 }]}>
              We&apos;ll put you in Learning Pods for {result.weak.slice(0, 3).map(name).join(', ')}. Each has a mentor, sub-mentors, weekly tasks and live classes.
            </Text>
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button
              title="Yes, put me in"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  const r = await setLearningCurve(true);
                  setOutcome(r.map((x) => (x.status === 'joined' ? `Joined the ${name(x.topic)} Learning Pod` : `On the waitlist for ${name(x.topic)}`)));
                  haptic('success');
                  setPhase(result.strengths.length ? 'mentor' : 'done');
                } catch (e) {
                  setErr(e instanceof Error ? e.message : String(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
            <Button title="Not now" variant="secondary" onPress={() => setPhase(result.strengths.length ? 'mentor' : 'done')} />
            {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
          </View>
        ) : null}

        {phase === 'mentor' && result ? (
          <View style={{ flex: 1, gap: 14, paddingTop: 18 }}>
            <AccentTitle text="Help others" accent="grow?" />
            <Text style={[type.body, { color: c.sub, lineHeight: 22 }]}>
              You&apos;re strong in {result.strengths.map(name).join(', ')}. Sub-mentors answer doubts and run practice in a Learning Pod; mentors with 300+ Rep at Shipper level or above lead one and teach live classes.
            </Text>
            <Text style={[type.footnote, { color: c.sub }]}>Perks: Mentor title and badge, +30 Rep per class, featured to companies, mentor-only room, early access to hackathons.</Text>
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button
              title="Yes, I'll help"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  const r = await offerMentor(result.strengths);
                  setOutcome((o) => [
                    ...o,
                    ...r.map((x) =>
                      x.role === 'mentor' ? `Mentor of a ${name(x.topic)} Learning Pod` : x.role === 'submentor' ? `Sub-mentor in ${name(x.topic)}` : `Offered to help with ${name(x.topic)}`,
                    ),
                  ]);
                  haptic('success');
                  setPhase('done');
                } catch (e) {
                  setErr(e instanceof Error ? e.message : String(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
            <Button title="Maybe later" variant="secondary" onPress={() => setPhase('done')} />
            {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
          </View>
        ) : null}

        {phase === 'done' ? (
          <View style={{ flex: 1, gap: 14, paddingTop: 18 }}>
            <AccentTitle text="You're" accent="set." />
            {outcome.length ? (
              outcome.map((o) => (
                <Text key={o} style={[type.body, { color: c.tx }]}>
                  · {o}
                </Text>
              ))
            ) : (
              <Text style={[type.body, { color: c.sub }]}>Your level is on your builder card. Learning Pods are open to join any time from Learn.</Text>
            )}
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button
              title="Go to Learn"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                await actions.reloadCloud();
                setBusy(false);
                router.replace('/learn');
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
