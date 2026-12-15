// One sheet or topic: every question with its difficulty and format, filters, Solved / Revisit ticks, and
// "Random question" (an unsolved one matching the filters, like being handed a question in an interview).
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Check, ChevronLeft, ExternalLink, Shuffle, Star } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HRow } from '../../components/HRow';
import { Button, Chip, Icon, MonoLabel, useWide } from '../../components/ui';
import { DIFF_COLOR, DIFF_LABEL, Difficulty, KIND_LABEL, myProgress, pickNext, Problem, Progress, setProgress, SheetSummary, sheetProblems, sheetSummaries } from '../../data/coding';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, sig, type, weight } from '../../theme/tokens';

type Status = 'all' | 'todo' | 'solved' | 'revisit';
type Row = { kind: 'head'; topic: string; done: number; total: number } | { kind: 'item'; p: Problem };

export default function SheetScreen() {
  const { sheet } = useLocalSearchParams<{ sheet: string }>();
  const { showToast } = useStore();
  const wide = useWide();
  const [info, setInfo] = useState<SheetSummary | null>(null);
  const [list, setList] = useState<Problem[] | null>(null);
  const [prog, setProg] = useState<Record<string, Progress>>({});
  const [err, setErr] = useState<string | null>(null);
  const [diff, setDiff] = useState<Difficulty | 'all'>('all');
  const [status, setStatus] = useState<Status>('all');
  const [topic, setTopic] = useState<string>('all');

  useFocusEffect(
    useCallback(() => {
      if (!sheet) return;
      Promise.all([sheetSummaries(), sheetProblems(sheet), myProgress()])
        .then(([all, ps, pr]) => {
          setInfo(all.find((s) => s.id === sheet) ?? null);
          setList(ps);
          setProg(pr);
          setErr(null);
        })
        .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
    }, [sheet]),
  );

  const topics = useMemo(() => [...new Set((list ?? []).map((p) => p.topic))], [list]);
  const shown = useMemo(
    () =>
      (list ?? []).filter((p) => {
        const st = prog[p.id]?.status;
        if (diff !== 'all' && p.difficulty !== diff) return false;
        if (topic !== 'all' && p.topic !== topic) return false;
        if (status === 'todo' && st === 'solved') return false;
        if (status === 'solved' && st !== 'solved') return false;
        if (status === 'revisit' && st !== 'revisit') return false;
        return true;
      }),
    [list, prog, diff, topic, status],
  );
  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const t of topics) {
      const items = shown.filter((p) => p.topic === t);
      if (!items.length) continue;
      const all = (list ?? []).filter((p) => p.topic === t);
      out.push({ kind: 'head', topic: t, total: all.length, done: all.filter((p) => prog[p.id]?.status === 'solved').length });
      for (const p of items) out.push({ kind: 'item', p });
    }
    return out;
  }, [topics, shown, list, prog]);

  const toggle = async (p: Problem, to: 'solved' | 'revisit') => {
    const cur = prog[p.id]?.status;
    const next = cur === to ? null : to;
    setProg((m) => {
      const n = { ...m };
      if (next) n[p.id] = { problem_id: p.id, status: next, language: m[p.id]?.language ?? null, code: m[p.id]?.code ?? null };
      else delete n[p.id];
      return n;
    });
    haptic(next === 'solved' ? 'success' : 'tap');
    try {
      await setProgress(p.id, next);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };

  const random = () => {
    const p = pickNext(shown, prog);
    if (!p) return showToast('Nothing left here to practise. Change the filters.');
    router.push({ pathname: '/code/problem/[id]', params: { id: p.id, d: diff, t: topic } });
  };

  const pad = wide ? 32 : 16;
  const solved = (list ?? []).filter((p) => prog[p.id]?.status === 'solved').length;
  const header = (
    <View style={{ paddingHorizontal: pad, paddingTop: 8, gap: 10, paddingBottom: 6 }}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/code'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
        <Icon as={ChevronLeft} size={24} color={c.tx} />
      </Pressable>
      <MonoLabel>{info?.kind === 'practice' ? 'Practice by topic' : 'Sheet'} · {list?.length ?? 0} questions</MonoLabel>
      <Text style={[{ fontSize: 30, letterSpacing: -0.9, color: c.tx }, weight(600)]}>{info?.title ?? ' '}</Text>
      {info?.blurb ? <Text style={[type.callout, { color: c.sub, maxWidth: 640 }]}>{info.blurb}</Text> : null}
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.s2, overflow: 'hidden', maxWidth: 640 }}>
        <View style={{ width: `${list?.length ? Math.round((solved / list.length) * 100) : 0}%`, height: 6, backgroundColor: sig.openToWork }} />
      </View>
      <Text style={[type.caption, { color: c.sub }]}>
        {solved} of {list?.length ?? 0} solved{info?.revisit ? ` · ${info.revisit} to revisit` : ''}
      </Text>
      <Button title="Random question" icon={Shuffle} onPress={random} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
      <HRow contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
        {(['all', 'easy', 'medium', 'hard'] as const).map((d) => (
          <Chip key={d} label={d === 'all' ? 'Any level' : DIFF_LABEL[d]} selected={diff === d} onPress={() => setDiff(d)} />
        ))}
        <View style={{ width: 1, backgroundColor: c.bd, marginHorizontal: 4 }} />
        {(
          [
            ['all', 'All'],
            ['todo', 'Not solved'],
            ['solved', 'Solved'],
            ['revisit', 'Revisit'],
          ] as const
        ).map(([k, l]) => (
          <Chip key={k} label={l} selected={status === k} onPress={() => setStatus(k)} />
        ))}
      </HRow>
      {topics.length > 1 ? (
        <HRow contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
          <Chip label="Every topic" selected={topic === 'all'} onPress={() => setTopic('all')} />
          {topics.map((t) => (
            <Chip key={t} label={t} selected={topic === t} onPress={() => setTopic(t)} />
          ))}
        </HRow>
      ) : null}
      {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}
      {!list && !err ? <ActivityIndicator color={c.sub} /> : null}
      {list && !rows.length ? <Text style={[type.callout, { color: c.sub, marginTop: 10 }]}>Nothing matches these filters.</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <FlatList
        data={rows}
        keyExtractor={(r) => (r.kind === 'head' ? 'h:' + r.topic : r.p.id)}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 60 }}
        initialNumToRender={30}
        windowSize={11}
        renderItem={({ item: r }) =>
          r.kind === 'head' ? (
            <View style={{ paddingHorizontal: pad, paddingTop: 18, paddingBottom: 6, flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={[type.headline, { color: c.tx }]}>{r.topic}</Text>
              <Text style={[type.caption, { color: c.sub }]}>
                {r.done}/{r.total}
              </Text>
            </View>
          ) : (
            <ProblemRow p={r.p} st={prog[r.p.id]?.status} pad={pad} onToggle={toggle} />
          )
        }
      />
    </SafeAreaView>
  );
}

function ProblemRow({ p, st, pad, onToggle }: { p: Problem; st?: string; pad: number; onToggle: (p: Problem, to: 'solved' | 'revisit') => void }) {
  const solved = st === 'solved';
  const open = () => (p.external_url ? Linking.openURL(p.external_url) : router.push({ pathname: '/code/problem/[id]', params: { id: p.id } }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: pad, minHeight: 52, borderTopWidth: 0.5, borderTopColor: c.bd, gap: 10 }}>
      <Pressable
        onPress={() => onToggle(p, 'solved')}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: solved }}
        accessibilityLabel={`Mark ${p.title} solved`}
        hitSlop={8}
        style={{ width: 22, height: 22, borderRadius: 11, borderWidth: solved ? 0 : 1.5, borderColor: c.bd, backgroundColor: solved ? sig.openToWork : 'transparent', alignItems: 'center', justifyContent: 'center' }}
      >
        {solved ? <Icon as={Check} size={14} color="#0A0A0A" /> : null}
      </Pressable>
      <Pressable onPress={open} accessibilityRole="link" style={({ pressed }) => ({ flex: 1, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
        <Text style={[type.body, { color: c.tx }]} numberOfLines={2}>
          {p.title}
          {p.must_do ? <Text style={[type.caption, { color: c.ac }]}>{'  '}MUST DO</Text> : null}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 2, alignItems: 'center' }}>
          <Text style={[type.caption, { color: DIFF_COLOR[p.difficulty] }]}>{DIFF_LABEL[p.difficulty]}</Text>
          <Text style={[type.caption, { color: c.sub }]}>{p.external_url ? 'LeetCode' : KIND_LABEL[p.kind]}</Text>
          {p.external_url ? <Icon as={ExternalLink} size={12} color={c.sub} /> : null}
        </View>
      </Pressable>
      <Pressable onPress={() => onToggle(p, 'revisit')} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: st === 'revisit' }} accessibilityLabel={`Revisit ${p.title}`}>
        <Icon as={Star} size={18} color={st === 'revisit' ? sig.gold : c.sub} fill={st === 'revisit' ? sig.gold : 'none'} />
      </Pressable>
    </View>
  );
}
