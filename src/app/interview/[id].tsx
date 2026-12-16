// A live AI interview: the interviewer talks (voice when available) and listens (type, or tap the mic and speak).
// Coding rounds open an editor panel: write, run (where the runner supports the language) and submit for review.
// When the interviewer wraps up (or you end it), the scorecard is written and shown here.
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Code2, Mic, Send, Square, Volume2, VolumeX } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CodeEditor } from '../../components/CodeEditor';
import { KAV } from '../../components/KAV';
import { Button, Chip, Icon, MonoLabel } from '../../components/ui';
import {
  browserSpeak,
  finishInterview,
  KINDS,
  loadInterview,
  replyInterview,
  speechFor,
  STAGE_LABEL,
  STAGES_FOR,
  stopBrowserSpeech,
  transcribeClip,
  type CodeTask,
  type InterviewRow,
  type Scorecard,
  type Turn,
} from '../../data/interview';
import { LANG_LABEL, runCode, RUNNABLE_HERE, type Lang } from '../../lib/runner';
import { haptic } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

const RUNNABLE: Lang[] = ['python', 'javascript', 'typescript', 'sql', 'java', 'cpp', 'c'];

export default function InterviewSession() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [row, setRow] = useState<InterviewRow | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [task, setTask] = useState<CodeTask | null>(null);
  const [stage, setStage] = useState<InterviewRow['stage']>('intro');
  const [text, setText] = useState('');
  const [code, setCode] = useState('');
  const [runOut, setRunOut] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [showTask, setShowTask] = useState(true);
  const [thinking, setThinking] = useState(false);
  const [recording, setRecording] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [voice, setVoice] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [report, setReport] = useState<Scorecard | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const player = useAudioPlayer(null);
  const spoken = useRef(0);

  useEffect(() => {
    let live = true;
    loadInterview(String(id))
      .then((r) => {
        if (!live) return;
        if (!r) {
          setLoadErr('Interview not found.');
          return;
        }
        setRow(r);
        setTurns(r.turns ?? []);
        setTask(r.task);
        setStage(r.stage);
        if (r.task?.starter) setCode(r.task.starter);
        if (r.status === 'done') setReport(r.report);
        // Don't read old lines aloud when reopening an interview.
        spoken.current = r.status === 'live' ? Math.max(0, (r.turns ?? []).length - 1) : (r.turns ?? []).length;
      })
      .catch((e) => live && setLoadErr(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [id]);

  // The interviewer speaks each new line (server voice; browser voice on web as a fallback).
  useEffect(() => {
    const last = turns[turns.length - 1];
    if (!voice || !last || last.who !== 'ai' || turns.length <= spoken.current || row?.status !== 'live') return;
    spoken.current = turns.length;
    let live = true;
    setSpeaking(true);
    speechFor(last.text).then((uri) => {
      if (!live) return;
      if (uri) {
        player.replace({ uri });
        player.play();
        // Approximate end: ~15 characters a second of speech.
        setTimeout(() => live && setSpeaking(false), Math.min(30_000, 1500 + last.text.length * 65));
      } else if (!browserSpeak(last.text, () => live && setSpeaking(false))) {
        setSpeaking(false);
      }
    });
    return () => {
      live = false;
    };
  }, [turns, voice, player, row?.status]);

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [turns.length, thinking]);

  const quiet = () => {
    try {
      player.pause();
    } catch {}
    stopBrowserSpeech();
    setSpeaking(false);
  };

  const finish = async () => {
    quiet();
    setFinishing(true);
    setErr(null);
    try {
      const r = await finishInterview(String(id));
      if (r.abandoned || !r.report) {
        setRow((x) => (x ? { ...x, status: 'abandoned' } : x));
        setErr('Too short to score. Answer at least a couple of questions next time.');
      } else {
        haptic('success');
        setReport(r.report);
        setRow((x) => (x ? { ...x, status: 'done', report: r.report, score: r.report!.overall } : x));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setFinishing(false);
    }
  };

  const send = async (payload: { text?: string; code?: string; run?: string }) => {
    if (thinking || !row) return;
    const mine: Turn = { who: 'me', text: payload.text ?? '', code: payload.code, lang: payload.code ? (task?.language ?? row.lang) : undefined, run: payload.run, at: '' };
    setTurns((t) => [...t, mine]);
    setText('');
    setErr(null);
    setThinking(true);
    quiet();
    try {
      const r = await replyInterview({ id: String(id), text: payload.text, code: payload.code, lang: mine.lang, run: payload.run });
      setTurns((t) => [...t, { who: 'ai', text: r.say, at: '', ...(r.newTask && r.task ? { task: r.task } : {}) }]);
      setStage(r.stage);
      if (r.task && (r.newTask || !task)) {
        setTask(r.task);
        setCode(r.task.starter || '');
        setRunOut(null);
        setShowTask(true);
      }
      if (r.end) setTimeout(finish, 1200);
    } catch (e) {
      // Put the answer back so nothing typed is lost.
      setTurns((t) => t.slice(0, -1));
      if (payload.text) setText(payload.text);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setThinking(false);
    }
  };

  const toggleMic = async () => {
    if (!recording) {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setErr('Allow the microphone to answer by voice.');
        return;
      }
      quiet();
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      haptic('press');
      setRecording(true);
      return;
    }
    const ms = recorder.getStatus().durationMillis;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setRecording(false);
    const uri = recorder.uri;
    if (!uri || ms < 800) return;
    setHearing(true);
    try {
      const heard = await transcribeClip(uri);
      if (!heard) setErr("Didn't catch that. Try again a little closer to the mic.");
      else await send({ text: (text.trim() ? text.trim() + ' ' : '') + heard });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setHearing(false);
    }
  };

  const run = async () => {
    const lang = (task?.language ?? row?.lang ?? 'python') as Lang;
    setRunning(true);
    try {
      const r = await runCode({ lang, code, mode: 'free' });
      setRunOut(((r.stdout || '') + (r.error ? `\n${r.error}` : '')).trim() || '(no output)');
    } finally {
      setRunning(false);
    }
  };

  if (loadErr)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 20, gap: 12 }}>
        <Text style={[type.body, { color: c.tx }]}>{loadErr}</Text>
        <Button title="Back to interviews" onPress={() => router.replace('/interview')} />
      </SafeAreaView>
    );
  if (!row)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={c.sub} />
      </SafeAreaView>
    );

  const live = row.status === 'live';
  const stages = STAGES_FOR[row.kind];
  const lang = (task?.language ?? row.lang) as Lang;
  const canRun = RUNNABLE_HERE && RUNNABLE.includes(lang);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <KAV style={{ flex: 1 }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
          <Pressable
            onPress={() => {
              quiet();
              if (router.canGoBack()) router.back();
              else router.replace('/interview');
            }}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
            accessibilityLabel="Back"
          >
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
              {row.role_title}
            </Text>
            <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
              {KINDS.find((k) => k.key === row.kind)?.label} · {row.level}
              {speaking ? ' · speaking…' : thinking ? ' · thinking…' : ''}
            </Text>
          </View>
          {live ? (
            <>
              <Pressable
                onPress={() => {
                  if (voice) quiet();
                  setVoice(!voice);
                }}
                style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
                accessibilityLabel={voice ? 'Mute the interviewer' : 'Unmute the interviewer'}
              >
                <Icon as={voice ? Volume2 : VolumeX} size={20} color={c.tx} />
              </Pressable>
              <Button title="End" small variant="secondary" loading={finishing} onPress={finish} />
            </>
          ) : null}
        </View>
        {live ? (
          <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 14, paddingVertical: 8 }}>
            {stages.map((s) => {
              const i = stages.indexOf(s);
              const cur = stages.indexOf(stage);
              return (
                <View key={s} style={{ flex: 1, gap: 4 }}>
                  <View style={{ height: 3, borderRadius: 2, backgroundColor: i <= cur ? sig.violet : c.s2 }} />
                  <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 0.6, color: i === cur ? c.tx : c.sub }}>{STAGE_LABEL[s].toUpperCase()}</Text>
                </View>
              );
            })}
          </View>
        ) : null}

        <ScrollView ref={scroll} contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {report ? <ScorecardView r={report} onAgain={() => router.replace('/interview')} /> : null}
          {!live && !report ? (
            <Text style={[type.callout, { color: c.sub, textAlign: 'center' }]}>{finishing ? '' : 'This interview ended before it could be scored.'}</Text>
          ) : null}
          {report ? <MonoLabel style={{ marginTop: 10 }}>Transcript</MonoLabel> : null}
          {turns.map((t, i) => (
            <Bubble key={i} t={t} />
          ))}
          {thinking ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ActivityIndicator color={c.sub} size="small" />
              <Text style={[type.caption, { color: c.sub }]}>Interviewer is thinking…</Text>
            </View>
          ) : null}
          {finishing ? (
            <View style={{ padding: 18, borderRadius: 18, backgroundColor: c.s1, alignItems: 'center', gap: 8 }}>
              <ActivityIndicator color={c.sub} />
              <Text style={[type.callout, { color: c.tx }]}>Writing your scorecard…</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* Coding task panel */}
        {live && task ? (
          <View style={{ borderTopWidth: 0.5, borderTopColor: c.bd, backgroundColor: c.s1, maxHeight: showTask ? '62%' : undefined }}>
            <Pressable onPress={() => setShowTask(!showTask)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 }} accessibilityRole="button">
              <Icon as={Code2} size={16} color={c.ac} />
              <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]} numberOfLines={1}>
                {task.title}
              </Text>
              <Text style={[type.caption, { color: c.sub }]}>{showTask ? 'Hide' : 'Show code'}</Text>
            </Pressable>
            {showTask ? (
              <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8 }} keyboardShouldPersistTaps="handled">
                <Text style={[type.footnote, { color: c.tx }]} selectable>
                  {task.prompt}
                </Text>
                {task.examples ? (
                  <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub }} selectable>
                    {task.examples}
                  </Text>
                ) : null}
                <CodeEditor value={code} onChange={setCode} minLines={8} placeholder={`Write your ${LANG_LABEL[lang] ?? lang} here`} />
                {runOut != null ? (
                  <Text style={{ fontFamily: mono, fontSize: 12, color: c.tx, backgroundColor: c.s2, padding: 10, borderRadius: 10 }} selectable>
                    {runOut}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {canRun ? <Button title="Run" small variant="secondary" loading={running} onPress={run} /> : null}
                  <Button
                    title="Submit code"
                    small
                    disabled={code.trim().length < 5 || thinking}
                    onPress={() => send({ text: text.trim() || 'Here is my code.', code, run: runOut ?? undefined })}
                  />
                </View>
              </ScrollView>
            ) : null}
          </View>
        ) : null}

        {err ? <Text style={[type.footnote, { color: c.danger, paddingHorizontal: 14, paddingTop: 6 }]}>{err}</Text> : null}

        {/* Composer */}
        {live ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10, borderTopWidth: 0.5, borderTopColor: c.bd }}>
            <Pressable
              onPress={toggleMic}
              disabled={thinking || hearing}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: recording ? c.danger : c.s2 }}
              accessibilityLabel={recording ? 'Stop and send your spoken answer' : 'Answer by voice'}
            >
              {hearing ? <ActivityIndicator color={c.sub} size="small" /> : <Icon as={recording ? Square : Mic} size={20} color={recording ? '#FFFFFF' : c.tx} />}
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={recording ? 'Listening… tap stop when you finish' : hearing ? 'Turning your answer into text…' : 'Type your answer'}
              placeholderTextColor={c.sub}
              multiline
              editable={!recording}
              accessibilityLabel="Your answer"
              style={[type.body, { flex: 1, minHeight: 44, maxHeight: 140, borderRadius: 22, backgroundColor: c.s2, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, color: c.tx }]}
            />
            <Pressable
              onPress={() => text.trim() && send({ text: text.trim() })}
              disabled={!text.trim() || thinking}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: text.trim() && !thinking ? c.ac : c.s2 }}
              accessibilityLabel="Send answer"
            >
              <Icon as={Send} size={18} color={text.trim() && !thinking ? '#FFFFFF' : c.sub} />
            </Pressable>
          </View>
        ) : null}
      </KAV>
    </SafeAreaView>
  );
}

function Bubble({ t }: { t: Turn }) {
  const me = t.who === 'me';
  return (
    <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '88%', gap: 6 }}>
      {!me ? <MonoLabel>Interviewer</MonoLabel> : null}
      <View style={{ padding: 12, borderRadius: 18, borderTopLeftRadius: me ? 18 : 4, borderTopRightRadius: me ? 4 : 18, backgroundColor: me ? c.ac : c.s1, borderWidth: me ? 0 : 0.5, borderColor: c.bd }}>
        {t.text ? <Text style={[type.body, { color: me ? '#FFFFFF' : c.tx }]}>{t.text}</Text> : null}
        {t.code ? (
          <Text style={{ fontFamily: mono, fontSize: 12, color: me ? '#FFFFFF' : c.tx, marginTop: t.text ? 8 : 0, opacity: 0.95 }} numberOfLines={14}>
            {t.code}
          </Text>
        ) : null}
        {t.task ? <Text style={[type.caption, weight(600), { color: c.ac, marginTop: 6 }]}>Coding task: {t.task.title} (in the editor below)</Text> : null}
      </View>
    </View>
  );
}

const VERDICT_COLOR: Record<string, string> = { 'Strong hire': sig.openToWork, Hire: sig.openToWork, 'Lean hire': sig.gold, 'Lean no hire': sig.gold, 'No hire': c.danger };

function ScorecardView({ r, onAgain }: { r: Scorecard; onAgain: () => void }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ padding: 18, borderRadius: 22, backgroundColor: sig.violet, gap: 6 }}>
        <MonoLabel color="rgba(255,255,255,0.75)">Scorecard</MonoLabel>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text style={{ fontSize: 52, lineHeight: 56, color: '#FFFFFF', fontFamily: mono, ...weight(600) }}>{r.overall}</Text>
          <Text style={[type.callout, { color: 'rgba(255,255,255,0.7)' }]}>/ 100</Text>
          <View style={{ marginLeft: 'auto', backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={[type.caption, weight(600), { color: VERDICT_COLOR[r.verdict] ?? '#000000' }]}>{r.verdict}</Text>
          </View>
        </View>
        <Text style={[type.callout, { color: '#FFFFFF' }]}>{r.summary}</Text>
      </View>

      {r.dimensions.map((d) => (
        <View key={d.name} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[type.callout, weight(600), { color: c.tx, flex: 1 }]}>{d.name}</Text>
            <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub }}>{d.score}/5</Text>
          </View>
          <View style={{ height: 5, borderRadius: 3, backgroundColor: c.s2, overflow: 'hidden' }}>
            <View style={{ width: `${d.score * 20}%`, height: 5, backgroundColor: d.score >= 4 ? sig.openToWork : d.score >= 3 ? sig.gold : c.danger }} />
          </View>
          <Text style={[type.caption, { color: c.sub }]}>{d.evidence}</Text>
        </View>
      ))}

      {r.strengths.length ? <ListBlock title="What went well" items={r.strengths} /> : null}
      {r.improvements.length ? <ListBlock title="Work on this next" items={r.improvements} /> : null}

      {r.code_review ? (
        <View style={{ padding: 14, borderRadius: 18, borderWidth: 0.5, borderColor: c.bd, gap: 6 }}>
          <MonoLabel>Code review</MonoLabel>
          {(
            [
              ['Correctness', r.code_review.correctness],
              ['Complexity', r.code_review.complexity],
              ['Edge cases', r.code_review.edge_cases],
              ['Style', r.code_review.style],
              ['Better approach', r.code_review.better_approach],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <Text key={k} style={[type.footnote, { color: c.tx }]}>
                <Text style={weight(600)}>{k}: </Text>
                {v}
              </Text>
            ))}
        </View>
      ) : null}

      {r.moments.length ? (
        <View style={{ gap: 6 }}>
          <MonoLabel>Moments that mattered</MonoLabel>
          {r.moments.map((m, i) => (
            <View key={i} style={{ borderLeftWidth: 2, borderLeftColor: sig.violet, paddingLeft: 10, gap: 2 }}>
              <Text style={[type.footnote, { color: c.tx, fontStyle: 'italic' }]}>&ldquo;{m.quote}&rdquo;</Text>
              <Text style={[type.caption, { color: c.sub }]}>{m.note}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {r.practice_topics.length ? (
        <View style={{ gap: 6 }}>
          <MonoLabel>Practise</MonoLabel>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {r.practice_topics.map((t) => (
              <Chip key={t} label={t.replace(/_/g, ' ')} onPress={() => router.push({ pathname: '/skill-check', params: { mode: 'practice', topics: t, auto: '1' } })} />
            ))}
          </View>
        </View>
      ) : null}
      <Button title="Practise another interview" onPress={onAgain} />
      <Text style={[type.caption, { color: c.sub, textAlign: 'center' }]}>AI feedback for practice. Real interviews vary by company.</Text>
    </View>
  );
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <View style={{ gap: 4 }}>
      <MonoLabel>{title}</MonoLabel>
      {items.map((s) => (
        <Text key={s} style={[type.footnote, { color: c.tx }]}>
          • {s}
        </Text>
      ))}
    </View>
  );
}
