// Customize: equip earned cosmetics (covers, avatar frames, name banners, name colours, titles). Discord-style, but
// every item is earned by a benchmark (never sold). The server checks ownership on every equip.
import { router } from 'expo-router';
import { Award, Check, ChevronLeft, Lock } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarWithFrame, BannerStrip, inkOn, nameColour, ProfileCover, ProfileEffect, ProTag, RankPill, styledName } from '../components/Flair';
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
  const cover = equipped('profile_cover');
  const frame = equipped('avatar_frame');
  const banner = equipped('name_banner');
  const colour = equipped('name_colour');
  const title = equipped('title');
  const font = equipped('name_font');
  const effect = equipped('profile_effect');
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
    } catch (e) {
      setItems(prev);
      haptic('error');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const styled = styledName(me.name, font?.art);
  const nameText = (
    <Text style={[type.title2, weight(500), styled.style, { color: banner ? inkOn(banner.art.hex ?? banner.art.color) : colour?.art.hex ?? nameColour(colour?.art.color) }]} numberOfLines={1}>
      {styled.text}
    </Text>
  );
  const preview = (
    <View onLayout={(e) => setPreviewW(e.nativeEvent.layout.width)} style={{ borderRadius: 22, overflow: 'hidden', borderWidth: 0.5, borderColor: c.bd, backgroundColor: c.s1 }}>
      <ProfileCover art={cover?.art} height={110} bannerColor={bannerColor} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 16, marginTop: -34 }}>
        <View style={{ alignSelf: 'flex-start', borderRadius: 26, backgroundColor: c.s1, padding: 2 }}>
          <AvatarWithFrame userId={me.id} name={me.name} size={72} square frame={frame?.art ?? null} />
        </View>
        <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {banner ? <BannerStrip art={banner.art}>{nameText}</BannerStrip> : nameText}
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
          <View style={wide ? { width: 340 } : undefined}>
            {preview}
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
                    <Option selected={!cur} locked={false} label="None" busy={busy === `${slot.type}:none`} onPress={() => equip(slot.type, null)}>
                      <View style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={[type.caption, { color: c.sub }]}>Off</Text>
                      </View>
                    </Option>
                    {list.map((x) => (
                      <Option key={x.id} selected={x.equipped} locked={!x.owned} label={x.name} animated={!!x.art.animated} sub={x.owned ? (x.unlockKind === 'admin' ? 'Certified' : undefined) : x.unlockText} busy={busy === `${slot.type}:${x.id}`} onPress={() => equip(slot.type, x)}>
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

function Option({ selected, locked, label, sub, busy, animated, onPress, children }: { selected: boolean; locked: boolean; label: string; sub?: string; busy?: boolean; animated?: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={{ width: 140, borderRadius: 16, borderWidth: selected ? 1.5 : 0.5, borderColor: selected ? c.ac : c.bd, backgroundColor: c.s1, padding: 8, opacity: busy ? 0.6 : 1 }}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: locked }}
      accessibilityLabel={`${label}${locked ? `. Locked. ${sub ?? ''}` : selected ? '. Equipped' : ''}`}
    >
      <View style={{ opacity: locked ? 0.35 : 1 }}>{children}</View>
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
        <View style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <AvatarWithFrame userId={userId} name={name} size={32} frame={item.art} />
        </View>
      );
    case 'name_banner':
      return (
        <View style={{ height: 44, justifyContent: 'center' }}>
          <BannerStrip art={item.art}>
            <Text style={[type.footnote, weight(500), { color: inkOn(item.art.color) }]} numberOfLines={1}>
              {name.split(' ')[0]}
            </Text>
          </BannerStrip>
        </View>
      );
    case 'name_colour':
      return (
        <View style={{ height: 44, justifyContent: 'center' }}>
          <Text style={[type.bodyMedium, { color: item.art.hex ?? nameColour(item.art.color) }]} numberOfLines={1}>
            {name.split(' ')[0]}
          </Text>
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
        <View style={{ height: 44, borderRadius: 10, backgroundColor: '#0B0A12', overflow: 'hidden' }}>
          <ProfileEffect art={item.art} width={122} height={44} />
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
