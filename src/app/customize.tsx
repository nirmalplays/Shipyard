// Studio: try on and equip earned cosmetics (decorations, nameplates, effects, covers, name styles, colours, titles).
// A dark showcase like a premium shop, but every item is earned by a benchmark (never sold). The server checks
// ownership on every equip. Tap anything (even locked items) to see it on your own live profile card.
import { router } from 'expo-router';
import { Award, Check, ChevronLeft, Lock, Sparkles } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarWithFrame, BundleBanner, CardFrame, cardFrameOverhang, wrapFrameUnderhang, DisplayName, IMG_PLATE_H, PlateFill, PlateRow, ProfileCover, ProfileEffect, ProTag, RankPill, styledName } from '../components/Flair';
import { Button, Icon, useWide } from '../components/ui';
import { Cosmetic, CosmeticType, equipCosmetic, invalidateFlair, loadMyCosmetics, loadRewardProfile, Rarity, RewardProfile } from '../data/rewards';
import { supabase } from '../lib/supabase';
import { useSharedValue } from 'react-native-reanimated';
import { FxPauseScope, fxPaused, pauseWhileScrolling } from '../components/fx/pause';
import { NAMECARD_IMAGES } from '../components/fx/namecardImages';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { mono, serifItalic, type, weight } from '../theme/tokens';

// The Studio is always dark, whatever the app theme: art reads best on near-black, like a gallery wall.
const D = {
  bg: '#0B0B0F',
  card: '#15151B',
  card2: '#1D1D25',
  well: '#101015',
  bd: 'rgba(255,255,255,0.07)',
  bd2: 'rgba(255,255,255,0.14)',
  tx: '#F5F5F7',
  sub: '#A1A1AC',
  faint: '#62626E',
  ac: '#8B7CFF',
};
const RARITY: Record<Rarity, { label: string; col: string; rank: number }> = {
  common: { label: 'Common', col: '#9A9AA6', rank: 0 },
  uncommon: { label: 'Uncommon', col: '#5BD49B', rank: 1 },
  rare: { label: 'Rare', col: '#5AA8FF', rank: 2 },
  epic: { label: 'Epic', col: '#B784FF', rank: 3 },
  legendary: { label: 'Legendary', col: '#FFB547', rank: 4 },
};

const TABS: { type: CosmeticType; label: string; hint: string }[] = [
  { type: 'card_frame', label: 'Card frames', hint: 'Illustrated art that hangs over the top of your profile card.' },
  { type: 'avatar_frame', label: 'Decorations', hint: 'Art that wraps your profile picture, everywhere it shows.' },
  { type: 'name_banner', label: 'Nameplates', hint: 'The background of your row in member lists, chats and leaderboards.' },
  { type: 'profile_effect', label: 'Effects', hint: 'An animation that plays over your profile card.' },
  { type: 'profile_cover', label: 'Covers', hint: 'The banner at the top of your profile.' },
  { type: 'name_font', label: 'Name style', hint: 'How your display name is written.' },
  { type: 'name_colour', label: 'Name colour', hint: 'Your name, tinted. Some shimmer.' },
  { type: 'title', label: 'Titles', hint: 'A line under your name.' },
];

const BANNER_COLOURS = ['#5B3DF5', '#0B0A12', '#1E3A8A', '#0F766E', '#B45309', '#BE185D', '#E11D48', '#16A34A', '#0EA5E9', '#7C3AED', '#334155', '#A16207'];

/** Showcase items first: illustrated, then shader art, then animated, then the classic flat ones. */
/** One-line pitch shown on a bundle's header in Customize. */
const BUNDLE_BLURB: Record<string, string> = { 'Anime Muses': 'Ten painted heroines that move: petals, neon, moonlight and sparks drift across your name.' };

const artScore = (x: Cosmetic) => (x.art.illo ? 3 : x.art.fx ? 2 : x.art.animated ? 1 : 0);
const isClassic = (x: Cosmetic) => x.type !== 'name_font' && x.type !== 'title' && x.type !== 'name_colour' && artScore(x) === 0;

export default function Customize() {
  const { mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const { width: winW } = useWindowDimensions();
  const [items, setItems] = useState<Cosmetic[] | null>(null);
  const [rp, setRp] = useState<RewardProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tabPick, setTab] = useState<CosmeticType>('card_frame');
  const [showClassic, setShowClassic] = useState(false);

  const load = useCallback(() => {
    Promise.all([loadMyCosmetics(), loadRewardProfile(me.id)])
      .then(([cs, p]) => {
        setItems(cs);
        setRp(p);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [me.id]);
  // Never leave live art frozen if the screen closes mid-scroll.
  useEffect(() => () => fxPaused.set(false), []);
  useEffect(() => {
    if (mode === 'cloud') load();
  }, [mode, load]);

  const equipped = (t: CosmeticType) => items?.find((x) => x.type === t && x.equipped) ?? null;
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [trying, setTrying] = useState<Partial<Record<CosmeticType, Cosmetic | null>>>({});
  const [focus, setFocus] = useState<{ type: CosmeticType; item: Cosmetic | null } | null>(null);
  const shown = (t: CosmeticType) => (t in trying ? (trying[t] ?? null) : equipped(t));
  const tryOn = (t: CosmeticType, item: Cosmetic | null) => {
    haptic('tick');
    setTrying((x) => ({ ...x, [t]: item }));
    setFocus({ type: t, item });
    if (!wide) scrollRef.current?.scrollTo({ y: 0, animated: true });
  };
  const resetTry = () => {
    setTrying({});
    setFocus(null);
  };
  const [bannerColor, setBannerColor] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== 'cloud') return;
    supabase
      .from('profiles')
      .select('banner_color')
      .eq('id', me.id)
      .maybeSingle()
      .then(({ data }) => setBannerColor((data?.banner_color as string | null) ?? null));
  }, [mode, me.id]);
  const saveBannerColor = async (hex: string | null) => {
    const prev = bannerColor;
    setBannerColor(hex);
    const { error: e } = await supabase.from('profiles').update({ banner_color: hex }).eq('id', me.id);
    if (e) {
      setBannerColor(prev);
      showToast(e.message);
    } else {
      haptic('success');
      invalidateFlair(me.id);
    }
  };

  const equip = async (t: CosmeticType, item: Cosmetic | null) => {
    if (item && !item.owned) {
      haptic('warning');
      showToast(`Locked. ${item.unlockText}.`);
      return;
    }
    if (item && !item.held) {
      haptic('warning');
      showToast(`${item.name} shows only while you hold the tier.`);
      return;
    }
    const key = `${t}:${item?.id ?? 'none'}`;
    setBusy(key);
    const prev = items;
    setItems((xs) => xs?.map((x) => (x.type === t ? { ...x, equipped: x.id === item?.id } : x)) ?? xs);
    try {
      await equipCosmetic(t, item?.id ?? null, me.id);
      haptic('success');
      setTrying((x) => {
        const n = { ...x };
        delete n[t];
        return n;
      });
      setFocus(null);
    } catch (e) {
      setItems(prev);
      haptic('error');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  // Only tabs that still have items (failed art is hidden server-side). Covers stay for the free plain colours.
  const tabs = items ? TABS.filter((t) => t.type === 'profile_cover' || items.some((x) => x.type === t.type)) : TABS;
  const tab: CosmeticType = tabs.some((t) => t.type === tabPick) ? tabPick : (tabs.find((t) => t.type === 'title') ?? tabs[0] ?? TABS[0]).type;
  const list = (items ?? [])
    .filter((x) => x.type === tab)
    .sort((a, b) => Number(b.equipped) - Number(a.equipped) || Number(b.owned) - Number(a.owned) || artScore(b) - artScore(a) || RARITY[b.rarity].rank - RARITY[a.rarity].rank);
  const showcase = list.filter((x) => !isClassic(x));
  const classic = list.filter(isClassic);
  // Discord-style shop bundles: a named set of 3+ items in this tab gets its own section above the rest.
  const bundles: [string, Cosmetic[]][] = [];
  for (const x of showcase) {
    const b = x.art.bundle;
    if (!b) continue;
    const hit = bundles.find(([n]) => n === b);
    if (hit) hit[1].push(x);
    else bundles.push([b, [x]]);
  }
  const shownBundles = bundles.filter(([, xs]) => xs.length >= 3);
  const inBundle = new Set(shownBundles.flatMap(([, xs]) => xs.map((x) => x.id)));
  const rest = showcase.filter((x) => !inBundle.has(x.id));
  const owned = items?.filter((x) => x.owned && x.unlockKind !== 'default').length ?? 0;
  const total = items?.filter((x) => x.unlockKind !== 'default').length ?? 0;
  const tabInfo = TABS.find((x) => x.type === tab)!;

  // Grid geometry: two columns on phones (nameplates are full width), more on wide screens.
  const pad = wide ? 28 : 16;
  const gap = 12;
  // Measured, so the grid fills whatever the right column really has (big monitors got a narrow strip before).
  const [measW, setMeasW] = useState(0);
  const listW = measW || (wide ? Math.max(320, winW - 340 - 28 * 3 - 280) : winW - pad * 2);
  const cols =
    tab === 'name_banner'
      ? listW >= 1050 ? 3 : listW >= 640 ? 2 : 1
      : Math.max(2, Math.min(6, Math.floor((listW + gap) / (wide ? 220 : 160))));
  const tileW = Math.floor((listW - gap * (cols - 1)) / cols);

  // Off-screen art stops animating: the banner once it scrolls out of view, and on phones the preview card too (on
  // wide screens it stays pinned beside the list, so it keeps moving).
  const contentRef = useRef<React.ComponentRef<typeof View>>(null);
  const previewRef = useRef<React.ComponentRef<typeof View>>(null);
  const bannerRef = useRef<React.ComponentRef<typeof View>>(null);
  const spans = useRef<Record<string, [number, number]>>({});
  const previewOff = useSharedValue(false);
  const bannerOff = useSharedValue(false);
  const viewH = useRef(800);
  const lastY = useRef(0);
  const applyVisibility = (y: number) => {
    const out = (k: string) => {
      const sp = spans.current[k];
      return !!sp && (sp[1] < y || sp[0] > y + viewH.current);
    };
    const p = !wide && out('preview');
    const b = out('banner');
    if (previewOff.get() !== p) previewOff.set(p);
    if (bannerOff.get() !== b) bannerOff.set(b);
  };
  const track = (key: string, ref: React.RefObject<React.ComponentRef<typeof View> | null>) => {
    const node = ref.current;
    const root = contentRef.current;
    if (!node || !root) return;
    node.measureLayout(root, (_x: number, y: number, _w: number, h: number) => {
      spans.current[key] = [y, y + h];
      applyVisibility(lastY.current);
    });
  };
  const onScroll = (e: { nativeEvent: { contentOffset: { y: number }; layoutMeasurement: { height: number } } }) => {
    pauseWhileScrolling.onScroll();
    lastY.current = e.nativeEvent.contentOffset.y;
    viewH.current = e.nativeEvent.layoutMeasurement.height;
    applyVisibility(lastY.current);
  };

  const preview = (
    <Preview
      me={me}
      rp={rp}
      bannerColor={bannerColor}
      cover={shown('profile_cover')}
      frame={shown('avatar_frame')}
      banner={shown('name_banner')}
      colour={shown('name_colour')}
      font={shown('name_font')}
      title={shown('title')}
      effect={shown('profile_effect')}
      card={shown('card_frame')}
      slot={tab}
    />
  );

  const focusBar = focus ? (
    <View style={{ marginTop: 12, borderRadius: 18, padding: 14, gap: 10, backgroundColor: D.card, borderWidth: 1, borderColor: focus.item && !focus.item.owned ? D.bd2 : D.ac }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {focus.item ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: RARITY[focus.item.rarity].col }} /> : null}
        <Text style={[type.callout, weight(600), { color: D.tx, flex: 1 }]} numberOfLines={1}>
          {focus.item ? focus.item.name : `No ${tabLabel(focus.type).toLowerCase()}`}
        </Text>
        {focus.item ? <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: RARITY[focus.item.rarity].col }}>{RARITY[focus.item.rarity].label.toUpperCase()}</Text> : null}
      </View>
      {focus.item?.description ? <Text style={[type.footnote, { color: D.sub }]}>{focus.item.description}</Text> : null}
      {focus.item && !focus.item.owned ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon as={Lock} size={13} color={D.sub} />
          <Text style={[type.footnote, { color: D.sub, flex: 1 }]}>{focus.item.unlockText}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {!focus.item || focus.item.owned ? (
          <Button
            title={focus.item?.equipped ? 'Equipped' : 'Equip'}
            small
            variant="accent"
            disabled={!!focus.item?.equipped}
            loading={busy === `${focus.type}:${focus.item?.id ?? 'none'}`}
            onPress={() => equip(focus.type, focus.item)}
          />
        ) : (
          <Button title="How to unlock" small variant="accent" icon={Award} onPress={() => router.push('/badges')} />
        )}
        <Pressable onPress={resetTry} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, borderWidth: 1, borderColor: D.bd2, justifyContent: 'center' }} accessibilityRole="button">
          <Text style={[type.footnote, weight(500), { color: D.tx }]}>Reset</Text>
        </Pressable>
      </View>
    </View>
  ) : null;

  // Stable tap handler so memoized tiles don't all re-render on every state change.
  const tryRef = useRef(tryOn);
  useEffect(() => {
    tryRef.current = tryOn;
  });
  const onTry = useCallback((x: Cosmetic) => tryRef.current(x.type, x), []);
  // Mount tiles a few per frame: each illustrated tile is a large vector drawing, and building a whole tab of them in
  // one frame froze the screen on tab switches.
  // Bundle cards count first, then the rest, so a tab with a big bundle also opens instantly.
  const bundleCount = shownBundles.reduce((n, [, xs]) => n + xs.length, 0);
  const [reveal, setReveal] = useState({ tab, n: 3 });
  const revealN = reveal.tab === tab ? reveal.n : 3;
  useEffect(() => {
    if (revealN >= bundleCount + rest.length) return;
    const id = requestAnimationFrame(() => setReveal({ tab, n: revealN + 3 }));
    return () => cancelAnimationFrame(id);
  }, [tab, revealN, rest.length, bundleCount]);
  const tile = (x: Cosmetic) => <Tile key={x.id} item={x} width={tileW} trying={focus?.item?.id === x.id} onTry={onTry} me={me} />;

  const body = (
    <ScrollView ref={scrollRef} {...pauseWhileScrolling} onScroll={onScroll} style={{ backgroundColor: D.bg }} contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: 80 }} showsVerticalScrollIndicator={!wide}>
      <View ref={contentRef} collapsable={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={D.tx} />
        </Pressable>
        <Pressable onPress={() => router.push('/badges')} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: D.card, borderWidth: 1, borderColor: D.bd }} accessibilityRole="button">
          <Icon as={Award} size={15} color={D.tx} />
          <Text style={[type.footnote, weight(500), { color: D.tx }]}>How to unlock more</Text>
        </Pressable>
      </View>
      <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.5, color: D.sub, marginTop: 6 }}>
        {items ? `STUDIO · ${owned} OF ${total} UNLOCKED` : 'STUDIO'}
      </Text>
      <Text style={{ fontSize: 34, lineHeight: 40, letterSpacing: -1, color: D.tx, ...weight(500), marginTop: 2 }}>
        Make it <Text style={[serifItalic, { fontSize: 38, color: D.ac }]}>yours.</Text>
      </Text>

      {mode !== 'cloud' ? (
        <Text style={[type.callout, { color: D.sub, marginTop: 20 }]}>Customizing needs an account. Decorations, nameplates and effects are earned with real activity.</Text>
      ) : error ? (
        <Text style={[type.callout, { color: D.sub, marginTop: 20 }]}>Couldn&apos;t load your cosmetics: {error}</Text>
      ) : !items ? (
        <Text style={[type.footnote, { color: D.sub, marginTop: 20 }]}>Loading…</Text>
      ) : (
        <View style={wide ? { flexDirection: 'row', gap: 28, alignItems: 'flex-start', marginTop: 18 } : { marginTop: 18 }}>
          <View style={wide ? ({ width: 340, position: Platform.OS === 'web' ? 'sticky' : 'relative', top: 12, zIndex: 2 } as unknown as ViewStyle) : undefined}>
            <View ref={previewRef} collapsable={false} onLayout={() => track('preview', previewRef)}>
              <FxPauseScope paused={previewOff}>{preview}</FxPauseScope>
            </View>
            {focusBar ?? <Text style={[type.caption, { color: D.sub, marginTop: 12 }]}>Tap anything to see it on your profile, even locked items.</Text>}
          </View>

          <View style={{ flex: 1, minWidth: 0, marginTop: wide ? 0 : 24 }} onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (Math.abs(w - measW) > 2) setMeasW(w); }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: wide ? 0 : -pad }}>
              <View style={{ width: wide ? 0 : pad - 8 }} />
              {tabs.map((t) => {
                const on = t.type === tab;
                const n = items.filter((x) => x.type === t.type);
                return (
                  <Pressable
                    key={t.type}
                    onPress={() => {
                      haptic('tick');
                      setTab(t.type);
                      setShowClassic(false);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={{ height: 38, paddingHorizontal: 14, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? D.tx : D.card, borderWidth: 1, borderColor: on ? D.tx : D.bd }}
                  >
                    <Text style={[type.footnote, weight(600), { color: on ? D.bg : D.tx }]}>{t.label}</Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, color: on ? '#55555F' : D.faint }}>
                      {n.filter((x) => x.owned).length}/{n.length}
                    </Text>
                  </Pressable>
                );
              })}
              <View style={{ width: wide ? 0 : pad - 8 }} />
            </ScrollView>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, marginBottom: 14 }}>
              <Text style={[type.footnote, { color: D.sub, flex: 1 }]}>{tabInfo.hint}</Text>
              <NoneChip selected={!equipped(tab)} trying={focus?.type === tab && !focus.item} onPress={() => tryOn(tab, null)} />
            </View>

            {tab === 'profile_cover' ? (
              <View style={{ marginBottom: 18 }}>
                <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.5, color: D.faint, marginBottom: 8 }}>PLAIN COLOUR · FREE</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  <Pressable onPress={() => saveBannerColor(null)} accessibilityLabel="No banner colour" style={{ width: 36, height: 36, borderRadius: 18, borderWidth: !bannerColor ? 2 : 1, borderColor: !bannerColor ? D.ac : D.bd2, backgroundColor: D.card2 }} />
                  {BANNER_COLOURS.map((h) => (
                    <Pressable key={h} onPress={() => saveBannerColor(h)} accessibilityLabel={`Banner colour ${h}`} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: h, borderWidth: bannerColor === h ? 2.5 : 1, borderColor: bannerColor === h ? D.tx : D.bd2 }} />
                  ))}
                </View>
              </View>
            ) : null}

            {shownBundles.map(([name, xs]) => {
              // Discord shop style: a big collection hero (art, NEW tag, name, pitch, how many you own), then its items in a grid.
              const hero = xs.find((x) => x.art.hero) ?? xs[0];
              const keyArt = hero.art.bundleImg && NAMECARD_IMAGES[hero.art.bundleImg] ? hero.art.bundleImg : null;
              const have = xs.filter((x) => x.owned).length;
              const blurb = xs[0].art.bundleBlurb ?? BUNDLE_BLURB[name];
              // The bundle sits in its own tinted panel so it reads as one set, apart from the loose items below.
              const inner = 12;
              const bW = Math.floor((listW - inner * 2 - 2 - gap * (cols - 1)) / cols);
              return (
                <View key={name} style={{ marginBottom: 30, padding: inner, borderRadius: 26, borderWidth: 1, borderColor: 'rgba(167,139,250,0.45)', backgroundColor: 'rgba(124,92,255,0.10)' }}>
                  <View ref={bannerRef} collapsable={false} onLayout={() => track('banner', bannerRef)} style={{ width: listW - inner * 2 - 2, height: keyArt ? (wide ? 280 : 190) : wide ? 168 : 140, borderRadius: 20, overflow: 'hidden', marginBottom: 14, borderWidth: 1, borderColor: D.bd2, backgroundColor: '#0B0B14', justifyContent: 'flex-end' }}>
                    <FxPauseScope paused={bannerOff}>{keyArt ? <BundleBanner img={keyArt} live /> : <PlateFill art={hero.art} live />}</FxPauseScope>
                    <View style={{ padding: 18, maxWidth: 420 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ paddingHorizontal: 8, height: 20, borderRadius: 10, backgroundColor: D.ac, justifyContent: 'center' }}>
                          <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: '#FFFFFF' }}>NEW</Text>
                        </View>
                        <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.5, color: 'rgba(255,255,255,0.85)' }}>BUNDLE · {xs.length} {tabLabel(tab).toUpperCase()}</Text>
                      </View>
                      <Text style={[{ fontSize: wide ? 32 : 26, lineHeight: wide ? 38 : 32, color: '#FFFFFF', marginTop: 6, textShadowColor: 'rgba(0,0,0,0.75)', textShadowRadius: 8 }, serifItalic]}>{name}</Text>
                      {blurb ? <Text style={[type.footnote, { color: 'rgba(255,255,255,0.88)', marginTop: 2, textShadowColor: 'rgba(0,0,0,0.75)', textShadowRadius: 4 }]}>{blurb}</Text> : null}
                      <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: 'rgba(255,255,255,0.7)', marginTop: 8 }}>{have} OF {xs.length} COLLECTED</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
                    {xs.slice(0, revealN).map((x) => <Tile key={x.id} item={x} width={bW} trying={focus?.item?.id === x.id} onTry={onTry} me={me} />)}
                  </View>
                </View>
              );
            })}
            {shownBundles.length && rest.length ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <Text style={[type.callout, weight(600), { color: D.tx }]}>All {tabLabel(tab).toLowerCase()}</Text>
                <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: D.faint }}>{rest.length} SINGLES</Text>
                <View style={{ flex: 1, height: 1, backgroundColor: D.bd2 }} />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{rest.slice(0, Math.max(0, revealN - bundleCount)).map(tile)}</View>

            {classic.length ? (
              <View style={{ marginTop: 22 }}>
                <Pressable onPress={() => setShowClassic((v) => !v)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 }} accessibilityRole="button">
                  <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.5, color: D.faint }}>CLASSIC · {classic.length}</Text>
                  <Text style={[type.footnote, weight(500), { color: D.sub }]}>{showClassic ? 'Hide' : 'Show'}</Text>
                </Pressable>
                {showClassic ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>{classic.map(tile)}</View> : null}
              </View>
            ) : null}
          </View>
        </View>
      )}
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: D.bg }} edges={['top']}>
      {body}
    </SafeAreaView>
  );
}

const tabLabel = (t: CosmeticType) => TABS.find((x) => x.type === t)?.label ?? 'item';

type Me = { id: string; name: string; username: string };

/**
 * Your live profile card (Discord-popout style) plus how your row looks in a member list. Everything you wear animates,
 * whichever tab is open (the clock pauses while scrolling, which is what fixed the old lag).
 */
const Preview = React.memo(PreviewImpl);
function PreviewImpl({
  me,
  rp,
  bannerColor,
  cover,
  frame,
  banner,
  colour,
  font,
  title,
  effect,
  card,
  slot,
}: {
  slot: CosmeticType;
  me: Me;
  rp: RewardProfile | null;
  bannerColor: string | null;
  cover: Cosmetic | null;
  frame: Cosmetic | null;
  banner: Cosmetic | null;
  colour: Cosmetic | null;
  font: Cosmetic | null;
  title: Cosmetic | null;
  effect: Cosmetic | null;
  card: Cosmetic | null;
}) {
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const AV = 88;
  return (
    <View>
      <View style={{ marginTop: card?.art.illo && w ? cardFrameOverhang(w) : 0 }}>
      <View onLayout={(e) => { setW(e.nativeEvent.layout.width); setH(e.nativeEvent.layout.height); }} style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: D.card, borderWidth: 1, borderColor: D.bd }}>
        <ProfileCover art={cover?.art} height={128} bannerColor={bannerColor} live />
        <View style={{ paddingHorizontal: 16, paddingBottom: 18 }}>
          <View style={{ marginTop: -(AV / 2 + 10), alignSelf: 'flex-start', borderRadius: 999, backgroundColor: D.card, padding: 5 }}>
            <AvatarWithFrame userId={me.id} name={me.name} size={AV} frame={frame?.art ?? null} live />
          </View>
          {banner?.art.illo ? (
            <View style={{ marginTop: 8 }}>
              <PlateRow art={banner.art} live>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '62%' }}>
                  <View style={{ flexShrink: 1 }}>
                    <DisplayName name={me.name} colour={colour?.art} font={font?.art} textStyle={[{ fontSize: 22, lineHeight: 28, letterSpacing: -0.5, textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } }, weight(600)]} baseColor="#FFFFFF" live />
                  </View>
                  {rp ? <RankPill rank={rp.rank} /> : null}
                </View>
              </PlateRow>
            </View>
          ) : (
            <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <DisplayName name={me.name} colour={colour?.art} font={font?.art} textStyle={[{ fontSize: 22, lineHeight: 28, letterSpacing: -0.5 }, weight(600)]} baseColor={D.tx} live />
              {rp ? <RankPill rank={rp.rank} /> : null}
              {rp?.pro ? <ProTag /> : null}
            </View>
          )}
          <Text style={{ fontFamily: mono, fontSize: 12, color: D.sub, marginTop: 2 }}>@{me.username}</Text>
          {title ? <Text style={[type.footnote, weight(500), { color: D.tx, marginTop: 8 }]}>{title.name}</Text> : null}
        </View>
        <ProfileEffect art={effect?.art} width={w} height={h || 260} live />
      </View>
      <CardFrame art={card?.art} width={w} height={h} live />
      </View>
      {card?.art.illo && w ? <View style={{ height: wrapFrameUnderhang(card.art.illo, w) }} /> : null}
      <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1.5, color: D.faint, marginTop: 14, marginBottom: 6 }}>IN MEMBER LISTS AND CHAT</Text>
      <MemberRow me={me} banner={banner} colour={colour} font={font} frame={frame} live />
    </View>
  );
}

/** A member-list row: nameplate art fills the row, avatar with decoration on the left. */
function MemberRow({ me, banner, colour, font, frame, live, height = 56 }: { me: Me; banner: Cosmetic | null; colour?: Cosmetic | null; font?: Cosmetic | null; frame?: Cosmetic | null; live?: boolean; height?: number }) {
  return (
    <View style={{ height, borderRadius: 14, overflow: 'hidden', backgroundColor: D.card2, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderWidth: 1, borderColor: D.bd }}>
      {banner ? <PlateFill art={banner.art} live={live} /> : null}
      <AvatarWithFrame userId={me.id} name={me.name} size={height - 22} frame={frame?.art ?? null} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <DisplayName
          name={me.name}
          colour={colour?.art}
          font={font?.art}
          textStyle={[type.callout, weight(600), { textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } }]}
          baseColor="#FFFFFF"
          live={live}
        />
        <Text style={[type.caption, { color: 'rgba(255,255,255,0.75)', textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 4 }]} numberOfLines={1}>
          Online · building something
        </Text>
      </View>
    </View>
  );
}

function TileFrame({ width, height, trying, equipped, locked, onPress, children, footer, label }: { width: number; height: number; trying?: boolean; equipped?: boolean; locked?: boolean; onPress: () => void; children: React.ReactNode; footer: React.ReactNode; label: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width,
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: D.card,
        borderWidth: trying || equipped ? 1.5 : 1,
        borderColor: trying ? D.tx : equipped ? D.ac : D.bd,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <View style={{ height, backgroundColor: D.well, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <View style={{ opacity: locked ? 0.62 : 1, width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}>{children}</View>
        {locked ? (
          <View style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={Lock} size={12} color="#FFFFFF" />
          </View>
        ) : equipped ? (
          <View style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: D.ac, alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={Check} size={13} color="#FFFFFF" />
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 12, paddingVertical: 10 }}>{footer}</View>
    </Pressable>
  );
}

const Tile = React.memo(TileImpl, (p, n) => p.item === n.item && p.width === n.width && p.trying === n.trying && p.onTry === n.onTry && p.me.id === n.me.id && p.me.name === n.me.name);
function TileImpl({ item, width, trying, onTry, me }: { item: Cosmetic; width: number; trying: boolean; onTry: (x: Cosmetic) => void; me: Me }) {
  const onPress = () => onTry(item);
  const r = RARITY[item.rarity];
  const moving = !!(item.art.illo || item.art.fx || item.art.animated);
  const footer = (
    <View>
      <Text style={[type.footnote, weight(600), { color: D.tx }]} numberOfLines={1}>
        {item.name}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: r.col }} />
        <Text style={[type.caption, { color: r.col }]}>{r.label}</Text>
        {moving ? <Icon as={Sparkles} size={11} color={D.faint} /> : null}
        {!item.owned ? (
          <Text style={[type.caption, { color: D.faint, flex: 1 }]} numberOfLines={1}>
            · {item.unlockText}
          </Text>
        ) : null}
      </View>
    </View>
  );
  const common = { width, trying, equipped: item.equipped, locked: !item.owned, onPress, footer, label: `${item.name}. ${r.label}${item.owned ? (item.equipped ? '. Equipped' : '') : `. Locked. ${item.unlockText}`}` };
  // Big tiles render the still frame of each item; the live, animated version plays in the preview card.
  switch (item.type) {
    case 'avatar_frame':
      return (
        <TileFrame {...common} height={Math.min(170, width * 0.9)}>
          <View style={{ position: 'absolute', width: width * 0.8, height: width * 0.8, borderRadius: width, backgroundColor: r.col, opacity: 0.07 }} />
          <AvatarWithFrame userId={me.id} name={me.name} size={Math.round(Math.min(78, width * 0.42))} frame={item.art} live={trying} />
        </TileFrame>
      );
    case 'name_banner':
      return (
        <TileFrame {...common} height={item.art.img ? IMG_PLATE_H + 26 : 84}>
          <View style={{ width: '100%', paddingHorizontal: 14 }}>
            <MemberRow me={me} banner={item} height={item.art.img ? IMG_PLATE_H : 58} live={trying} />
          </View>
        </TileFrame>
      );
    case 'profile_effect':
      return (
        <TileFrame {...common} height={Math.min(190, width * 1.05)}>
          <MiniCard width={width - 28} />
          <View style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} pointerEvents="none">
            <ProfileEffect art={item.art} width={width} height={Math.min(190, width * 1.05)} live={trying} />
          </View>
        </TileFrame>
      );
    case 'card_frame': {
      const cw = Math.round(width - 40);
      const oh = cardFrameOverhang(cw);
      return (
        <TileFrame {...common} height={cardTileH(width)}>
          <View style={{ width: cw, height: cw * 0.5, marginTop: oh }}>
            <CardSilhouette />
            <CardFrame art={item.art} width={cw} height={cw * 0.5} live={trying} />
          </View>
        </TileFrame>
      );
    }
    case 'profile_cover':
      return (
        <TileFrame {...common} height={Math.min(150, width * 0.78)}>
          <View style={{ width: '100%', height: '100%' }}>
            <ProfileCover art={item.art} height={Math.min(150, width * 0.78) * 0.62} live={trying} />
            <View style={{ position: 'absolute', left: 12, bottom: 10, width: 38, height: 38, borderRadius: 19, backgroundColor: D.well, padding: 3 }}>
              <View style={{ flex: 1, borderRadius: 16, backgroundColor: '#3A3A46' }} />
            </View>
            <View style={{ position: 'absolute', left: 58, bottom: 18, width: 70, height: 8, borderRadius: 4, backgroundColor: '#2A2A34' }} />
          </View>
        </TileFrame>
      );
    case 'name_font': {
      const s = styledName(me.name.split(' ')[0], item.art);
      return (
        <TileFrame {...common} height={92}>
          <Text style={[{ fontSize: 20, color: D.tx, paddingHorizontal: 10 }, weight(500), s.style]} numberOfLines={1} adjustsFontSizeToFit>
            {s.text}
          </Text>
        </TileFrame>
      );
    }
    case 'name_colour':
      return (
        <TileFrame {...common} height={92}>
          <DisplayName name={me.name.split(' ')[0]} colour={item.art} textStyle={[{ fontSize: 22, lineHeight: 28 }, weight(600)]} baseColor={D.tx} />
        </TileFrame>
      );
    default:
      return (
        <TileFrame {...common} height={92}>
          <Text style={[type.callout, weight(500), { color: D.tx, textAlign: 'center', paddingHorizontal: 12 }]} numberOfLines={2}>
            {item.name}
          </Text>
        </TileFrame>
      );
  }
}

/** "None" as a compact chip beside the tab hint: always on top, and no full grid row wasted on an empty tile. */
function NoneChip({ selected, trying, onPress }: { selected: boolean; trying: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel="Wear nothing in this slot"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: D.card, borderWidth: 1, borderColor: selected || trying ? D.ac : D.bd2 }}
    >
      <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: selected ? D.ac : D.faint, borderStyle: 'dashed', backgroundColor: selected ? D.ac : 'transparent' }} />
      <Text style={[type.footnote, weight(600), { color: D.tx }]}>{selected ? 'None · on' : 'Wear none'}</Text>
    </Pressable>
  );
}

const cardTileH = (width: number) => Math.round(cardFrameOverhang(width - 40) + (width - 40) * 0.5 + 18);

/** A small profile card for card-frame tiles (fills its parent). */
function CardSilhouette() {
  return (
    <View style={{ flex: 1, borderRadius: 10, backgroundColor: '#1B1B22', overflow: 'hidden', borderWidth: 1, borderColor: '#2A2A34' }}>
      <View style={{ height: '42%', backgroundColor: '#2A2A35' }} />
      <View style={{ marginLeft: 10, marginTop: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: '#3A3A46', borderWidth: 2, borderColor: '#1B1B22' }} />
      <View style={{ marginLeft: 10, marginTop: 5, width: '50%', height: 5, borderRadius: 3, backgroundColor: '#2E2E39' }} />
    </View>
  );
}

/** A grey silhouette of a profile card, so effects have something to play over. */
function MiniCard({ width }: { width: number }) {
  return (
    <View style={{ width, height: '78%', borderRadius: 14, backgroundColor: '#1B1B22', overflow: 'hidden' }}>
      <View style={{ height: '34%', backgroundColor: '#2A2A35' }} />
      <View style={{ marginLeft: 12, marginTop: -16, width: 32, height: 32, borderRadius: 16, backgroundColor: '#3A3A46', borderWidth: 3, borderColor: '#1B1B22' }} />
      <View style={{ marginLeft: 12, marginTop: 8, width: '55%', height: 7, borderRadius: 4, backgroundColor: '#2E2E39' }} />
      <View style={{ marginLeft: 12, marginTop: 6, width: '35%', height: 6, borderRadius: 3, backgroundColor: '#26262F' }} />
    </View>
  );
}
