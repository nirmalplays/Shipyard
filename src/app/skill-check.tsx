// Skill Check and practice tests. Questions are written fresh for every attempt by the "assess" Edge Function (Grok):
// hard multiple choice, short written answers and a coding task, graded on the server. Pick up to 3 topics from the
// full catalogue. A Skill Check sets your level (every 14 days) and seats you in a Pod per topic; practice is any time.
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccentTitle, Button, Chip, Icon, MonoLabel, PressableScale } from '../components/ui';
import {
  AssessMode,
  AssessResult,
  AssessTest,
  loadTopicCatalogue,
  offerMentor,
  setLearningCurve,
  startAssessment,
  submitAssessment,
  TopicFull,
} from '../data/learning';
import { certifiedTopics } from '../data/growth';
import { useMe, useStore } from '../data/store';
import { haptic, winPattern } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';

type Phase = 'pick' | 'building' | 'test' | 'grading' | 'result' | 'review' | 'curve' | 'mentor' | 'done';
const LEVEL_NEXT: Record<string, string> = { Explorer: 'Builder', Builder: 'Shipper', Shipper: 'Expert', Expert: 'Elite' };
const KIND_LABEL = { mcq: 'Multiple choice', short: 'Written answer', code: 'Write the code' } as const;

function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export default function SkillCheck() {
  const { mode: storeMode, actions } = useStore();
  const me = useMe();
  // Opened from the Career Playground: /skill-check?mode=practice|role&topics=a,b&auto=1&from=playground
  const params = useLocalSearchParams<{ mode?: string; topics?: string; auto?: string; from?: string }>();
  const fromPlayground = params.from === 'playground';
  const [phase, setPhase] = useState<Phase>('pick');
  const [catalogue, setCatalogue] = useState<TopicFull[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [kind, setKind] = useState<AssessMode>(params.mode === 'practice' || params.mode === 'role' ? params.mode : 'skill');
  const [test, setTest] = useState<AssessTest | null>(null);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | string>>({});
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [result, setResult] = useState<AssessResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  // Topics with a certified question bank: the only ones a Skill Check (certificate) can be taken in.
  const [certified, setCertified] = useState<string[] | null>(null);
  const single = kind === 'skill';

  useEffect(() => {
    if (storeMode !== 'cloud') return;
    Promise.all([loadTopicCatalogue(), certifiedTopics().catch(() => [] as string[])])
      .then(([ts, cert]) => {
        setCatalogue(ts);
        setCertified(cert);
        const mine = me.stack.map((s) => s.toLowerCase());
        const asked = (params.topics ?? '').split(',').filter((t) => ts.some((x) => x.id === t) && (kind !== 'skill' || cert.includes(t)));
        setPicked((p) =>
          p.length ? p : asked.length ? asked.slice(0, kind === 'skill' ? 1 : 3) : ts.filter((t) => t.stacks.some((s) => mine.includes(s.toLowerCase())) && (kind !== 'skill' || cert.includes(t.id))).slice(0, kind === 'skill' ? 1 : 2).map((t) => t.id),
        );
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [storeMode, me.stack, params.topics, kind]);

  const groups = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const m = new Map<string, TopicFull[]>();
    for (const t of catalogue ?? []) {
      if (f && !t.name.toLowerCase().includes(f) && !t.category.toLowerCase().includes(f)) continue;
      if (single && certified && !certified.includes(t.id)) continue;
      m.set(t.category, [...(m.get(t.category) ?? []), t]);
    }
    return [...m.entries()];
  }, [catalogue, filter, single, certified]);
  const topicName = (id: string) => test?.topic_names?.[id] ?? catalogue?.find((t) => t.id === id)?.name ?? id;

  // ---------------------------------------------------------------- timer
  const submitRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (phase !== 'test') return;
    const h = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (endsAt && n >= endsAt) {
        clearInterval(h);
        haptic('warning');
        submitRef.current();
      }
    }, 1000);
    return () => clearInterval(h);
  }, [phase, endsAt]);
  const left = Math.max(0, Math.round((endsAt - now) / 1000));

  const begin = async () => {
    setBusy(true);
    setErr(null);
    setPhase('building');
    try {
      const t = await startAssessment(kind, picked);
      setTest(t);
      setI(0);
      setAnswers({});
      const n = Date.now();
      setNow(n);
      setEndsAt(n + t.seconds_left * 1000);
      setPhase('test');
      haptic('tap');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase('pick');
    } finally {
      setBusy(false);
    }
  };

  // Auto-start when the Playground sends us here with topics picked.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current || storeMode !== 'cloud' || params.auto !== '1' || !params.topics) return;
    autoStarted.current = true;
    const ts = params.topics.split(',').filter(Boolean).slice(0, kind === 'role' ? 8 : 3);
    setPicked(ts);
    setBusy(true);
    setErr(null);
    setPhase('building');
    startAssessment(kind, ts)
      .then((t) => {
        setTest(t);
        setI(0);
        setAnswers({});
        const n = Date.now();
        setNow(n);
        setEndsAt(n + t.seconds_left * 1000);
        setPhase('test');
      })
      .catch((e) => {
        setErr(e instanceof Error ? e.message : String(e));
        setPhase('pick');
      })
      .finally(() => setBusy(false));
  }, [storeMode, params.auto, params.topics, kind]);

  const submit = async () => {
    if (!test) return;
    setPhase('grading');
    setErr(null);
    try {
      // Grading can be briefly rate-limited: the server keeps the attempt open, so retry a few times before giving up.
      let r: AssessResult | null = null;
      for (let attempt = 0; !r; attempt++) {
        try {
          r = await submitAssessment(test.session_id, answers);
        } catch (e) {
          if (attempt >= 3 || !/busy/i.test(e instanceof Error ? e.message : '')) throw e;
          await new Promise((res) => setTimeout(res, 15_000));
        }
      }
      setResult(r);
      setPhase('result');
      winPattern();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase('test');
    }
  };
  useEffect(() => {
    submitRef.current = submit;
  });

  const back = () => (router.canGoBack() ? router.back() : router.replace(fromPlayground ? '/playground' : '/learn'));

  if (storeMode !== 'cloud') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20, gap: 14 }}>
        <Pressable onPress={back} style={{ width: 40, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <AccentTitle text="Skill" accent="Check." />
        <Text style={[type.body, { color: c.sub }]}>Tests are written and graded on our server, so they need a real account. Sign up with email or Google to take one.</Text>
      </SafeAreaView>
    );
  }

  const q = test?.questions[i];
  const answered = test ? test.questions.filter((x) => answers[x.id] !== undefined && String(answers[x.id]).trim() !== '').length : 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingBottom: 30, width: '100%', maxWidth: 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <View style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={back} style={{ width: 40, height: 44, marginLeft: -8, justifyContent: 'center' }} accessibilityLabel="Close">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <MonoLabel>{phase === 'test' && test ? `Question ${i + 1} of ${test.questions.length}` : kind === 'skill' ? 'Skill Check' : kind === 'role' ? 'Role check' : 'Practice test'}</MonoLabel>
          {phase === 'test' ? <Text style={{ fontFamily: mono, fontSize: 13, color: left <= 120 ? c.danger : c.sub, width: 56, textAlign: 'right' }}>{clock(left)}</Text> : <View style={{ width: 40 }} />}
        </View>

        {phase === 'pick' ? (
          <View style={{ flex: 1, gap: 14, paddingTop: 14 }}>
            <AccentTitle text={kind === 'skill' ? 'Find your' : 'Sharpen your'} accent={kind === 'skill' ? 'level.' : 'skills.'} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="Skill Check" selected={kind === 'skill'} onPress={() => { setKind('skill'); setPicked((p) => p.filter((x) => !certified || certified.includes(x)).slice(0, 1)); }} />
              <Chip label="Practice test" selected={kind === 'practice'} onPress={() => setKind('practice')} />
            </View>
            <Text style={[type.body, { color: c.sub, lineHeight: 22 }]}>
              {kind === 'skill'
                ? 'One topic: 10 multiple-choice questions from the certified bank (the same easy / medium / hard mix for everyone, graded exactly) and 2 coding questions, about 20 minutes. 70%+ earns a Verified badge and puts you in line for your Pod\'s mentor seat (top score leads). Your % stays private unless you choose to show it. Every 14 days per topic.'
                : '12 new questions, 25 minutes, any time. Doesn’t change your level. Every answer comes back with an explanation.'}
            </Text>
            <MonoLabel style={{ marginTop: 6 }}>{single ? 'Pick one topic' : `Pick up to 3 topics · ${picked.length}/3`}</MonoLabel>
            <TextInput
              value={filter}
              onChangeText={setFilter}
              placeholder="Search topics: C++, WebSockets, Web3…"
              placeholderTextColor={c.faint}
              style={[type.body, { color: c.tx, height: 44, borderRadius: 12, paddingHorizontal: 14, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }]}
            />
            {!catalogue && !err ? <ActivityIndicator color={c.sub} /> : null}
            {groups.map(([cat, ts]) => (
              <View key={cat} style={{ gap: 8 }}>
                <Text style={[type.footnote, weight(500), { color: c.sub }]}>{cat}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {ts.map((t) => {
                    const on = picked.includes(t.id);
                    return (
                      <Chip
                        key={t.id}
                        label={t.name}
                        selected={on}
                        onPress={() => setPicked((p) => (on ? p.filter((x) => x !== t.id) : single ? [t.id] : p.length >= 3 ? [...p.slice(1), t.id] : [...p, t.id]))}
                      />
                    );
                  })}
                </View>
              </View>
            ))}
            {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button title={kind === 'skill' ? 'Start Skill Check' : 'Start practice test'} loading={busy} disabled={!picked.length} onPress={begin} />
          </View>
        ) : null}

        {phase === 'building' || phase === 'grading' ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingTop: 80 }}>
            <ActivityIndicator color={c.ac} size="large" />
            <Text style={[type.title2, { color: c.tx, textAlign: 'center' }]}>{phase === 'building' ? 'Writing your questions' : 'Grading your answers'}</Text>
            <Text style={[type.footnote, { color: c.sub, textAlign: 'center', maxWidth: 360 }]}>
              {phase === 'building' ? 'Every test is new. This can take up to a minute.' : 'Written and coding answers are checked against a rubric. Up to a minute.'}
            </Text>
          </View>
        ) : null}

        {phase === 'test' && test && q ? (
          <View style={{ flex: 1, gap: 14, paddingTop: 8 }}>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {test.questions.map((x, k) => {
                const done = answers[x.id] !== undefined && String(answers[x.id]).trim() !== '';
                return (
                  <Pressable key={x.id} onPress={() => setI(k)} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: k === i ? c.ac : done ? c.tx : c.s2 }} accessibilityLabel={`Question ${k + 1}`} />
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <MonoLabel>{topicName(q.topic)}</MonoLabel>
              <MonoLabel>
                {KIND_LABEL[q.type]} · {q.difficulty} · {q.points} pt{q.points === 1 ? '' : 's'}
              </MonoLabel>
            </View>
            <Text style={{ fontSize: 19, lineHeight: 27, letterSpacing: -0.3, color: c.tx, ...weight(400) }}>{q.prompt}</Text>
            {q.code ? (
              <ScrollView horizontal style={{ borderRadius: 14, backgroundColor: '#0D0D10', borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.14)' }} contentContainerStyle={{ padding: 14 }}>
                <Text style={{ fontFamily: mono, fontSize: 13, lineHeight: 20, color: '#E4E4E7' }}>{q.code}</Text>
              </ScrollView>
            ) : null}
            {q.type === 'mcq' ? (
              <View style={{ gap: 8 }}>
                {(q.options ?? []).map((o, k) => {
                  const on = answers[q.id] === k;
                  return (
                    <PressableScale
                      key={k}
                      onPress={() => {
                        haptic('tick');
                        setAnswers((a) => ({ ...a, [q.id]: k }));
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      style={{ minHeight: 52, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'center', backgroundColor: on ? c.acSoft : c.s1, borderWidth: on ? 1.5 : 0.5, borderColor: on ? c.ac : c.bd }}
                    >
                      <Text style={[type.body, { color: c.tx, fontFamily: /[{}();=<>]/.test(o) ? mono : undefined }]}>{o}</Text>
                    </PressableScale>
                  );
                })}
              </View>
            ) : (
              <View style={{ gap: 6 }}>
                {q.type === 'code' && q.language ? <MonoLabel>{q.language}</MonoLabel> : null}
                <TextInput
                  value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : q.type === 'code' ? q.starter ?? '' : ''}
                  onChangeText={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
                  multiline
                  autoCapitalize="none"
                  autoCorrect={q.type !== 'code'}
                  spellCheck={q.type !== 'code'}
                  placeholder={q.type === 'code' ? 'Write your solution' : 'Explain in your own words (3 to 8 sentences)'}
                  placeholderTextColor={c.faint}
                  textAlignVertical="top"
                  style={{
                    minHeight: q.type === 'code' ? 260 : 160,
                    borderRadius: 14,
                    padding: 14,
                    color: q.type === 'code' ? '#E4E4E7' : c.tx,
                    backgroundColor: q.type === 'code' ? '#0D0D10' : c.s1,
                    borderWidth: 0.5,
                    borderColor: c.bd,
                    fontFamily: q.type === 'code' ? mono : undefined,
                    fontSize: q.type === 'code' ? 13 : 15,
                    lineHeight: q.type === 'code' ? 20 : 22,
                  }}
                />
              </View>
            )}
            {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
            <View style={{ flex: 1, minHeight: 8 }} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title="Back" variant="secondary" icon={ChevronLeft} disabled={i === 0} onPress={() => setI(i - 1)} style={{ flex: 1 }} />
              {i + 1 < test.questions.length ? (
                <Button title="Next" icon={ChevronRight} onPress={() => setI(i + 1)} style={{ flex: 1 }} />
              ) : (
                <Button title={`Submit · ${answered}/${test.questions.length} answered`} onPress={submit} style={{ flex: 2 }} />
              )}
            </View>
            {i + 1 < test.questions.length ? (
              <Pressable onPress={submit} style={{ alignSelf: 'center', padding: 10 }}>
                <Text style={[type.footnote, { color: c.sub }]}>
                  Submit now ({answered}/{test.questions.length} answered)
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {phase === 'result' && result ? (
          <View style={{ flex: 1, gap: 16, paddingTop: 14 }}>
            <View style={{ borderRadius: 28, padding: 22, backgroundColor: sig.violet, gap: 6 }}>
              <MonoLabel color="rgba(255,255,255,0.75)">{result.mode === 'skill' ? 'Your level' : 'Practice result'}</MonoLabel>
              <Text style={{ fontSize: 44, letterSpacing: -1.8, color: '#FFFFFF', ...weight(400) }}>{result.mode === 'skill' ? result.level : `${result.pct}%`}</Text>
              <Text style={[type.callout, { color: sig.onVioletSub }]}>
                {result.pct}% · {result.earned} of {result.max} points.{' '}
                {result.level === 'Expert' ? 'Top tier. Consider mentoring others.' : `${LEVEL_NEXT[result.level]} starts at ${result.level === 'Explorer' ? 40 : result.level === 'Builder' ? 65 : 85}%.`}
              </Text>
            </View>
            <View style={{ gap: 10 }}>
              <MonoLabel>By topic</MonoLabel>
              {result.topics.map((t) => (
                <View key={t.topic} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={[type.callout, { color: c.tx }]}>{topicName(t.topic)}</Text>
                    <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub }}>{t.pct}%</Text>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: c.s2, overflow: 'hidden' }}>
                    <View style={{ width: `${t.pct}%`, height: 6, backgroundColor: t.pct >= 70 ? sig.openToWork : t.pct < 45 ? c.danger : c.ac }} />
                  </View>
                </View>
              ))}
            </View>
            {result.mode === 'skill' ? (
              <Text style={[type.footnote, { color: c.sub }]}>
                {result.topics.some((t) => t.pct >= 70)
                  ? 'Verified! The badge is on your profile. Your % stays private unless you turn on "Show my Skill Check scores" in Edit profile.'
                  : 'Not verified yet (70% needed). Your score is private. You can retake this topic in 14 days.'}
              </Text>
            ) : null}
            {result.mode === 'skill' && result.topics.some((t) => t.pct >= 70) ? (
              <View style={{ padding: 14, borderRadius: 18, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 8 }}>
                <Text style={[type.callout, weight(600), { color: c.tx }]}>
                  You&apos;re now a 1:1 mentor for {result.topics.filter((t) => t.pct >= 70).map((t) => topicName(t.topic)).join(', ')}.
                </Text>
                <Text style={[type.footnote, { color: c.sub }]}>Set when you&apos;re free and students can start requesting sessions.</Text>
                <Button title="Set my 1:1 hours" small variant="neutral" onPress={() => router.push('/mentor-settings')} style={{ alignSelf: 'flex-start' }} />
              </View>
            ) : null}
            {result.pods?.length ? (
              <Text style={[type.footnote, { color: c.sub }]}>
                You have a seat in the {result.pods.map((p) => topicName(p.topic)).join(', ')} Pod{result.pods.length === 1 ? '' : 's'}: a class of up to 50 active learners each.
              </Text>
            ) : null}
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button title="Review every answer" variant="secondary" onPress={() => setPhase('review')} />
            <Button
              title="Continue"
              onPress={() => setPhase(result.mode === 'skill' ? (result.weak.length ? 'curve' : result.strengths.length ? 'mentor' : 'done') : 'done')}
            />
          </View>
        ) : null}

        {phase === 'review' && result ? (
          <View style={{ gap: 14, paddingTop: 10 }}>
            <AccentTitle text="Your" accent="answers." />
            {result.questions.map((qq, k) => {
              const it = result.items.find((x) => x.id === qq.id);
              const mine = answers[qq.id];
              const good = qq.type === 'mcq' ? !!it?.correct : (it?.score ?? 0) >= 7;
              return (
                <View key={qq.id} style={{ gap: 8, borderRadius: 18, padding: 14, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon as={good ? Check : X} size={16} color={good ? sig.openToWork : c.danger} />
                    <MonoLabel>
                      Q{k + 1} · {topicName(qq.topic)} · {qq.type === 'mcq' ? (it?.correct ? 'correct' : 'wrong') : `${it?.score ?? 0}/10`}
                    </MonoLabel>
                  </View>
                  <Text style={[type.callout, { color: c.tx }]}>{qq.prompt}</Text>
                  {qq.code ? <Text style={{ fontFamily: mono, fontSize: 12, lineHeight: 18, color: c.sub }}>{qq.code}</Text> : null}
                  {qq.type === 'mcq' ? (
                    <>
                      <Text style={[type.footnote, { color: c.sub }]}>Your answer: {typeof mine === 'number' ? qq.options?.[mine] : 'skipped'}</Text>
                      <Text style={[type.footnote, { color: c.tx }]}>Correct: {qq.options?.[qq.answer ?? 0]}</Text>
                      {qq.explanation ? <Text style={[type.footnote, { color: c.sub }]}>{qq.explanation}</Text> : null}
                    </>
                  ) : (
                    <>
                      {it?.feedback ? <Text style={[type.footnote, { color: c.tx }]}>{it.feedback}</Text> : null}
                      {qq.model_answer ? (
                        <View style={{ gap: 4 }}>
                          <MonoLabel>Model answer</MonoLabel>
                          <Text style={{ fontFamily: qq.type === 'code' ? mono : undefined, fontSize: 12.5, lineHeight: 19, color: c.sub }}>{qq.model_answer}</Text>
                        </View>
                      ) : null}
                    </>
                  )}
                </View>
              );
            })}
            <Button title="Back to results" onPress={() => setPhase('result')} />
          </View>
        ) : null}

        {phase === 'curve' && result ? (
          <View style={{ flex: 1, gap: 14, paddingTop: 18 }}>
            <AccentTitle text="Want a learning" accent="curve?" />
            <Text style={[type.body, { color: c.sub, lineHeight: 22 }]}>
              You&apos;re weaker in {result.weak.map(topicName).join(', ')} right now. We&apos;ll seat you in those Learning Pods too: mentors, weekly tasks and live classes.
            </Text>
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button
              title="Yes, put me in"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  const r = await setLearningCurve(true);
                  setOutcome(r.map((x) => `Joined the ${topicName(x.topic)} Learning Pod`));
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
              You&apos;re strong in {result.strengths.map(topicName).join(', ')}. Sub-mentors answer doubts and run practice in a Learning Pod; mentors with 300+ Rep at Shipper level or above lead one and teach live classes.
            </Text>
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
                    ...r.map((x) => (x.role === 'mentor' ? `Mentor of a ${topicName(x.topic)} Learning Pod` : x.role === 'submentor' ? `Sub-mentor in ${topicName(x.topic)}` : `Offered to help with ${topicName(x.topic)}`)),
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
              <Text style={[type.body, { color: c.sub }]}>Your level is on your builder card. Practice tests are open any time.</Text>
            )}
            <View style={{ flex: 1, minHeight: 12 }} />
            <Button title="Take another test" variant="secondary" onPress={() => { setResult(null); setTest(null); setKind('practice'); setPhase('pick'); }} />
            <Button
              title={fromPlayground ? 'Back to my roadmap' : 'Go to Learn'}
              loading={busy}
              onPress={async () => {
                setBusy(true);
                await actions.reloadCloud();
                setBusy(false);
                router.replace(fromPlayground ? '/playground' : '/learn');
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
