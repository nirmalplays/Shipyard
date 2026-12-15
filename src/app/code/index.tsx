// Practice hub: the DSA interview sheet, practice by topic (code, SQL, HTML/CSS, quizzes and typed answers, whichever
// fits the topic) and the playground. Progress is private to the member.
import { router, useFocusEffect } from 'expo-router';
import { ChevronLeft, Code2, Play } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, MonoLabel, useWide } from '../../components/ui';
import { DIFF_COLOR, SheetSummary, sheetSummaries } from '../../data/coding';
import { useStore } from '../../data/store';
import { RUNNABLE_HERE } from '../../lib/runner';
import { c, serifItalic, sig, type, weight } from '../../theme/tokens';

export default function CodeHub() {
  const { mode } = useStore();
  const wide = useWide();
  const [sheets, setSheets] = useState<SheetSummary[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (mode !== 'cloud') return;
      sheetSummaries()
        .then((s) => {
          setSheets(s);
          setErr(null);
        })
        .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
    }, [mode]),
  );
  const pad = wide ? 32 : 16;
  const curated = (sheets ?? []).filter((s) => s.kind !== 'practice');
  const topics = (sheets ?? []).filter((s) => s.kind === 'practice');
  const solved = (sheets ?? []).reduce((a, s) => a + s.solved, 0);
  const total = (sheets ?? []).reduce((a, s) => a + s.total, 0);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={{ paddingHorizontal: pad, paddingTop: 8 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/learn'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <MonoLabel>Practice · {solved} of {total} done</MonoLabel>
          <Text style={[{ fontSize: 34, letterSpacing: -1, color: c.tx, marginTop: 4 }, weight(500)]}>
            Practice like it&apos;s the <Text style={[serifItalic, { color: c.ac }]}>interview.</Text>
          </Text>
          <Text style={[type.callout, { color: c.sub, marginTop: 6, maxWidth: 640 }]}>
            Write code and run it against tests, query real little databases, build pages in HTML and CSS, and answer quick questions on the tools you can&apos;t run here. Easy, medium and hard.
          </Text>
          {!RUNNABLE_HERE ? (
            <Text style={[type.footnote, { color: c.sub, marginTop: 8 }]}>Quizzes and typed answers work here. To run code on your phone, update to the latest Shipyard app from shipyardapp.vercel.app, or use the web app.</Text>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: pad, marginTop: 20, gap: 12, flexDirection: wide ? 'row' : 'column' }}>
          {curated.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => router.push(`/code/${s.id}`)}
              accessibilityRole="link"
              style={({ pressed }) => ({ flex: wide ? 1 : undefined, borderRadius: 22, padding: 18, backgroundColor: sig.violet, overflow: 'hidden', transform: [{ scale: pressed ? 0.98 : 1 }] })}
            >
              <View style={{ position: 'absolute', right: -30, top: -40, width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.10)' }} />
              <MonoLabel color="rgba(255,255,255,0.8)">SHEET · {s.total} PROBLEMS</MonoLabel>
              <Text style={[{ fontSize: 24, letterSpacing: -0.5, color: '#FFFFFF', marginTop: 6 }, weight(600)]}>{s.title}</Text>
              <Text style={[type.footnote, { color: 'rgba(255,255,255,0.85)', marginTop: 4, maxWidth: 380 }]}>{s.blurb}</Text>
              <Bar done={s.solved} total={s.total} color="#FFFFFF" track="rgba(255,255,255,0.25)" />
              <Text style={[type.caption, { color: 'rgba(255,255,255,0.85)', marginTop: 6 }]}>
                {s.solved} solved{s.revisit ? ` · ${s.revisit} to revisit` : ''}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => router.push('/code/playground')}
            accessibilityRole="link"
            style={({ pressed }) => ({ flex: wide ? 1 : undefined, borderRadius: 22, padding: 18, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon as={Play} size={16} color={c.ac} />
              <MonoLabel>PLAYGROUND</MonoLabel>
            </View>
            <Text style={[{ fontSize: 24, letterSpacing: -0.5, color: c.tx, marginTop: 6 }, weight(600)]}>Run anything</Text>
            <Text style={[type.footnote, { color: c.sub, marginTop: 4 }]}>Python, JavaScript, TypeScript, Java, C++ and C, SQL on a sample database, and HTML with a live preview. Nothing to install.</Text>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: pad, marginTop: 26 }}>
          <MonoLabel>Practice by topic</MonoLabel>
          {!sheets && !err ? <ActivityIndicator color={c.sub} style={{ marginTop: 16 }} /> : null}
          {err ? <Text style={[type.footnote, { color: c.danger, marginTop: 10 }]}>{err}</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
            {topics.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => router.push(`/code/${s.id}`)}
                accessibilityRole="link"
                accessibilityLabel={`${s.title}, ${s.solved} of ${s.total} done`}
                style={({ pressed }) => ({ width: wide ? 260 : '48%', flexGrow: wide ? 0 : 1, borderRadius: 18, padding: 14, borderWidth: 0.5, borderColor: c.bd, backgroundColor: pressed ? c.s2 : c.s1, gap: 4 })}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon as={Code2} size={14} color={c.sub} />
                  <Text style={[type.bodyMedium, { color: c.tx, flex: 1 }]} numberOfLines={1}>
                    {s.title}
                  </Text>
                </View>
                <Text style={[type.caption, { color: c.sub }]} numberOfLines={2}>
                  {s.blurb}
                </Text>
                <Bar done={s.solved} total={s.total} color={c.ac} track={c.s2} />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                  <Text style={[type.caption, { color: c.sub, flex: 1 }]}>
                    {s.solved}/{s.total}
                  </Text>
                  <Text style={[type.caption, { color: DIFF_COLOR.easy }]}>{s.easy}</Text>
                  <Text style={[type.caption, { color: DIFF_COLOR.medium }]}>{s.medium}</Text>
                  <Text style={[type.caption, { color: DIFF_COLOR.hard }]}>{s.hard}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Bar({ done, total, color, track }: { done: number; total: number; color: string; track: string }) {
  return (
    <View style={{ height: 4, borderRadius: 2, backgroundColor: track, marginTop: 10, overflow: 'hidden' }}>
      <View style={{ width: `${total ? Math.round((done / total) * 100) : 0}%`, height: 4, backgroundColor: color }} />
    </View>
  );
}
