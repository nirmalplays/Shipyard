// Customize: equip earned cosmetics (covers, avatar frames, name banners, name colours, titles). Discord-style, but
// every item is earned by a benchmark (never sold). The server checks ownership on every equip.
import { router } from 'expo-router';
import { Award, Check, ChevronLeft, Lock } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarWithFrame, BannerStrip, DisplayName, plateInk, ProfileCover, ProfileEffect, ProTag, RankPill, styledName } from '../components/Flair';
import { RightRail } from '../components/RightRail';
import { AccentTitle, Button, Empty, Icon, MonoLabel, useWide } from '../components/ui';
import { Cosmetic, CosmeticType, equipCosmetic, invalidateFlair, loadMyCosmetics, loadRewardProfile, RewardProfile } from '../data/rewards';
import { supabase } from '../lib/supabase';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, mono, type, weight } from '../theme/tokens';

const SLOTS: { type: CosmeticType; label: string; hint: string }[] = [
  { type: 'name_banner', label: 'Nameplate', hint: 'A plate behind your name on your profile, posts and lists. Some are animated.' },
  { type: 'avatar_frame', label: 'Avatar decoration', hint: 'A ring around your picture, everywhere it shows.' },
  { type: 'profile_cover', label: 'Profile cover', hint: 'The header of your profile card.' },
  { type: 'profile_effect', label: 'Profile effect', hint: 'An animation that plays over your profile.' },
  { type: 'name_font', label: 'Display name style', hint: 'How your name is written: fonts and developer styles.' },
  { type: 'name_colour', label: 'Name colour', hint: 'Your name, tinted. Some pulse between two colours.' },
  { type: 'title', label: 'Title', hint: 'A line under your name.' },
];

const BANNER_COLOURS = ['#5B3DF5', '#0B0A12', '#1E3A8A', '#0F766E', '#B45309', '#BE185D', '#E11D48', '#16A34A', '#0EA5E9', '#7C3AED', '#334155', '#A16207'];

export default function Customize() {
  const { mode, showToast } = useStore();
  const me = useMe();
  const wide = useWide();
  const [items, setItems] = useState<Cosmetic[] | null>(null);
  const [rp, setRp] = useState<RewardProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([loadMyCosmetics(), loadRewardProfile(me.id)])
      .then(([cs, p]) => {
        setItems(cs);
        setRp(p);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [me.id]);
  useEffect(() => {
    if (mode === 'cloud') load();
  }, [mode, load]);

  const equipped = (t: CosmeticType) => items?.find((x) => x.type === t && x.equipped) ?? null;
  // Try-on: tapping any item (owned or not) previews it on the card; Equip makes it stick.
  const [trying, setTrying] = useState<Partial<Record<CosmeticType, Cosmetic | null>>>({});
  const [focus, setFocus] = useState<{ type: CosmeticType; item: Cosmetic | null } | null>(null);
  const shown = (t: CosmeticType) => (t in trying ? (trying[t] ?? null) : equipped(t));
  const tryOn = (t: CosmeticType, item: Cosmetic | null) => {
    haptic('tick');
    setTrying((x) => ({ ...x, [t]: item }));
    setFocus({ type: t, item });
  };
  const resetTry = () => {
    setTrying({});
    setFocus(null);
  };
  const cover = shown('profile_cover');
  const frame = shown('avatar_frame');
  const banner = shown('name_banner');
  const colour = shown('name_colour');
  const title = shown('title');
  const font = shown('name_font');
  const effect = shown('profile_effect');
  const [bannerColor, setBannerColor] = useState<string | null>(null);
  const [previewW, setPreviewW] = useState(0);
  useEffect(() => {
    if (mode !== 'cloud') return;
    supabase.from('profiles').select('banner_color').eq('id', me.id).maybeSingle().then(({ data }) => setBannerColor((data?.banner_color as string | null) ?? null));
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

  const nameText = <DisplayName name={me.name} colour={colour?.art} font={font?.art} banner={banner?.art} textStyle={[type.title2, weight(500)]} live />;
  const preview = (
    <View onLayout={(e) => setPreviewW(e.nativeEvent.layout.width)} style={{ borderRadius: 22, overflow: 'hidden', borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1 }}>
      <ProfileCover art={cover?.art} height={110} bannerColor={bannerColor} live />
      <View style={{ paddingHorizontal: 16, paddingBottom: 16, marginTop: -34 }}>
        <View style={{ alignSelf: 'flex-start', borderRadius: 26, backgroundColor: c.s1, padding: 2 }}>
          <AvatarWithFrame userId={me.id} name={me.name} size={72} square frame={frame?.art ?? null} live />
        </View>
        <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {nameText}
          {rp ? <RankPill rank={rp.rank} /> : null}
          {rp?.pro ? <ProTag /> : null}
        </View>
        <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, marginTop: 2 }}>@{me.username}</Text>
        {title ? <Text style={[type.footnote, { color: c.tx, marginTop: 6 }]}>{title.name}</Text> : null}
      </View>
      <ProfileEffect art={effect?.art} width={previewW} height={230} />
    </View>
  );

  const owned = items?.filter((x) => x.owned && x.unlockKind !== 'default').length ?? 0;
  const total = items?.filter((x) => x.unlockKind !== 'default').length ?? 0;

  const body = (
    <ScrollView contentContainerStyle={{ paddingHorizontal: wide ? 32 : 16, paddingBottom: 60 }} showsVerticalScrollIndicator={!wide}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <Button title="How to unlock more" small variant="secondary" icon={Award} onPress={() => router.push('/badges')} />
      </View>
      <MonoLabel style={{ marginTop: 8 }}>
        {items ? `${owned} of ${total} unlocked · earned through what you do` : 'Earned through what you do'}
      </MonoLabel>
      <View style={{ marginTop: 4 }}>
        <AccentTitle text="Make it" accent="yours." />
      </View>

      {mode !== 'cloud' ? (
        <Empty title="Customizing needs an account" body="Covers, frames and banners are earned with real activity. Sign up to start unlocking." />
      ) : error ? (
        <Empty title="Couldn't load your cosmetics" body={error} />
      ) : !items ? (
        <Text style={[type.footnote, { color: c.sub, marginTop: 20 }]}>Loading…</Text>
      ) : (
        <View style={wide ? { flexDirection: 'row', gap: 28, alignItems: 'flex-start', marginTop: 16 } : { marginTop: 16 }}>
          <View style={wide ? ({ width: 340, position: Platform.OS === 'web' ? 'sticky' : 'relative', top: 12, zIndex: 2 } as unknown as ViewStyle) : undefined}>
            {preview}
            {focus ? (
              <View style={{ marginTop: 10, borderRadius: 16, padding: 12, gap: 8, backgroundColor: c.s1, borderWidth: 0.5, borderColor: focus.item && !focus.item.owned ? c.bd : c.ac }}>
                <Text style={[type.callout, weight(500), { color: c.tx }]}>
                  {focus.item ? `Trying on ${focus.item.name}` : `Previewing no ${SLOTS.find((x) => x.type === focus.type)?.label.toLowerCase()}`}
                </Text>
                {focus.item?.description ? <Text style={[type.footnote, { color: c.sub }]}>{focus.item.description}</Text> : null}
                {focus.item && !focus.item.owned ? <InfoRow icon={Lock} text={`Locked · ${focus.item.unlockText}`} /> : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {!focus.item || focus.item.owned ? (
                    <Button
                      title={focus.item?.equipped ? 'Equipped' : 'Equip'}
                      small
                      disabled={!!focus.item?.equipped}
                      loading={busy === `${focus.type}:${focus.item?.id ?? 'none'}`}
                      onPress={() => equip(focus.type, focus.item)}
                    />
                  ) : (
                    <Button title="How to unlock" small variant="secondary" onPress={() => router.push('/badges')} />
                  )}
                  <Button title="Reset preview" small variant="secondary" onPress={resetTry} />
                </View>
              </View>
            ) : (
              <Text style={[type.caption, { color: c.sub, marginTop: 10 }]}>Tap anything below to try it on, even locked items.</Text>
            )}
            {rp ? (
              <Text style={[type.caption, { color: c.sub, marginTop: 10 }]}>
                {rp.pro ? 'Pro is active (granted for mentoring, ambassador tiers or by the team). ' : ''}
                {rp.nextMilestone ? `Login streak: ${rp.loginStreak} · next unlock at ${rp.nextMilestone} days.` : `Login streak: ${rp.loginStreak} days.`}
              </Text>
            ) : null}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ marginTop: wide ? 0 : 22, marginBottom: wide ? 22 : 0 }}>
              <MonoLabel>Banner colour</MonoLabel>
              <Text style={[type.caption, { color: c.sub, marginTop: 2, marginBottom: 10 }]}>Free for everyone. Shows when no profile cover is equipped.</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                <Pressable onPress={() => saveBannerColor(null)} accessibilityLabel="No banner colour" style={{ width: 40, height: 40, borderRadius: 12, borderWidth: !bannerColor ? 2 : 0.5, borderColor: !bannerColor ? c.ac : c.bd, backgroundColor: c.s2 }} />
                {BANNER_COLOURS.map((h) => (
                  <Pressable key={h} onPress={() => saveBannerColor(h)} accessibilityLabel={`Banner colour ${h}`} style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: h, borderWidth: bannerColor === h ? 2.5 : 0, borderColor: c.tx }} />
                ))}
              </View>
            </View>
            {SLOTS.map((slot) => {
              const list = items.filter((x) => x.type === slot.type);
              const cur = list.find((x) => x.equipped) ?? null;
              return (
                <View key={slot.type} style={{ marginTop: wide ? 0 : 22, marginBottom: wide ? 22 : 0 }}>
                  <MonoLabel>{slot.label}</MonoLabel>
                  <Text style={[type.caption, { color: c.sub, marginTop: 2, marginBottom: 10 }]}>{slot.hint}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    <Option selected={!cur} trying={focus?.type === slot.type && !focus.item} locked={false} label="None" onPress={() => tryOn(slot.type, null)}>
                      <View style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={[type.caption, { color: c.sub }]}>Off</Text>
                      </View>
                    </Option>
                    {list.map((x) => (
                      <Option key={x.id} selected={x.equipped} trying={focus?.item?.id === x.id} locked={!x.owned} label={x.name} animated={!!x.art.animated || !!x.art.fx || !!x.art.illo} sub={x.owned ? (x.unlockKind === 'admin' ? 'Certified' : undefined) : x.unlockText} onPress={() => tryOn(slot.type, x)}>
                        <Swatch item={x} name={me.name} userId={me.id} />
                      </Option>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}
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

function InfoRow({ icon, text }: { icon: typeof Lock; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon as={icon} size={13} color={c.sub} />
      <Text style={[type.footnote, { color: c.sub, flex: 1 }]}>{text}</Text>
    </View>
  );
}

function Option({ selected, trying, locked, label, sub, busy, animated, onPress, children }: { selected: boolean; trying?: boolean; locked: boolean; label: string; sub?: string; busy?: boolean; animated?: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={{ width: 140, borderRadius: 16, borderWidth: selected || trying ? 1.5 : 0.5, borderColor: trying ? c.tx : selected ? c.ac : c.bd, borderStyle: trying && !selected ? 'dashed' : 'solid', backgroundColor: c.s1, padding: 8, opacity: busy ? 0.6 : 1 }}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: locked }}
      accessibilityLabel={`${label}${locked ? `. Locked. ${sub ?? ''}` : selected ? '. Equipped' : ''}`}
    >
      <View style={{ opacity: locked ? 0.55 : 1 }}>{children}</View>
      {animated ? <Text style={{ position: 'absolute', top: 10, right: 10, fontFamily: mono, fontSize: 8, letterSpacing: 1, color: '#FFFFFF', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden' }}>ANIMATED</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
        {locked ? <Icon as={Lock} size={12} color={c.faint} /> : selected ? <Icon as={Check} size={12} color={c.ac} /> : null}
        <Text style={[type.caption, weight(500), { color: locked ? c.sub : c.tx, flex: 1 }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {sub ? (
        <Text style={[type.tiny, { color: c.faint, marginTop: 2 }]} numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

function Swatch({ item, name, userId }: { item: Cosmetic; name: string; userId: string }) {
  switch (item.type) {
    case 'profile_cover':
      return <ProfileCover art={item.art} height={44} style={{ borderRadius: 10 }} />;
    case 'avatar_frame':
      return (
        <View style={{ height: 64, alignItems: 'center', justifyContent: 'center' }}>
          <AvatarWithFrame userId={userId} name={name} size={item.art.illo ? 34 : 40} frame={item.art} />
        </View>
      );
    case 'name_banner':
      return (
        <View style={{ height: 44, justifyContent: 'center' }}>
          <BannerStrip art={item.art}>
            <Text style={[type.footnote, weight(500), { color: plateInk(item.art) }]} numberOfLines={1}>
              {name.split(' ')[0]}
            </Text>
          </BannerStrip>
        </View>
      );
    case 'name_colour':
      return (
        <View style={{ height: 44, justifyContent: 'center' }}>
          <DisplayName name={name.split(' ')[0]} colour={item.art} />
        </View>
      );
    case 'name_font': {
      const s = styledName(name.split(' ')[0], item.art);
      return (
        <View style={{ height: 44, justifyContent: 'center' }}>
          <Text style={[type.bodyMedium, s.style, { color: c.tx }]} numberOfLines={1}>
            {s.text}
          </Text>
        </View>
      );
    }
    case 'profile_effect':
      return (
        <View style={{ height: 64, borderRadius: 10, backgroundColor: '#0B0A12', overflow: 'hidden' }}>
          <ProfileEffect art={item.art} width={122} height={64} live={false} />
        </View>
      );
    default:
      return (
        <View style={{ height: 44, justifyContent: 'center' }}>
          <Text style={[type.footnote, { color: c.tx }]} numberOfLines={2}>
            {item.name}
          </Text>
        </View>
      );
  }
}
