// A practice question. Code: pick a language, write a function, run the tests. SQL: query the sample database and
// compare rows. HTML/CSS: build the page, see it live, run the checks. Quiz / typed answer: answer and see why.
// All checking happens on the member's device. Solving ticks it on the sheet; "Next question" keeps the session going.
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, Lightbulb, RotateCcw, Shuffle, Star, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CodeEditor } from '../../../components/CodeEditor';
import { Preview, Table } from '../../../components/CodeOutput';
import { Button, Chip, Icon, MonoLabel, useWide } from '../../../components/ui';
import {
  DIFF_COLOR,
  DIFF_LABEL,
  KIND_LABEL,
  McqTest,
  myProgress,
  pickNext,
  problem as loadProblem,
  Problem,
  Progress,
  setProgress,
  sheetProblems,
  TypedTest,
  typedMatches,
} from '../../../data/coding';
import { useStore } from '../../../data/store';
import { COMPILED, Lang, LANG_LABEL, RunResult, runCode, RUNNABLE_HERE, Sig } from '../../../lib/runner';
import { checkWeb, WEB_CHECKS_HERE, WebCheck, WebCheckResult } from '../../../lib/webcheck';
import { haptic } from '../../../theme/haptics';
import { c, mono, sig, type, weight } from '../../../theme/tokens';

const show = (v: unknown) => {
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
};

export default function ProblemScreen() {
  const { id, d, t } = useLocalSearchParams<{ id: string; d?: string; t?: string }>();
  // Keyed by id: "Next question" swaps the id, which starts the question fresh.
  return <ProblemView key={id} id={id} d={d} t={t} />;
}

function ProblemView({ id, d, t }: { id: string; d?: string; t?: string }) {
  const { showToast } = useStore();
  const wide = useWide();
  const [p, setP] = useState<Problem | null>(null);
  const [prog, setProg] = useState<Progress | null>(null);
  const [siblings, setSiblings] = useState<Problem[]>([]);
  const [sibProg, setSibProg] = useState<Record<string, Progress>>({});
  const [err, setErr] = useState<string | null>(null);
  const [lang, setLang] = useState<string>('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<RunResult | null>(null);
  const [webRes, setWebRes] = useState<WebCheckResult[] | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [typed, setTyped] = useState('');
  const [answered, setAnswered] = useState<boolean | null>(null);
  const [hints, setHints] = useState(0);

  useEffect(() => {
    if (!id) return;
    let live = true;
    (async () => {
      try {
        const q = await loadProblem(id);
        if (!live) return;
        if (!q) return setErr('This question was removed.');
        const pr = await myProgress([id]);
        const mine = pr[id] ?? null;
        const langs = Object.keys(q.langs);
        const l = mine?.language && langs.includes(mine.language) ? mine.language : langs[0] ?? '';
        setP(q);
        setProg(mine);
        setLang(l);
        if (mine?.code && mine.language === l) setDrafts({ [l]: mine.code });
        setErr(null);
        const [sibs, sp] = await Promise.all([sheetProblems(q.sheet_id), myProgress()]);
        if (!live) return;
        setSiblings(sibs);
        setSibProg(sp);
      } catch (e) {
        if (live) setErr(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [id]);

  const starter = p && lang ? (p.langs as Record<string, { starter: string }>)[lang]?.starter ?? '' : '';
  const code = drafts[lang] ?? starter;
  const setCode = (v: string) => setDrafts((m) => ({ ...m, [lang]: v }));

  const mark = async (ok: boolean, withCode?: { language: string; code: string }) => {
    if (!p) return;
    const status = ok ? 'solved' : prog?.status === 'solved' ? 'solved' : 'attempted';
    setProg((x) => ({ problem_id: p.id, status: status as Progress['status'], language: withCode?.language ?? x?.language ?? null, code: withCode?.code ?? x?.code ?? null }));
    setSibProg((m) => ({ ...m, [p.id]: { problem_id: p.id, status: status as Progress['status'], language: null, code: null } }));
    try {
      await setProgress(p.id, status, withCode?.language, withCode?.code);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  const runIt = async () => {
    if (!p) return;
    setRunning(true);
    setRun(null);
    setWebRes(null);
    try {
      if (p.kind === 'web') {
        const r = await checkWeb(code, p.tests as WebCheck[]);
        setWebRes(r);
        const ok = r.every((x) => x.pass);
        haptic(ok ? 'success' : 'error');
        await mark(ok, { language: 'html', code });
      } else {
        const sig = (p.langs as Record<string, { sig?: Sig }>)[lang]?.sig;
        const r = await runCode({ lang: lang as Lang, code, mode: 'tests', entry: p.entry, tests: p.tests as never, setup: p.setup, sig });
        setRun(r);
        haptic(r.ok ? 'success' : 'error');
        await mark(r.ok, { language: lang, code });
      }
    } finally {
      setRunning(false);
    }
  };

  const answer = async () => {
    if (!p) return;
    let ok = false;
    if (p.kind === 'mcq') {
      if (pick === null) return;
      ok = pick === (p.tests[0] as McqTest).answer;
    } else {
      if (!typed.trim()) return;
      ok = typedMatches(typed, p.tests[0] as TypedTest);
    }
    setAnswered(ok);
    haptic(ok ? 'success' : 'error');
    await mark(ok);
  };

  const filtered = useMemo(() => siblings.filter((s) => (!d || d === 'all' || s.difficulty === d) && (!t || t === 'all' || s.topic === t)), [siblings, d, t]);
  const next = () => {
    const n = pickNext(filtered.length > 1 ? filtered : siblings, sibProg, p?.id);
    if (!n) return showToast('That was the last one here. Nice.');
    router.replace({ pathname: '/code/problem/[id]', params: { id: n.id, ...(d ? { d } : {}), ...(t ? { t } : {}) } });
  };
  const toggleRevisit = async () => {
    if (!p) return;
    const nextSt = prog?.status === 'revisit' ? null : 'revisit';
    setProg(nextSt ? { problem_id: p.id, status: 'revisit', language: prog?.language ?? null, code: prog?.code ?? null } : null);
    try {
      await setProgress(p.id, nextSt);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  const pad = wide ? 28 : 16;
  if (err || !p) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: pad }} edges={['top']}>
        <Back />
        {err ? <Text style={[type.callout, { color: c.danger }]}>{err}</Text> : <ActivityIndicator color={c.sub} />}
      </SafeAreaView>
    );
  }

  const solved = prog?.status === 'solved';
  const needsRunner = p.kind === 'code' || p.kind === 'sql' || p.kind === 'web';
  const canRun = p.kind === 'web' ? WEB_CHECKS_HERE : RUNNABLE_HERE;
  const done = run?.ok || (webRes && webRes.every((x) => x.pass)) || answered === true;

  const statement = (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Text style={[type.caption, weight(600), { color: DIFF_COLOR[p.difficulty] }]}>{DIFF_LABEL[p.difficulty]}</Text>
        <MonoLabel>
          {p.topic} · {KIND_LABEL[p.kind]}
        </MonoLabel>
        {solved ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon as={Check} size={14} color={sig.openToWork} />
            <Text style={[type.caption, { color: sig.openToWork }]}>Solved</Text>
          </View>
        ) : null}
      </View>
      <Text style={[{ fontSize: 26, letterSpacing: -0.6, color: c.tx }, weight(600)]} accessibilityRole="header">
        {p.title}
      </Text>
      <Statement text={p.statement} />
      {p.kind === 'sql' && p.setup ? <Schema setup={p.setup} /> : null}
      {p.hints.length ? (
        <View style={{ gap: 6 }}>
          {p.hints.slice(0, hints).map((h, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 8, padding: 12, borderRadius: 12, backgroundColor: c.s1 }}>
              <Icon as={Lightbulb} size={16} color={sig.gold} />
              <Text style={[type.callout, { color: c.tx, flex: 1 }]}>{h}</Text>
            </View>
          ))}
          {hints < p.hints.length ? (
            <Pressable onPress={() => setHints((n) => n + 1)} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
              <Text style={[type.callout, weight(500), { color: c.ac }]}>{hints ? 'Another hint' : 'Show a hint'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const work = (
    <View style={{ gap: 12 }}>
      {needsRunner ? (
        <>
          {Object.keys(p.langs).length > 1 ? (
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {Object.keys(p.langs).map((l) => (
                <Chip key={l} label={LANG_LABEL[l as Lang] ?? l.toUpperCase()} selected={lang === l} onPress={() => setLang(l)} />
              ))}
            </View>
          ) : null}
          <CodeEditor value={code} onChange={setCode} minLines={p.kind === 'sql' ? 8 : 14} label={`${LANG_LABEL[lang as Lang] ?? 'HTML'} answer`} />
          {p.kind === 'web' && WEB_CHECKS_HERE ? <Preview html={code} /> : null}
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button title={p.kind === 'web' ? 'Check my page' : p.kind === 'sql' ? 'Run query' : 'Run tests'} onPress={runIt} loading={running} disabled={!canRun || running} />
            <Button title="Reset" variant="secondary" icon={RotateCcw} onPress={() => setCode(starter)} />
            {running && !run ? (
              <Text style={[type.caption, { color: c.sub, flexShrink: 1 }]}>
                {COMPILED.includes(lang as Lang)
                  ? `Compiling… The first run downloads the ${lang === 'java' ? 'Java compiler (about 4 MB)' : 'C/C++ compiler (about 25 MB) and can take a minute'}.`
                  : `The first run loads the ${LANG_LABEL[lang as Lang] ?? ''} engine. A few seconds.`}
              </Text>
            ) : null}
          </View>
          {!canRun ? <Text style={[type.footnote, { color: c.sub }]}>Running answers needs the latest Shipyard app (get it at shipyardapp.vercel.app) or the web app at shipyard-orcin.vercel.app.</Text> : null}
          {run ? <RunOutput r={run} sql={p.kind === 'sql'} /> : null}
          {webRes ? (
            <View style={{ gap: 6 }}>
              {webRes.map((r, i) => (
                <ResultLine key={i} pass={r.pass} text={r.label} detail={r.error} />
              ))}
            </View>
          ) : null}
        </>
      ) : p.kind === 'mcq' ? (
        <View style={{ gap: 8 }}>
          {(p.tests[0] as McqTest).options.map((o, i) => {
            const right = (p.tests[0] as McqTest).answer === i;
            const revealed = answered !== null;
            const bg = revealed && right ? 'rgba(52,211,153,0.14)' : revealed && pick === i ? c.dangerSoft : pick === i ? c.acSoft : c.s1;
            const bd = revealed && right ? sig.openToWork : revealed && pick === i ? c.danger : pick === i ? c.ac : c.bd;
            return (
              <Pressable
                key={i}
                disabled={revealed}
                onPress={() => setPick(i)}
                accessibilityRole="radio"
                accessibilityState={{ checked: pick === i }}
                style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: bd, backgroundColor: bg }}
              >
                <Text style={[type.callout, weight(600), { color: c.sub, width: 18 }]}>{String.fromCharCode(65 + i)}</Text>
                <Statement text={o} inline />
              </Pressable>
            );
          })}
          {answered === null ? <Button title="Check answer" onPress={answer} disabled={pick === null} style={{ alignSelf: 'flex-start' }} /> : null}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <TextInput
            value={typed}
            onChangeText={(v) => {
              setTyped(v);
              if (answered === false) setAnswered(null);
            }}
            onSubmitEditing={answer}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            placeholder="Type your answer"
            placeholderTextColor={c.sub}
            accessibilityLabel="Your answer"
            style={{ height: 48, borderRadius: 12, borderWidth: 0.5, borderColor: answered === false ? c.danger : c.bd, backgroundColor: c.s1, paddingHorizontal: 14, fontFamily: mono, fontSize: 14, color: c.tx }}
          />
          {answered !== true ? <Button title="Check answer" onPress={answer} disabled={!typed.trim()} style={{ alignSelf: 'flex-start' }} /> : null}
          {answered === false ? <Text style={[type.footnote, { color: c.danger }]}>Not quite. Try again, or show the answer.</Text> : null}
          {answered === false ? (
            <Pressable onPress={() => setTyped((p.tests[0] as TypedTest).accept[0])} accessibilityRole="button" style={{ alignSelf: 'flex-start' }}>
              <Text style={[type.callout, weight(500), { color: c.ac }]}>Show the answer</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      {answered !== null && p.kind === 'mcq' ? (
        <Text style={[type.callout, weight(600), { color: answered ? sig.openToWork : c.danger }]}>{answered ? 'Correct.' : 'Not this one.'}</Text>
      ) : null}
      {answered === true && p.kind === 'typed' ? <Text style={[type.callout, weight(600), { color: sig.openToWork }]}>Correct.</Text> : null}
      {p.explanation && (answered !== null || done) ? (
        <View style={{ padding: 14, borderRadius: 14, backgroundColor: c.s1, gap: 4 }}>
          <MonoLabel>Why</MonoLabel>
          <Statement text={p.explanation} />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        <Button title="Next question" icon={Shuffle} variant={done ? 'primary' : 'secondary'} onPress={next} />
        <Button title={prog?.status === 'revisit' ? 'Marked to revisit' : 'Revisit later'} icon={Star} variant="secondary" onPress={toggleRevisit} />
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: pad }}>
        <Back sheet={p.sheet_id} />
      </View>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 24, paddingHorizontal: pad }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 60 }}>
            {statement}
          </ScrollView>
          <ScrollView style={{ flex: 1.3 }} contentContainerStyle={{ paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
            {work}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: 60, gap: 22 }} keyboardShouldPersistTaps="handled">
          {statement}
          {work}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Back({ sheet }: { sheet?: string }) {
  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace(sheet ? `/code/${sheet}` : '/code'))}
      style={{ width: 44, height: 44, justifyContent: 'center' }}
      accessibilityLabel="Back"
    >
      <Icon as={ChevronLeft} size={24} color={c.tx} />
    </Pressable>
  );
}

/** Plain text with `inline code` and fenced ``` blocks shown in monospace. */
function Statement({ text, inline }: { text: string; inline?: boolean }) {
  const parts = text.split(/```(?:\w+)?\n?([\s\S]*?)```/g);
  return (
    <View style={{ gap: 8, flex: inline ? 1 : undefined }}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <ScrollView key={i} horizontal style={{ borderRadius: 10, backgroundColor: c.codeBg }} contentContainerStyle={{ padding: 12 }}>
            <Text style={{ fontFamily: mono, fontSize: 13, lineHeight: 19, color: c.codeText }}>{part.replace(/\n$/, '')}</Text>
          </ScrollView>
        ) : part.trim() ? (
          <Text key={i} style={[type.body, { color: c.tx }]}>
            {part
              .trim()
              .split(/(`[^`]+`)/g)
              .map((s, j) =>
                s.startsWith('`') && s.endsWith('`') && s.length > 2 ? (
                  <Text key={j} style={{ fontFamily: mono, fontSize: 14, color: c.tx, backgroundColor: c.s2 }}>
                    {s.slice(1, -1)}
                  </Text>
                ) : (
                  s
                ),
              )}
          </Text>
        ) : null,
      )}
    </View>
  );
}

function Schema({ setup }: { setup: string }) {
  const tables = [...setup.matchAll(/CREATE TABLE (\w+) \(([\s\S]*?)\);/gi)].map((m) => ({
    name: m[1],
    cols: m[2]
      .split(/,\s*(?=[a-z_]+\s+[A-Z])/)
      .map((x) => x.trim().split(/\s+/).slice(0, 2).join(' ')),
  }));
  if (!tables.length) return null;
  return (
    <View style={{ gap: 6 }}>
      <MonoLabel>Tables</MonoLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {tables.map((t) => (
          <View key={t.name} style={{ padding: 10, borderRadius: 12, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, minWidth: 150 }}>
            <Text style={{ fontFamily: mono, fontSize: 13, color: c.tx, fontWeight: '600' }}>{t.name}</Text>
            {t.cols.map((col) => (
              <Text key={col} style={{ fontFamily: mono, fontSize: 12, color: c.sub, lineHeight: 18 }}>
                {col.toLowerCase()}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function ResultLine({ pass, text, detail }: { pass: boolean; text: string; detail?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Icon as={pass ? Check : X} size={16} color={pass ? sig.openToWork : c.danger} />
      <View style={{ flex: 1 }}>
        <Text style={[type.callout, { color: c.tx }]}>{text}</Text>
        {detail ? <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, marginTop: 2 }}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function RunOutput({ r, sql }: { r: RunResult; sql: boolean }) {
  const passed = r.tests?.filter((x) => x.pass).length ?? 0;
  const total = r.tests?.length ?? 0;
  return (
    <View style={{ gap: 10 }}>
      <Text style={[type.headline, { color: r.ok ? sig.openToWork : c.danger }]}>
        {r.ok ? (sql ? 'Correct result. Solved.' : `All ${total} tests pass. Solved.`) : r.error ? 'Error' : sql ? 'Not the expected rows yet' : `${passed} of ${total} tests pass`}
        <Text style={[type.caption, { color: c.sub }]}>{'  '}{r.ms} ms</Text>
      </Text>
      {r.error ? <Text style={{ fontFamily: mono, fontSize: 12, color: c.danger }}>{r.error}</Text> : null}
      {!sql
        ? r.tests?.map((x, i) =>
            x.pass ? (
              <ResultLine key={i} pass text={`Test ${i + 1}`} />
            ) : (
              <ResultLine key={i} pass={false} text={`Test ${i + 1}`} detail={`input: ${(x.args ?? []).map(show).join(', ')}\nexpected: ${show(x.expect)}\n${x.error ? 'error: ' + x.error : 'got: ' + show(x.got)}`} />
            ),
          )
        : null}
      {sql && r.table ? <Table columns={r.table.columns} values={r.table.values} /> : null}
      {sql && !r.ok && r.tests?.[0] ? (
        <View style={{ gap: 4 }}>
          <MonoLabel>Expected</MonoLabel>
          <Table columns={[]} values={(r.tests[0].expect as unknown[][]) ?? []} />
        </View>
      ) : null}
      {r.stdout ? (
        <View style={{ gap: 4 }}>
          <MonoLabel>Printed</MonoLabel>
          <Text style={{ fontFamily: mono, fontSize: 12, color: c.tx, backgroundColor: c.s1, padding: 10, borderRadius: 10 }}>{r.stdout}</Text>
        </View>
      ) : null}
    </View>
  );
}
