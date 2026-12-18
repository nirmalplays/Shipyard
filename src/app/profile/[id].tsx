// Profile = Builder card (docs/design/screens/Profile.dc.html). Not a photo grid.
// Shows equipped cosmetics (cover, frame, banner, name colour, title), rank + exact path to the next rank, streak,
// badges (earned + locked with how to earn) and a heatmap of the member's REAL activity that the viewer can see.
import { router, useLocalSearchParams } from 'expo-router';
import { Award, BriefcaseBusiness, ChevronLeft, Code2, Ellipsis, Flame, Globe, Palette, SlidersHorizontal, Snowflake, Trophy } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { BadgeChip, BadgeGrid } from '../../components/Badges';
import { VerifiedLine, VerifiedMark } from '../../components/VerifiedMark';
import { AvatarWithFrame, CardFrame, cardFrameOverhang, wrapFrameUnderhang, DisplayName, PlateRow, ProfileCover, ProfileEffect, ProTag, RANK_COLOUR, RankPill } from '../../components/Flair';
import { PostCard } from '../../components/PostCard';
import { CodingCards, MentorCard, VerifiedSkills } from '../../components/ProfileExtras';
import { RightRail } from '../../components/RightRail';
import { ReportSheet } from '../../components/ReportSheet';
import { Sheet } from '../../components/Sheet';
import { FOLLOW_LABEL, followState } from '../../components/ExploreCards';
import { Button, Empty, Icon, MonoLabel, Tile, useWide } from '../../components/ui';
import { WinComposer } from '../../components/WinComposer';
import { MediaViewer } from '../../components/MediaViewer';
import { useAvatarSource } from '../../data/avatars';
import { builderId } from '../../data/rep';
import { BadgeItem, loadActivityDays, loadBadgeBoard, loadRewardProfile, nextStreakMilestone, rankPath, RewardProfile, useFlair } from '../../data/rewards';
import { followCounts } from '../../data/social';
import { useStore } from '../../data/store';
import type { StatusTag } from '../../data/types';
import { haptic } from '../../theme/haptics';
import { c, mono, scheme, sig, type, weight } from '../../theme/tokens';

const STATUS_TAGS: StatusTag[] = ['Open to work', 'Open to collab', 'Grinding', 'Need help', 'Just got hired'];
const HEAT = scheme === 'dark' ? ['#18181C', '#3B2A7A', '#5B3DF5', '#8B5CF6', '#C4B5FD'] : ['#ECECF1', '#D9D0FF', '#A895FF', '#7C5CFF', '#4C2FE0'];
const WEEKS = 19;
const DAY = 86_400_000;
const istDay = (ts: number) => new Date(ts + 5.5 * 3600_000).toISOString().slice(0, 10);

type Tab = 'Posts' | 'Activity' | 'Projects' | 'Badges';

export default function Profile() {
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const { state, actions, mode } = useStore();
  // "/profile/@username" (from a tapped @mention) resolves to that member's id.
  const id = rawId?.startsWith('@')
    ? (Object.values(state.users).find((x) => x.username.toLowerCase() === rawId.slice(1).toLowerCase())?.id ?? rawId)
    : rawId;
  const wide = useWide();
  const meId = state.meId!;
  const u = state.users[id];
  const cloud = mode === 'cloud';
  const [tab, setTab] = useState<Tab>('Posts');
  // Tap the profile photo to see it full screen (pinch / double-tap to zoom), like Instagram and WhatsApp.
  const photo = useAvatarSource(id);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [sheet, setSheet] = useState<null | 'status' | 'menu' | 'report' | 'win'>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const [rp, setRp] = useState<RewardProfile | null>(null);
  const [badges, setBadges] = useState<BadgeItem[] | null>(null);
  const [days, setDays] = useState<Record<string, number> | null>(null);
  const [cardW, setCardW] = useState(0);
  const [cardH, setCardH] = useState(0);
  const [fc, setFc] = useState<{ followers: number; following: number } | null>(null);
  const myFollowing = state.users[state.meId!]?.following.length ?? 0;
  useEffect(() => {
    if (cloud && id) followCounts(id).then(setFc).catch(() => {});
  }, [cloud, id, myFollowing]);
  const flair = useFlair(cloud ? id : undefined);

  useEffect(() => {
    if (!cloud || !id) return;
    let alive = true;
    actions.loadUserPosts(id);
    loadRewardProfile(id).then((r) => alive && setRp(r)).catch(() => {});
    loadBadgeBoard(id).then((b) => alive && setBadges(b)).catch(() => {});
    loadActivityDays(id, WEEKS * 7).then((d) => alive && setDays(d)).catch(() => alive && setDays({}));
    return () => {
      alive = false;
    };
  }, [cloud, id, actions]);

  // Cloud: real per-day counts from the server (only what this viewer may see). Demo: this device's local data only.
  const heat = useMemo(() => {
    const counts = new Array(WEEKS * 7).fill(0);
    const start = now - (WEEKS * 7 - 1) * DAY;
    if (cloud) {
      if (days) for (let i = 0; i < counts.length; i++) counts[i] = days[istDay(start + i * DAY)] ?? 0;
      return counts;
    }
    const add = (ts: number) => {
      const i = Math.floor((ts - start) / DAY);
      if (i >= 0 && i < counts.length) counts[i]++;
    };
    state.messages.forEach((m) => m.senderId === id && add(m.createdAt));
    state.posts.forEach((p) => {
      if (p.authorId === id) add(p.createdAt);
      p.comments.forEach((cm) => cm.authorId === id && add(cm.createdAt));
    });
    state.wins.forEach((w) => w.userId === id && add(w.createdAt));
    return counts;
  }, [cloud, days, state.messages, state.posts, state.wins, id, now]);

  if (!u) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Empty title="Profile not found" />
        <Button title="Back" onPress={() => router.back()} style={{ margin: 16 }} />
      </SafeAreaView>
    );
  }
  const isMe = u.id === meId;
  const blocked = state.blocked.includes(u.id);
  const projects = state.projects.filter((p) => p.contributors.some((x) => x.userId === u.id));
  const posts = state.posts.filter((p) => p.authorId === u.id);
  const rep = rp?.rep ?? u.rep;
  const shipped = rp?.shipped ?? projects.length;
  const path = rankPath(rep, shipped);
  const helped = rp ? rp.helpful : posts.reduce((a, p) => a + (p.reactions.helpful ?? []).filter((x) => x !== u.id).length, 0);
  const streak = rp?.loginStreak ?? u.loginStreak ?? u.streak;
  const best = rp?.bestLoginStreak ?? streak;
  const milestone = nextStreakMilestone(streak);
  const fstate = followState(state, meId, u.id);
  const total = heat.reduce((a, b) => a + b, 0);
  const activeDays = heat.filter(Boolean).length;
  const earned = (badges ?? []).filter((b) => b.earnedAt != null).sort((a, b) => (b.earnedAt ?? 0) - (a.earnedAt ?? 0));
  const title = (flair?.title ?? u.title) || '';
  const banner = flair?.banner;
  const rankCol = RANK_COLOUR[path.rank];

  const message = async () => {
    setError(null);
    try {
      haptic('tap');
      const cid = await actions.openDM(u.id);
      router.push(`/chat/${cid}`);
    } catch (e) {
      haptic('error');
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const shareCard = async () => {
    const url = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}/profile/${u.id}` : `shipyard://profile/${u.id}`;
    try {
      await Share.share({ message: `${u.name} (@${u.username}) on Shipyard: ${path.rank} rank, ${rep} Rep. ${url}`, url });
    } catch {}
  };

  const followButton = (
    <Button
      title={FOLLOW_LABEL[fstate]}
      variant={fstate === 'following' ? 'secondary' : 'primary'}
      style={{ flex: 1 }}
      small
      onPress={() => {
        haptic(fstate === 'following' ? 'tick' : 'success');
        actions.follow(u.id);
      }}
    />
  );

  const nameText = (
    <DisplayName name={u.name} colour={flair?.colour?.art} font={flair?.font?.art} banner={banner?.art} textStyle={{ fontSize: 22, letterSpacing: -0.6, ...weight(500) }} live />
  );

  const card = (
    <View style={{ marginTop: 4 + (flair?.card?.art?.illo && cardW ? cardFrameOverhang(cardW) : 0), marginBottom: wrapFrameUnderhang(flair?.card?.art?.illo, cardW), marginHorizontal: 16 }}>
    <View onLayout={(e) => { setCardW(e.nativeEvent.layout.width); setCardH(e.nativeEvent.layout.height); }} style={{ borderRadius: 22, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, overflow: 'hidden' }}>
      <ProfileCover art={flair?.cover?.art} height={96} bannerColor={flair?.bannerColor} live />
      <ProfileEffect art={flair?.effect?.art} width={cardW} height={cardH || 260} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 16, marginTop: -40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Pressable
            onPress={photo ? () => { haptic('tap'); setPhotoOpen(true); } : undefined}
            disabled={!photo}
            accessibilityRole="imagebutton"
            accessibilityLabel={`View ${u.name}'s profile photo`}
            style={{ borderRadius: 28, backgroundColor: c.s1, padding: 2 }}
          >
            <AvatarWithFrame userId={u.id} name={u.name} size={78} square flair={flair} live />
          </Pressable>
          <MediaViewer media={photoOpen && photo ? { kind: 'image', url: photo.uri, name: `${u.name}.jpg` } : null} onClose={() => setPhotoOpen(false)} />
          <View style={{ flexDirection: 'row', gap: 6, paddingBottom: 4 }}>
            <RankPill rank={path.rank} />
            {flair?.pro || rp?.pro ? <ProTag /> : null}
          </View>
        </View>
        {banner?.art?.illo ? (
          <View style={{ marginTop: 10 }}>
            <PlateRow art={banner.art} live>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '62%' }}>
                <View style={{ flexShrink: 1 }}>
                  <DisplayName name={u.name} colour={flair?.colour?.art} font={flair?.font?.art} textStyle={{ fontSize: 22, letterSpacing: -0.6, ...weight(500), textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } }} baseColor="#FFFFFF" live />
                </View>
                <VerifiedMark kind={flair?.verifiedKind} size={20} />
              </View>
            </PlateRow>
          </View>
        ) : (
          <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
            <View style={{ flexShrink: 1 }}>{nameText}</View>
            <VerifiedMark kind={flair?.verifiedKind} size={20} />
          </View>
        )}
        <Text style={{ fontFamily: mono, fontSize: 12, color: c.sub, marginTop: 2 }}>@{u.username}</Text>
        {flair?.verifiedKind ? (
          <View style={{ marginTop: 8 }}>
            <VerifiedLine kind={flair.verifiedKind} label={flair.verifiedLabel} color={c.tx} />
          </View>
        ) : null}
        {title ? <Text style={[type.footnote, weight(500), { color: c.tx, marginTop: 6 }]}>{title}</Text> : null}
        <Text style={[type.footnote, { color: c.sub, marginTop: title ? 2 : 6 }]} numberOfLines={2}>
          {[u.role, u.skillLevel ? `${u.skillLevel} level` : '', u.city, u.showCollege === false ? '' : u.college].filter(Boolean).join(' · ')}
        </Text>
        {u.bio ? (
          <Text style={[type.callout, { color: c.tx, marginTop: 14 }]}>{u.bio}</Text>
        ) : isMe ? (
          <Pressable onPress={() => router.push('/edit-profile')} style={{ marginTop: 14 }}>
            <Text style={[type.callout, { color: c.ac }]}>Add a bio: what you&apos;re building and what you&apos;re looking for.</Text>
          </Pressable>
        ) : null}
        <Pressable
          disabled={!isMe}
          onPress={() => setSheet('status')}
          accessibilityRole={isMe ? 'button' : undefined}
          accessibilityLabel={isMe ? `Status: ${u.statusTag}. Change` : undefined}
          style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, borderWidth: 0.5, borderColor: u.statusTag === 'Open to work' ? 'rgba(52,211,153,0.5)' : c.bd, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}
        >
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: u.statusTag === 'Open to work' ? sig.openToWork : c.ac }} />
          <Text style={[type.caption, { color: u.statusTag === 'Open to work' ? sig.openToWork : c.tx }]}>{u.statusTag}</Text>
        </Pressable>
        {u.readyToHire ? (
          <View style={{ alignSelf: 'flex-start', marginTop: 8, borderWidth: 0.5, borderColor: 'rgba(52,211,153,0.5)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 }}>
            <Text style={[type.caption, { color: sig.openToWork }]}>Ready to hire · resume on Shipyard</Text>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 12 }}>
          {(['followers', 'following'] as const).map((k) => {
            const n = fc ? fc[k] : k === 'following' ? u.following.length : Object.values(state.users).filter((x) => x.following.includes(u.id)).length;
            return (
              <Pressable key={k} onPress={() => router.push({ pathname: '/follows/[id]', params: { id: u.id, tab: k } })} accessibilityRole="button" hitSlop={6}>
                <Text style={[type.footnote, { color: c.sub }]}>
                  <Text style={[type.footnote, weight(600), { color: c.tx }]}>{n}</Text> {k === 'followers' ? (n === 1 ? 'follower' : 'followers') : 'following'}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {Object.values(u.links).some(Boolean) ? (
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 12, flexWrap: 'wrap' }}>
            {(Object.entries(u.links) as [string, string | undefined][]).filter(([, v]) => v).map(([k, v]) => (
              <Pressable key={k} onPress={() => Linking.openURL(linkUrl(k, v!))} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Icon as={k === 'github' || k === 'leetcode' ? Code2 : k === 'linkedin' ? BriefcaseBusiness : Globe} size={15} color={c.sub} />
                <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
                  {v!.replace(/^https?:\/\//, '')}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
    <CardFrame art={flair?.card?.art} width={cardW} height={cardH} />
    </View>
  );

  const stats = (
    <View style={{ marginTop: 12, marginHorizontal: 16, flexDirection: 'row', borderWidth: 0.5, borderColor: c.bd, borderRadius: 16, overflow: 'hidden' }}>
      {[
        ['REP', rep.toLocaleString()],
        ['STREAK', `${streak}d`],
        ['HELPED', String(helped)],
        ['SHIPPED', String(shipped)],
      ].map(([k, v], i) => (
        <View key={k} style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 12, borderRightWidth: i < 3 ? 0.5 : 0, borderRightColor: c.bd }}>
          <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1, color: c.sub }}>{k}</Text>
          <Text style={{ fontSize: 20, letterSpacing: -0.5, color: c.tx, marginTop: 2, ...weight(400) }}>{v}</Text>
        </View>
      ))}
    </View>
  );

  const rankCard = (
    <Pressable onPress={() => router.push('/leaderboard')} style={{ marginTop: 14, marginHorizontal: 16, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, padding: 14 }} accessibilityRole="button" accessibilityLabel={`Rank ${path.rank}. ${path.label}. Open leaderboards`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[type.footnote, { color: c.tx }]}>
          {path.next ? (
            <>
              Path to <Text style={{ color: RANK_COLOUR[path.next] ?? c.ac }}>{path.next}</Text>
            </>
          ) : (
            <Text style={{ color: rankCol ?? c.ac }}>Elite</Text>
          )}
        </Text>
        <Text style={[type.footnote, { color: c.sub }]}>{path.next ? path.label : 'Top rank'}</Text>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: c.s2, marginTop: 8, overflow: 'hidden' }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: c.ac, width: `${Math.round(path.progress * 100)}%` }} />
      </View>
      {rp ? (
        <Text style={[type.caption, { color: c.sub, marginTop: 8 }]}>
          Season {rp.season.id.replace('-', ' ')}: {rp.season.rep.toLocaleString()} Rep{rp.season.place ? ` · #${rp.season.place}` : ''} · ends{' '}
          {new Date(rp.season.endsOn).toLocaleDateString([], { day: 'numeric', month: 'short' })}
        </Text>
      ) : null}
    </Pressable>
  );

  const streakCard = (
    <View style={{ marginTop: 10, marginHorizontal: 16, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.orangeSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon as={Flame} size={20} color={c.orangeText} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>
          {streak}-day login streak <Text style={[type.footnote, { color: c.sub }]}>· best {best}</Text>
        </Text>
        <Text style={[type.caption, { color: c.sub, marginTop: 2 }]}>
          {milestone ? `${milestone.days - streak} day${milestone.days - streak === 1 ? '' : 's'} to ${milestone.days}: ${milestone.reward}` : 'Every streak milestone unlocked.'}
        </Text>
      </View>
      {isMe && rp ? (
        <View style={{ alignItems: 'center' }} accessibilityLabel={`${rp.streakFreezes} streak freezes left`}>
          <Icon as={Snowflake} size={16} color={rp.streakFreezes ? c.ac : c.faint} />
          <Text style={{ fontFamily: mono, fontSize: 10, color: c.sub }}>{rp.streakFreezes} FREEZE</Text>
        </View>
      ) : null}
    </View>
  );

  // Shortcut tiles: one even row (icon over label) instead of pills wrapping onto a ragged second line.
  const shortcuts = [
    { label: 'Badges', icon: Award, go: () => router.push(isMe ? '/badges' : `/badges?user=${u.id}`) },
    { label: 'Leaderboard', icon: Trophy, go: () => router.push('/leaderboard') },
    ...(isMe ? [{ label: 'Customize', icon: Palette, go: () => router.push('/customize') }] : []),
    { label: isMe ? 'Career' : 'Resume', icon: BriefcaseBusiness, go: () => router.push(isMe ? '/career' : { pathname: '/career/resume', params: { u: u.username } }) },
  ];
  const links = (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, marginHorizontal: 16 }}>
      {shortcuts.map((x) => (
        <Pressable
          key={x.label}
          onPress={x.go}
          accessibilityRole="button"
          accessibilityLabel={x.label}
          style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, opacity: pressed ? 0.7 : 1 })}
        >
          <Icon as={x.icon} size={20} color={c.tx} />
          <Text style={[type.caption, weight(500), { color: c.tx }]} numberOfLines={1}>
            {x.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );

  const body = (
    <ScrollView showsVerticalScrollIndicator={!wide} contentContainerStyle={{ paddingBottom: 60, paddingHorizontal: wide ? 16 : 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingRight: 6, paddingBottom: 6, paddingLeft: 4 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <MonoLabel>Builder ID · {builderId(u.id)}</MonoLabel>
        <Pressable onPress={() => (isMe ? router.push('/settings') : setSheet('menu'))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={isMe ? 'Settings' : 'More'}>
          <Icon as={isMe ? SlidersHorizontal : Ellipsis} size={22} color={c.tx} />
        </Pressable>
      </View>

      <View style={wide ? { flexDirection: 'row', gap: 24, alignItems: 'flex-start', paddingHorizontal: 16 } : undefined}>
        <View style={wide ? { width: 440 } : undefined}>
          {card}
          {stats}
          {rankCard}
          {streakCard}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 16, marginHorizontal: 16 }}>
            {isMe ? (
              <>
                <Button title="Edit profile" small style={{ flex: 1 }} onPress={() => router.push('/edit-profile')} />
                <Button title="Share builder card" variant="secondary" small style={{ flex: 1 }} onPress={shareCard} />
              </>
            ) : (
              <>
                {followButton}
                <Button title="Message" variant="secondary" small style={{ flex: 1 }} onPress={message} disabled={blocked} />
              </>
            )}
          </View>
          {links}
          {cloud ? (
            <>
              <VerifiedSkills userId={u.id} isMe={isMe} />
              <MentorCard userId={u.id} name={u.name} isMe={isMe} />
              <CodingCards github={u.links.github} leetcode={u.links.leetcode} />
            </>
          ) : null}
          {error ? <Text style={[type.footnote, { color: c.danger, marginHorizontal: 16, marginTop: 8 }]}>{error}</Text> : null}
          {blocked ? <Text style={[type.footnote, { color: c.danger, marginHorizontal: 16, marginTop: 8 }]}>You blocked {u.username}. Their messages and posts are hidden.</Text> : null}
        </View>

        <View style={wide ? { flex: 1, minWidth: 0, marginTop: -18 } : undefined}>
          <View style={{ flexDirection: 'row', marginTop: 18, marginHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: c.bd }} accessibilityRole="tablist">
            {(['Posts', 'Activity', 'Projects', 'Badges'] as Tab[]).map((t) => {
              const n = t === 'Projects' ? projects.length : t === 'Badges' ? (badges ? earned.length : u.badges.length) : t === 'Posts' ? posts.length : null;
              return (
                <Pressable key={t} onPress={() => { haptic('tick'); setTab(t); }} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderBottomWidth: tab === t ? 1.5 : 0, borderBottomColor: c.tx }}>
                  <Text style={[type.callout, tab === t ? weight(500) : null, { color: tab === t ? c.tx : c.sub }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {t}
                    {n != null ? ` ${n}` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {tab === 'Activity' ? (
            <View style={{ marginTop: 14, marginHorizontal: 16 }}>
              <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel={`Activity over the last ${WEEKS} weeks: ${total} actions on ${activeDays} days`}>
                {Array.from({ length: WEEKS }).map((_, w) => (
                  <View key={w} style={{ flex: 1, gap: 3 }}>
                    {Array.from({ length: 7 }).map((__, d) => {
                      const v = heat[w * 7 + d];
                      return <View key={d} style={{ aspectRatio: 1, borderRadius: 3, backgroundColor: HEAT[Math.min(4, v)] }} />;
                    })}
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                <Text style={[type.caption, { color: c.sub }]}>
                  {cloud && !days ? 'Loading activity…' : total ? `${total} actions on ${activeDays} days in the last 4 months` : isMe ? 'No activity yet. Post, answer or ship to light this up.' : 'No visible activity yet.'}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Text style={{ fontFamily: mono, fontSize: 10, color: c.sub }}>LESS</Text>
                  {HEAT.slice(1).map((h) => (
                    <View key={h} style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: h }} />
                  ))}
                  <Text style={{ fontFamily: mono, fontSize: 10, color: c.sub }}>MORE</Text>
                </View>
              </View>
              {earned.length ? (
                <View style={{ marginTop: 16, gap: 8 }}>
                  <MonoLabel>Latest badges</MonoLabel>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {earned.slice(0, 4).map((b) => (
                      <BadgeChip key={b.id} badge={b} onPress={() => setTab('Badges')} />
                    ))}
                  </View>
                </View>
              ) : null}
              {projects[0] ? <ProjectRow id={projects[0].id} userId={u.id} /> : null}
              {isMe ? <Button title="Share a win" variant="secondary" small style={{ alignSelf: 'flex-start', marginTop: 14 }} onPress={() => setSheet('win')} /> : null}
            </View>
          ) : tab === 'Projects' ? (
            <View style={{ marginHorizontal: 16 }}>
              {projects.length ? projects.map((p) => <ProjectRow key={p.id} id={p.id} userId={u.id} />) : <Empty title="No projects yet" body={isMe ? 'Ship something with a squad and it shows up here.' : undefined} />}
            </View>
          ) : tab === 'Badges' ? (
            <View style={{ marginHorizontal: 16, marginTop: 14 }}>
              {cloud ? (
                badges ? (
                  <>
                    <Text style={[type.caption, { color: c.sub, marginBottom: 12 }]}>
                      {earned.length} of {badges.length} earned. Tap a locked badge on the Badges page to see how to earn it.
                    </Text>
                    <BadgeGrid items={[...earned, ...badges.filter((b) => b.earnedAt == null)].slice(0, wide ? 21 : 16)} columns={wide ? 7 : 4} size={52} onPress={() => router.push(isMe ? '/badges' : `/badges?user=${u.id}`)} />
                    <Button title="All badges" small variant="secondary" style={{ alignSelf: 'flex-start', marginTop: 14 }} onPress={() => router.push(isMe ? '/badges' : `/badges?user=${u.id}`)} />
                  </>
                ) : (
                  <Text style={[type.footnote, { color: c.sub }]}>Loading badges…</Text>
                )
              ) : u.badges.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {u.badges.map((b) => (
                    <BadgeChip key={b} badge={{ name: b, icon: 'award', tier: 'bronze', category: 'community' }} />
                  ))}
                </View>
              ) : (
                <Empty title="No badges yet" body="Streaks, wins and shipped projects unlock badges." />
              )}
            </View>
          ) : (
            <View>
              {posts.length ? (
                posts.map((p) => <PostCard key={p.id} post={p} />)
              ) : isMe ? (
                <View style={{ alignItems: 'center', paddingVertical: 28, gap: 10 }}>
                  <Text style={[type.headline, { color: c.tx }]}>Share your first post</Text>
                  <Text style={[type.callout, { color: c.sub, textAlign: 'center', paddingHorizontal: 24 }]}>Photos, videos, code, questions, ship logs. Everything you post shows up here.</Text>
                  <Button title="Create a post" small onPress={() => router.push('/compose')} />
                </View>
              ) : (
                <Empty title="No posts yet" />
              )}
            </View>
          )}
        </View>
      </View>

      <Sheet
        visible={sheet === 'status'}
        onClose={() => setSheet(null)}
        title="Set your status"
        options={STATUS_TAGS.map((s) => ({ label: s === u.statusTag ? `${s} (current)` : s, onPress: () => actions.updateMe({ statusTag: s }) }))}
      />
      <Sheet
        visible={sheet === 'menu'}
        onClose={() => setSheet(null)}
        options={[
          ...(fstate === 'following' ? [{ label: `Unfollow ${u.username}`, onPress: () => actions.follow(u.id) }] : []),
          { label: 'Report profile', destructive: true, onPress: () => setSheet('report') },
          { label: blocked ? `Unblock ${u.username}` : `Block ${u.username}`, destructive: !blocked, onPress: () => actions.toggleBlock(u.id) },
        ]}
      />
      <ReportSheet visible={sheet === 'report'} onClose={() => setSheet(null)} what={`@${u.username}`} onSend={(r) => actions.report('user', u.id, r)} />
      <WinComposer visible={sheet === 'win'} onClose={() => setSheet(null)} onSend={(t, b) => actions.postWin(t, b)} />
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

/** Profile links may be full URLs, bare domains or just a handle ("you" for GitHub / LeetCode). */
function linkUrl(kind: string, v: string) {
  if (/^https?:/i.test(v)) return v;
  if (v.includes('.')) return `https://${v}`;
  const h = v.replace(/^@/, '');
  if (kind === 'github') return `https://github.com/${h}`;
  if (kind === 'leetcode') return `https://leetcode.com/u/${h}/`;
  return `https://${v}`;
}

function ProjectRow({ id, userId }: { id: string; userId: string }) {
  const { state } = useStore();
  const p = state.projects.find((x) => x.id === id);
  const sq = p?.squadId ? state.squads.find((s) => s.id === p.squadId) : undefined;
  if (!p) return null;
  return (
    <Pressable onPress={() => router.push(`/project/${p.id}`)} style={{ marginTop: 14, borderRadius: 16, borderWidth: 0.5, borderColor: c.bd, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Tile seed={p.id} title={p.title} size={40} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.bodyMedium, { color: c.tx }]}>{p.title}</Text>
        <Text style={[type.caption, { color: c.sub, marginTop: 2 }]} numberOfLines={1}>
          {sq ? `Squad of ${sq.members.length} · ` : ''}
          {p.contributors.find((x) => x.userId === userId)?.role} · {p.stack.slice(0, 2).join(', ')}
        </Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Svg width={16} height={16} viewBox="0 0 24 24">
          <Path d="M12 4l7 9h-4.5v7h-5v-7H5z" fill={c.ac} />
        </Svg>
        <Text style={[type.caption, { color: c.tx }]}>{p.upvotes.length}</Text>
      </View>
    </Pressable>
  );
}
