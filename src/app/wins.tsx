// Got Hired wall: real wins (hires, gigs, shipped, interviews) with Cheer, filters and a "share your win" composer.
import { useLocalSearchParams } from 'expo-router';
import { PartyPopper } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SoftEmpty, WinCard } from '../components/ExploreCards';
import { WIN_LABELS } from '../components/WinComposer';
import { AccentTitle, Chip, Header, Icon, MonoLabel, PressableScale, useWide } from '../components/ui';
import { useStore } from '../data/store';
import type { WinType } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';

type Filter = 'all' | WinType;
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All wins' },
  { id: 'job', label: 'Got hired' },
  { id: 'gig', label: 'Paid gigs' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'interview', label: 'Interviews' },
];
const PLACEHOLDER: Record<WinType, string> = {
  job: 'e.g. Joined a Bengaluru startup as a junior frontend dev',
  gig: 'e.g. First paid freelance gig: a landing page for a local cafe',
  shipped: 'e.g. Shipped my expense tracker to the Play Store',
  interview: 'e.g. Cleared round 2 at a fintech startup',
};

/** Pill on the violet hero: white with violet text, or a translucent quiet variant. */
function HeroPill({ label, onPress, quiet, disabled }: { label: string; onPress: () => void; quiet?: boolean; disabled?: boolean }) {
  return (
    <PressableScale
      onPress={() => {
        if (disabled) return haptic('warning');
        haptic('tap');
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={{ height: 36, paddingHorizontal: 16, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: disabled ? 0.5 : 1, backgroundColor: quiet ? 'rgba(255,255,255,0.16)' : '#FFFFFF' }}
    >
      {quiet ? null : <Icon as={PartyPopper} size={15} color={sig.violet} />}
      <Text style={[type.buttonSmall, { color: quiet ? '#FFFFFF' : sig.violet }]}>{label}</Text>
    </PressableScale>
  );
}

export default function WinsWall() {
  const { state, actions } = useStore();
  const params = useLocalSearchParams<{ compose?: string }>();
  const wide = useWide();
  const [filter, setFilter] = useState<Filter>('all');
  const [period, setPeriod] = useState<'week' | 'all'>('all');
  const [kind, setKind] = useState<WinType>('job');
  const [text, setText] = useState('');
  const [composing, setComposing] = useState(params.compose === '1');
  const [now] = useState(() => Date.now());

  const all = useMemo(() => state.wins.filter((w) => !state.blocked.includes(w.userId) && state.users[w.userId]), [state.wins, state.blocked, state.users]);
  const count = (t: WinType) => all.filter((w) => w.type === t).length;
  const week = all.filter((w) => now - w.createdAt < 7 * 86_400_000).length;
  const list = all
    .filter((w) => filter === 'all' || w.type === filter)
    .filter((w) => period === 'all' || now - w.createdAt < 7 * 86_400_000)
    .sort((a, b) => b.createdAt - a.createdAt);
  const cols = wide ? 2 : 1;

  const share = () => {
    const body = text.trim();
    if (!body) return;
    haptic('success');
    actions.postWin(kind, body);
    setText('');
    setComposing(false);
    setFilter('all');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 48, width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
        <Header title="" back />
        <AccentTitle text="The got hired" accent="wall." />
        <Text style={[type.callout, { color: c.sub, marginTop: 6 }]}>Built by the unemployed, for the unemployed. Every win here started as someone stuck.</Text>

        {/* Hero: the one violet card. Every number is counted from real posted wins. */}
        <View style={{ marginTop: 18, borderRadius: 28, backgroundColor: sig.violet, padding: 20, gap: 16 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 22 }}>
            {(
              [
                ['Hired', count('job')],
                ['Paid gigs', count('gig')],
                ['Shipped', count('shipped')],
                ['Interviews', count('interview')],
                ['This week', week],
              ] as const
            ).map(([label, n]) => (
              <View key={label}>
                <Text style={{ fontSize: 34, lineHeight: 38, letterSpacing: -1.4, color: '#FFFFFF', ...weight(300) }}>{n}</Text>
                <MonoLabel color={sig.onVioletSub}>{label}</MonoLabel>
              </View>
            ))}
          </View>
          {composing ? (
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {(Object.keys(WIN_LABELS) as WinType[]).map((k) => (
                  <Chip key={k} label={WIN_LABELS[k]} selected={kind === k} onPress={() => setKind(k)} color="#FFFFFF" />
                ))}
              </View>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={PLACEHOLDER[kind]}
                placeholderTextColor={sig.onVioletSub}
                multiline
                maxLength={280}
                autoFocus
                accessibilityLabel="Your win"
                style={[type.body, { minHeight: 70, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', color: '#FFFFFF', padding: 12, textAlignVertical: 'top' }]}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <HeroPill label="Celebrate it" onPress={share} disabled={!text.trim()} />
                <HeroPill label="Cancel" quiet onPress={() => setComposing(false)} />
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <HeroPill label="Share your win" onPress={() => setComposing(true)} />
              <Text style={[type.footnote, { color: sig.onVioletSub, flex: 1, minWidth: 180 }]}>Small wins count: an interview call, a merged PR, a first client.</Text>
            </View>
          )}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20 }}>
          {FILTERS.map((f) => (
            <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
          ))}
          <View style={{ width: 1, backgroundColor: c.bd, marginHorizontal: 4 }} />
          <Chip label="This week" selected={period === 'week'} onPress={() => setPeriod(period === 'week' ? 'all' : 'week')} />
        </View>

        <View style={{ marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {list.map((w) => (
            <View key={w.id} style={{ width: cols > 1 ? '49%' : '100%', flexGrow: 1 }}>
              <WinCard w={w} big />
            </View>
          ))}
        </View>
        {!list.length ? (
          <SoftEmpty
            icon={PartyPopper}
            title={all.length ? 'No wins match this filter' : 'Be the first win on the wall'}
            body={all.length ? 'Try another filter.' : 'Post your interview call, your first gig or the thing you shipped. Others will cheer you on.'}
            cta={all.length ? undefined : 'Share a win'}
            onPress={all.length ? undefined : () => setComposing(true)}
          />
        ) : null}
        <Text style={[type.caption, { color: c.sub, marginTop: 18 }]}>
          Wins are posted by members and are not verified by Shipyard.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
