// Badges: every achievement, drawn. Earned in colour, locked as outlines with real progress and "how to earn".
// /badges (mine) or /badges?user=<id> (someone else's shelf).
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Palette, Trophy } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BadgeArt, BadgeGrid, CATEGORY_LABEL } from '../components/Badges';
import { RightRail } from '../components/RightRail';
import { AccentTitle, Button, Chip, Empty, Icon, MonoLabel, useWide } from '../components/ui';
import { BadgeCategory, BadgeItem, evaluateMyRewards, loadBadgeBoard } from '../data/rewards';
import { useStore } from '../data/store';
import { haptic, winPattern } from '../theme/haptics';
import { c, mono, sig, type } from '../theme/tokens';

const CATS: (BadgeCategory | 'all')[] = ['all', 'community', 'building', 'learning', 'streaks', 'games', 'mentor', 'ambassador', 'hiring'];
const RARITY_LABEL = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };

export default function Badges() {
  const { user } = useLocalSearchParams<{ user?: string }>();
  const { state, mode, showToast } = useStore();
  const wide = useWide();
  const me = state.meId!;
  const uid = user || me;
  const isMe = uid === me;
  const who = state.users[uid];
  const [items, setItems] = useState<BadgeItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState<BadgeCategory | 'all'>('all');
  const [open, setOpen] = useState<BadgeItem | null>(null);
  const [fresh, setFresh] = useState<BadgeItem[]>([]);
  const [checking, setChecking] = useState(false);

  const load = useCallback(
    () =>
      loadBadgeBoard(uid)
        .then((b) => {
          setItems(b);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : String(e))),
    [uid],
  );
  useEffect(() => {
    if (mode === 'cloud') load();
  }, [mode, load]);

  const check = async () => {
    setChecking(true);
    try {
      const r = await evaluateMyRewards();
      const next = await loadBadgeBoard(uid);
      setItems(next);
      const got = next.filter((b) => r.badges.includes(b.id));
      if (got.length) {
        winPattern();
        setFresh(got);
      } else {
        haptic('tick');
        showToast(r.throttled ? 'Checked a moment ago. Everything is up to date.' : 'All caught up. Keep going: progress bars show what is next.');
      }
    } catch (e) {
      haptic('error');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };

  const shown = useMemo(() => (items ?? []).filter((b) => cat === 'all' || b.category === cat), [items, cat]);
  const earned = (items ?? []).filter((b) => b.earnedAt != null);
  const latest = [...earned].sort((a, b) => (b.earnedAt ?? 0) - (a.earnedAt ?? 0))[0];
  const closest = (items ?? [])
    .filter((b) => b.earnedAt == null && b.target && (b.current ?? 0) > 0)
    .sort((a, b) => (b.current ?? 0) / (b.target ?? 1) - (a.current ?? 0) / (a.target ?? 1))[0];

  const body = (
    <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 60 }} showsVerticalScrollIndicator={!wide}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Leaderboard" small variant="secondary" icon={Trophy} onPress={() => router.push('/leaderboard')} />
          {isMe ? <Button title="Customize" small variant="secondary" icon={Palette} onPress={() => router.push('/customize')} /> : null}
        </View>
      </View>
      <MonoLabel style={{ marginTop: 8 }}>{isMe ? 'Your trophy shelf' : `@${who?.username ?? 'member'}'s trophy shelf`}</MonoLabel>
      <View style={{ marginTop: 4 }}>
        <AccentTitle text="Earn your" accent="badges." />
      </View>

      {mode !== 'cloud' ? (
        <Empty title="Badges need an account" body="Sign up to earn badges from real posts, answers, streaks and shipped projects." />
      ) : error ? (
        <Empty title="Couldn't load badges" body={error} />
      ) : !items ? (
        <Text style={[type.footnote, { color: c.sub, marginTop: 20 }]}>Loading badges…</Text>
      ) : (
        <>
          <View style={{ marginTop: 16, borderRadius: 28, backgroundColor: sig.violet, padding: 20, flexDirection: wide ? 'row' : 'column', gap: 18 }}>
            <View style={{ flex: 1 }}>
              <MonoLabel color={sig.onVioletSub}>Collected</MonoLabel>
              <Text style={{ ...type.display, color: sig.onViolet, fontSize: 44, lineHeight: 50 }}>
                {earned.length}
                <Text style={{ fontSize: 22, color: sig.onVioletSub }}> / {items.length}</Text>
              </Text>
              <Text style={[type.footnote, { color: sig.onVioletSub, marginTop: 4 }]}>
                {latest ? `Latest: ${latest.name}` : isMe ? 'Your first badge is one post away.' : 'No badges yet.'}
              </Text>
              {closest ? (
                <Text style={[type.footnote, { color: sig.onViolet, marginTop: 10 }]}>
                  Closest: {closest.name} · {closest.current}/{closest.target}
                </Text>
              ) : null}
              {isMe ? (
                <Pressable
                  onPress={check}
                  disabled={checking}
                  style={{ alignSelf: 'flex-start', marginTop: 14, height: 34, paddingHorizontal: 16, borderRadius: 17, backgroundColor: '#FFFFFF', justifyContent: 'center', opacity: checking ? 0.6 : 1 }}
                  accessibilityRole="button"
                >
                  <Text style={[type.buttonSmall, { color: '#0A0A0A' }]}>{checking ? 'Checking…' : 'Check for new badges'}</Text>
                </Pressable>
              ) : null}
            </View>
            {earned.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, maxWidth: wide ? 320 : undefined }}>
                {earned.slice(-8).map((b) => (
                  <BadgeArt key={b.id} icon={b.icon} tier={b.tier} category={b.category} earned size={44} />
                ))}
              </View>
            ) : null}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 16 }}>
            {CATS.map((k) => {
              const n = (items ?? []).filter((b) => (k === 'all' || b.category === k) && b.earnedAt != null).length;
              const t = (items ?? []).filter((b) => k === 'all' || b.category === k).length;
              return <Chip key={k} label={`${k === 'all' ? 'All' : CATEGORY_LABEL[k]} ${n}/${t}`} selected={cat === k} onPress={() => setCat(k)} />;
            })}
          </ScrollView>
          <BadgeGrid items={shown} onPress={setOpen} columns={wide ? 7 : 4} size={wide ? 68 : 56} />
        </>
      )}

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={{ flex: 1, backgroundColor: c.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 }} onPress={() => setOpen(null)}>
          {open ? (
            <Pressable style={{ width: '100%', maxWidth: 380, borderRadius: 22, backgroundColor: c.bg, borderWidth: 0.5, borderColor: c.bd, padding: 22, alignItems: 'center' }}>
              <BadgeArt icon={open.icon} tier={open.tier} category={open.category} earned={open.earnedAt != null} size={110} celebrate={open.earnedAt != null} />
              <MonoLabel style={{ marginTop: 14 }}>
                {CATEGORY_LABEL[open.category]} · {open.tier} · {RARITY_LABEL[open.rarity]}
              </MonoLabel>
              <Text style={[type.title2, { color: c.tx, marginTop: 6, textAlign: 'center' }]}>{open.name}</Text>
              <Text style={[type.callout, { color: c.sub, marginTop: 6, textAlign: 'center' }]}>{open.description}</Text>
              <View style={{ alignSelf: 'stretch', marginTop: 16, borderRadius: 14, backgroundColor: c.s1, padding: 12 }}>
                <MonoLabel>{open.earnedAt ? 'Earned' : 'How to earn'}</MonoLabel>
                <Text style={[type.footnote, { color: c.tx, marginTop: 4 }]}>
                  {open.earnedAt ? new Date(open.earnedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : open.how}
                </Text>
                {!open.earnedAt && open.target ? (
                  <Text style={{ fontFamily: mono, fontSize: 11, color: c.sub, marginTop: 6 }}>
                    PROGRESS {open.current ?? 0} / {open.target}
                  </Text>
                ) : null}
              </View>
              <Text style={[type.caption, { color: c.sub, marginTop: 10 }]}>
                {open.holders === 0 ? 'Nobody has this yet. Be the first.' : `${open.holders} member${open.holders === 1 ? '' : 's'} ${open.holders === 1 ? 'has' : 'have'} this`}
              </Text>
              <Button title="Close" variant="secondary" small style={{ marginTop: 14 }} onPress={() => setOpen(null)} />
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>

      <Modal visible={fresh.length > 0} transparent animationType="fade" onRequestClose={() => setFresh([])}>
        <View style={{ flex: 1, backgroundColor: c.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View style={{ width: '100%', maxWidth: 380, borderRadius: 28, backgroundColor: c.bg, borderWidth: 0.5, borderColor: c.bd, padding: 24, alignItems: 'center' }}>
            <MonoLabel>Badge unlocked</MonoLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 16 }}>
              {fresh.map((b) => (
                <BadgeArt key={b.id} icon={b.icon} tier={b.tier} category={b.category} earned size={fresh.length > 1 ? 72 : 120} celebrate />
              ))}
            </View>
            <Text style={[type.title2, { color: c.tx, marginTop: 14, textAlign: 'center' }]}>{fresh.map((b) => b.name).join(', ')}</Text>
            <Text style={[type.footnote, { color: c.sub, marginTop: 6, textAlign: 'center' }]}>New looks may have unlocked too. Check Customize.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
              <Button title="Customize" small onPress={() => { setFresh([]); router.push('/customize'); }} />
              <Button title="Nice" small variant="secondary" onPress={() => setFresh([])} />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
          <RightRail />
        </View>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}
