// "How to play" for the daily games: shown on the Play tab and at the top of every game (collapsible).
import { ChevronDown, ChevronUp, HelpCircle } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';
import { Icon } from './ui';

export type RulesKey = 'stackle' | 'output' | 'bug' | 'all';

const TILE = ({ bg, ch, light }: { bg: string; ch: string; light?: boolean }) => (
  <View style={{ width: 28, height: 28, borderRadius: 7, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontFamily: mono, fontSize: 13, color: light ? c.tx : '#FFFFFF' }}>{ch}</Text>
  </View>
);

export const RULES: Record<Exclude<RulesKey, 'all'>, { title: string; steps: string[] }> = {
  stackle: {
    title: 'Stackle',
    steps: [
      'Guess the 5-letter tech word in 6 tries (like API, CACHE or REDUX, always 5 letters).',
      'Type a word and tap Guess. Each letter changes colour:',
      'Violet: the letter is in the word and in the right spot. Lilac: it is in the word but in a different spot. Grey: not in the word.',
      'Use what you learn in the next guess. Fewer guesses and less time score more points.',
    ],
  },
  output: {
    title: 'Output',
    steps: [
      'Read the code snippet and work out exactly what it prints.',
      'Tap the answer you think is right. You get one attempt.',
      'A correct answer scores 10 points, plus up to 10 bonus points for speed.',
    ],
  },
  bug: {
    title: 'Spot the Bug',
    steps: [
      'The hint says what the code should do. One line stops it from doing that.',
      'Tap the broken line. You get one attempt.',
      'A correct answer scores 10 points, plus up to 10 bonus points for speed. The right line turns green after you answer.',
    ],
  },
};

const GENERAL = [
  'Three new games every day at midnight (India time). Everyone gets the same puzzles.',
  'Points count towards the weekly leaderboard: your Pod, college, friends or everyone.',
  'Play every day to build a streak: 7 days earns the Puzzle Week badge and the Arcade frame, 30 days the Puzzle Month badge and the Arcade cover.',
  'Answers are checked on the server, so the answer is never on your phone.',
];

function Bullets({ items }: { items: string[] }) {
  return (
    <View style={{ gap: 6 }}>
      {items.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={[type.footnote, { color: c.sub, width: 14 }]}>{i + 1}.</Text>
          <Text style={[type.footnote, { color: c.tx, flex: 1 }]}>{s}</Text>
        </View>
      ))}
    </View>
  );
}

/** Collapsible "How to play" card. Starts open when `open` is set (first visit). */
export function HowToPlay({ game, open: initial = false }: { game: RulesKey; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  return (
    <View style={{ borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1, overflow: 'hidden' }}>
      <Pressable
        onPress={() => {
          haptic('tick');
          setOpen((o) => !o);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 }}
      >
        <Icon as={HelpCircle} size={16} color={c.ac} />
        <Text style={[type.callout, weight(500), { color: c.tx, flex: 1 }]}>{game === 'all' ? 'How the daily games work' : 'How to play'}</Text>
        <Icon as={open ? ChevronUp : ChevronDown} size={16} color={c.sub} />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 12, paddingBottom: 14, gap: 12 }}>
          {game === 'all' ? (
            <>
              <Bullets items={GENERAL} />
              {(['stackle', 'output', 'bug'] as const).map((k) => (
                <View key={k} style={{ gap: 6 }}>
                  <Text style={[type.footnote, weight(600), { color: c.tx }]}>{RULES[k].title}</Text>
                  <Bullets items={RULES[k].steps} />
                </View>
              ))}
            </>
          ) : (
            <>
              <Bullets items={RULES[game].steps} />
              {game === 'stackle' ? (
                <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                  <TILE bg={sig.violet} ch="C" />
                  <TILE bg="#A78BFA" ch="A" />
                  <TILE bg={c.s2} ch="C" light />
                  <TILE bg={c.s2} ch="H" light />
                  <TILE bg={c.s2} ch="E" light />
                  <Text style={[type.caption, { color: c.sub, marginLeft: 8, flex: 1 }]}>C is right, A is elsewhere, the rest are not in the word.</Text>
                </View>
              ) : null}
              <Text style={[type.caption, { color: c.sub }]}>{GENERAL[0]}</Text>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}
