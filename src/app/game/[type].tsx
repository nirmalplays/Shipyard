// One daily game. Answers are checked on the server in cloud mode (never sent to the client).
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { HowToPlay } from '../../components/GameRules';
import { AccentTitle, Button, Header, MonoLabel, Screen } from '../../components/ui';
import { GameResult, GameSession, GameType, useStore } from '../../data/store';
import { haptic, winPattern } from '../../theme/haptics';
import { c, mono, sig, type, weight } from '../../theme/tokens';

const NAME: Record<GameType, string> = { stackle: 'Stackle', output: 'Output', bug: 'Spot the Bug' };
const TILE: Record<string, string> = { g: sig.violet, y: '#A78BFA', x: c.s2 };

export default function Game() {
  const { type: kind } = useLocalSearchParams<{ type: GameType }>();
  const { actions } = useStore();
  const [session, setSession] = useState<GameSession | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<GameResult | null>(null);
  const [guesses, setGuesses] = useState<{ word: string; marks: string }[]>([]);
  const [word, setWord] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!NAME[kind]) return;
    actions
      .startGame(kind)
      .then((s) => {
        setSession(s);
        setGuesses(s.play.guesses.filter((g) => g.word).map((g) => ({ word: g.word!, marks: g.marks ?? '' })));
        if (s.play.finished) {
          setResult({ solved: s.play.solved, points: s.play.points, seconds: s.play.seconds ?? 0, answer: s.answer });
          // Show the line / option they picked when they come back to a finished game.
          const mine = s.play.guesses.find((g) => g.answer != null)?.answer;
          if (mine != null) setPicked(String(mine));
        }
      })
      .catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [actions, kind]);

  if (!NAME[kind]) return null;

  const finish = (r: GameResult) => {
    setResult(r);
    if (r.solved) winPattern();
    else haptic('error');
  };

  const answer = async (a: string) => {
    if (!session || busy || result) return;
    setPicked(a);
    setBusy(true);
    try {
      finish(await actions.answerGame(session, a));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const guess = async () => {
    if (!session || busy || result) return;
    const w = word.trim().toUpperCase();
    if (w.length !== 5) {
      haptic('warning');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const r = await actions.stackleGuess(session, w);
      setGuesses((g) => [...g, { word: w, marks: r.marks ?? '' }]);
      setWord('');
      haptic(r.marks === 'ggggg' ? 'success' : 'tap');
      if (r.done) finish(r);
    } catch (e) {
      haptic('error');
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const p = session?.puzzle;
  return (
    <Screen>
      <Header title={NAME[kind]} back />
      {kind === 'stackle' ? <AccentTitle text="Guess the" accent="word." /> : kind === 'output' ? <AccentTitle text="What does it" accent="print?" /> : <AccentTitle text="Find the" accent="bug." />}
      <Text style={[kind === 'stackle' ? type.footnote : type.footnote, { color: c.sub }]}>
        {kind === 'stackle'
          ? 'Five letters, six tries. Violet = right spot, lilac = in the word.'
          : kind === 'output'
            ? 'One attempt. Faster correct answers score more.'
            : `${p?.hint ?? ''} Tap the broken line. One attempt.`}
      </Text>
      {!result ? <HowToPlay game={kind} /> : null}
      {err ? <Text style={[type.footnote, { color: c.danger }]}>{err}</Text> : null}

      {kind === 'stackle' ? (
        <View style={{ gap: 6, alignItems: 'center', marginTop: 8 }}>
          {Array.from({ length: 6 }).map((_, row) => {
            const g = guesses[row];
            const letters = g ? g.word : row === guesses.length && !result ? word.toUpperCase().padEnd(5) : '     ';
            return (
              <View key={row} style={{ flexDirection: 'row', gap: 6 }}>
                {letters.split('').map((ch, i) => (
                  <View
                    key={i}
                    style={{ width: 52, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: g ? TILE[g.marks[i]] : 'transparent', borderWidth: g ? 0 : 0.5, borderColor: c.bd }}
                  >
                    <Text style={{ fontFamily: mono, fontSize: 22, color: g && g.marks[i] !== 'x' ? '#FFFFFF' : c.tx }}>{ch.trim()}</Text>
                  </View>
                ))}
              </View>
            );
          })}
          {!result ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignSelf: 'stretch' }}>
              <TextInput
                value={word}
                onChangeText={(t) => setWord(t.replace(/[^a-zA-Z]/g, '').slice(0, 5))}
                onSubmitEditing={guess}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="Type a 5-letter word"
                placeholderTextColor={c.sub}
                accessibilityLabel="Your guess"
                style={{ flex: 1, height: 50, borderRadius: 25, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 18, color: c.tx, fontFamily: mono, fontSize: 18, letterSpacing: 4 }}
              />
              <Button title="Guess" onPress={guess} loading={busy} disabled={word.length !== 5} />
            </View>
          ) : null}
        </View>
      ) : null}

      {kind === 'output' && p?.code ? (
        <View style={{ gap: 10 }}>
          <View style={{ borderRadius: 16, backgroundColor: '#0D0D10', padding: 16, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.14)' }}>
            <MonoLabel color="#71717A">{p.lang}</MonoLabel>
            <Text style={{ fontFamily: mono, fontSize: 14, lineHeight: 22, color: '#E4E4E7', marginTop: 8 }}>{p.code}</Text>
          </View>
          {p.options?.map((o, i) => {
            const chosen = picked === String(i);
            const right = result?.answer === String(i);
            return (
              <Pressable
                key={i}
                onPress={() => answer(String(i))}
                disabled={!!result}
                accessibilityRole="button"
                style={{
                  height: 52,
                  borderRadius: 16,
                  paddingHorizontal: 16,
                  justifyContent: 'center',
                  borderWidth: 0.5,
                  borderColor: right ? sig.openToWork : chosen ? c.ac : c.bd,
                  backgroundColor: right ? 'rgba(52,211,153,0.12)' : chosen ? c.acSoft : c.s1,
                }}
              >
                <Text style={{ fontFamily: mono, fontSize: 15, color: c.tx }}>{o}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {kind === 'bug' && p?.lines ? (
        <ScrollView horizontal contentContainerStyle={{ minWidth: '100%' }}>
          <View style={{ borderRadius: 16, backgroundColor: '#0D0D10', paddingVertical: 10, borderWidth: 0.5, borderColor: 'rgba(255,255,255,0.14)', flex: 1 }}>
            {p.lines.map((line, i) => {
              const chosen = picked === String(i);
              const right = result?.answer === String(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => answer(String(i))}
                  disabled={!!result}
                  accessibilityRole="button"
                  accessibilityLabel={`Line ${i + 1}: ${line}`}
                  style={{ flexDirection: 'row', gap: 12, paddingVertical: 6, paddingHorizontal: 14, backgroundColor: right ? 'rgba(52,211,153,0.18)' : chosen ? 'rgba(139,92,246,0.25)' : 'transparent' }}
                >
                  <Text style={{ fontFamily: mono, fontSize: 13, color: '#71717A', width: 18 }}>{i + 1}</Text>
                  <Text style={{ fontFamily: mono, fontSize: 13, color: '#E4E4E7' }}>{line}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      ) : null}

      {result ? (
        <View style={{ borderRadius: 22, padding: 18, backgroundColor: result.solved ? sig.violet : c.s1, borderWidth: result.solved ? 0 : 0.5, borderColor: c.bd, gap: 6 }}>
          <MonoLabel color={result.solved ? 'rgba(255,255,255,0.75)' : c.sub}>{result.solved ? 'Solved' : 'Not this time'}</MonoLabel>
          <Text style={{ fontSize: 26, letterSpacing: -0.8, color: result.solved ? '#FFFFFF' : c.tx, ...weight(400) }}>
            {result.solved ? (result.points > 0 ? `+${result.points} points in ${result.seconds}s` : 'Solved, no points this time') : kind === 'stackle' && result.answer ? `It was ${result.answer}` : 'Come back tomorrow'}
          </Text>
          {result.beatPct != null ? (
            <Text style={[type.footnote, { color: result.solved ? sig.onVioletSub : c.sub }]}>Faster than {result.beatPct}% of players today.</Text>
          ) : null}
          <Button title="Back to games" variant={result.solved ? 'neutral' : 'primary'} small style={{ alignSelf: 'flex-start', marginTop: 8 }} onPress={() => router.back()} />
        </View>
      ) : null}
    </Screen>
  );
}
