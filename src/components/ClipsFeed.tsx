// Clips: a full-screen vertical swipe feed. Video posts come first, ranked by saves, comments, reactions and
// freshness; when there are not enough videos the best text, code and photo posts fill in as big full-screen cards,
// so the feed is never empty. Ranking also counts shares and people who joined the creator's group from a clip (the
// growth signal). It is the Clips bottom tab ((tabs)/clips.tsx renders <ClipsFeed inTab />).
import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Bookmark, ChevronLeft, Flame, MessageCircle, Plus, Send, Volume2, VolumeX } from 'lucide-react-native';
import { ClipsIcon } from './ClipsIcon';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Share, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Avatar, Icon } from './ui';
import { weeklyClipPrompt } from '../data/clipPrompts';
import { ClipJoinTarget, clipJoinTarget, clipStats, joinFromClip, logClipShare, publicUrl } from '../data/social';
import { useStore } from '../data/store';
import type { Post } from '../data/types';
import { haptic } from '../theme/haptics';
import { mono, serifItalic, sig, weight } from '../theme/tokens';

const BG = '#07060F';
const GRADS: [string, string][] = [
  ['#2A1C8F', '#0B0820'],
  ['#06483B', '#03140F'],
  ['#5E0F31', '#16040C'],
  ['#0F2C6E', '#050B1C'],
  ['#43106E', '#10041B'],
];
const isVideo = (p: Post) => p.media?.[0]?.kind === 'video';
type Stats = Record<string, { shares: number; joins: number }>;
const engagement = (p: Post, st?: Stats) =>
  (st?.[p.id]?.joins ?? 0) * 10 + (st?.[p.id]?.shares ?? 0) * 4 + (p.saved ? 6 : 0) + p.comments.length * 3 + Object.values(p.reactions).reduce((a, r) => a + r.length, 0) * 2 + Math.max(0, p.score ?? 0);

/** Ranked clip list: videos first, then the strongest posts as fallback so a session never runs dry. */
function rankClips(posts: Post[], blocked: string[], st?: Stats) {
  const now = Date.now();
  const rank = (p: Post) => {
    const ageH = (now - p.createdAt) / 3.6e6;
    return (engagement(p, st) + 1) / Math.pow(ageH + 2, 0.8);
  };
  const ok = posts.filter((p) => !blocked.includes(p.authorId) && (p.body?.trim() || p.code || p.media?.length));
  const videos = ok.filter(isVideo).sort((a, b) => rank(b) - rank(a));
  const rest = ok.filter((p) => !isVideo(p)).sort((a, b) => rank(b) - rank(a));
  return [...videos, ...rest].slice(0, 60);
}

/** The feed. inTab: shown as a bottom tab (no back button, sits above the tab bar, pauses when the tab is left). */
export function ClipsFeed({ inTab }: { inTab?: boolean }) {
  const { state, actions, mode } = useStore();
  const win = useWindowDimensions();
  const W = win.width;
  const [feedH, setFeedH] = useState(0);
  const H = feedH || win.height;
  // Pause videos while another tab or screen is in front.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const safe = useSafeAreaInsets();
  const insets = inTab ? { top: safe.top, bottom: 0 } : safe;
  const [stats, setStats] = useState<Stats>({});
  const postIds = useMemo(() => state.posts.map((p) => p.id).join(','), [state.posts]);
  useEffect(() => {
    if (mode !== 'cloud' || !postIds) return;
    let live = true;
    clipStats(postIds.split(','))
      .then((rows) => live && setStats(Object.fromEntries(rows.map((r) => [r.post_id, { shares: r.shares, joins: r.joins }]))))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [mode, postIds]);
  const start = useLocalSearchParams<{ start?: string }>().start;
  const [active, setActive] = useState(0);
  // The order is fixed once ranked. Firing or saving a clip changes its score, and re-ranking on every change moved a
  // different clip under the viewer's finger. New posts are appended; a full re-rank happens only for a new ?start= link
  // or when the share/join stats arrive before the member has swiped.
  const ranked = useMemo(() => {
    const list = rankClips(state.posts, state.blocked, stats);
    const i = start ? list.findIndex((p) => p.id === start) : -1;
    return (i > 0 ? [list[i], ...list.slice(0, i), ...list.slice(i + 1)] : list).map((p) => p.id);
  }, [state.posts, state.blocked, start, stats]);
  const [order, setOrder] = useState<{ start?: string; stats: Stats; ids: string[] } | null>(null);
  let ids = order?.ids ?? ranked;
  if (!order || order.start !== start || (order.stats !== stats && active === 0)) {
    ids = ranked;
    if (order && order.start !== start) setActive(0);
    setOrder({ start, stats, ids });
  } else if (ids.length !== ranked.length || ids.some((id, k) => id !== ranked[k])) {
    const keep = new Set(ranked);
    const kept = ids.filter((id) => keep.has(id));
    const have = new Set(kept);
    const merged = [...kept, ...ranked.filter((id) => !have.has(id))];
    if (merged.length !== ids.length || merged.some((id, k) => id !== ids[k])) {
      ids = merged;
      setOrder({ start, stats, ids });
    }
  }
  const byId = useMemo(() => new Map(state.posts.map((p) => [p.id, p])), [state.posts]);
  const clips = ids.map((id) => byId.get(id)).filter((p): p is Post => !!p);
  // A /clips?start=<id> link while the tab is already open: jump back to the top, where that clip now is.
  const list = useRef<FlatList<Post>>(null);
  useEffect(() => {
    if (!start) return;
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [start]);
  const [muted, setMuted] = useState(false);
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { index?: number | null; isViewable: boolean }[] }) => {
    const v = viewableItems.find((x) => x.isViewable);
    if (v?.index != null) setActive(v.index);
  });
  const videoCount = clips.filter(isVideo).length;
  const [prompt] = useState(() => weeklyClipPrompt());

  return (
    <View style={{ flex: 1, backgroundColor: BG }} onLayout={(e) => setFeedH(Math.round(e.nativeEvent.layout.height))}>
      <FlatList
        ref={list}
        data={clips}
        keyExtractor={(p) => p.id}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={H}
        getItemLayout={(_, i) => ({ length: H, offset: H * i, index: i })}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        renderItem={({ item, index }) => (
          <Clip
            post={item}
            index={index}
            active={focused && index === active}
            cloud={mode === 'cloud'}
            near={Math.abs(index - active) <= 1}
            w={W}
            h={H}
            top={insets.top}
            bottom={insets.bottom}
            muted={muted}
            onMute={() => setMuted((m) => !m)}
            author={state.users[item.authorId]}
            onFire={() => actions.reactPost(item.id, 'fire')}
            onSave={() => actions.savePost(item.id)}
            fired={item.reactions.fire.includes(state.meId ?? '')}
          />
        )}
        ListFooterComponent={clips.length ? <PromptCard h={H} bottom={insets.bottom} prompt={prompt.text} week={prompt.week} /> : undefined}
        ListEmptyComponent={
          <View style={{ height: H, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 12 }}>
            <Icon as={ClipsIcon} size={40} color={sig.lime} />
            <Text style={[{ fontSize: 28, color: '#FFFFFF', textAlign: 'center' }, weight(500)]}>
              No clips <Text style={[serifItalic, { color: sig.lime, fontSize: 32 }]}>yet.</Text>
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center', fontSize: 15 }}>This week&apos;s prompt: {prompt.text}. Post the first clip.</Text>
          </View>
        }
      />
      {/* top bar floats over the feed */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 }}>
        {inTab ? (
          <View style={{ width: 44 }} />
        ) : (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={ChevronLeft} size={26} color="#FFFFFF" />
          </Pressable>
        )}
        <View style={{ alignItems: 'center' }}>
          <Text style={[{ fontSize: 18, color: '#FFFFFF', letterSpacing: -0.3 }, weight(600)]}>Clips</Text>
          <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1.2, color: 'rgba(255,255,255,0.6)' }}>{videoCount ? `${videoCount} VIDEO${videoCount === 1 ? '' : 'S'} · BEST OF SHIPYARD` : `WEEK ${prompt.week} PROMPT · POST A CLIP`}</Text>
        </View>
        <Pressable onPress={() => router.push('/compose')} accessibilityRole="button" accessibilityLabel="Post a clip" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: sig.lime, alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={Plus} size={20} color="#0B0A12" />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

type ClipProps = {
  post: Post;
  index: number;
  active: boolean;
  near: boolean;
  w: number;
  h: number;
  top: number;
  bottom: number;
  muted: boolean;
  onMute: () => void;
  author?: { id: string; name: string; handle?: string; username?: string };
  onFire: () => void;
  onSave: () => void;
  fired: boolean;
  /** Signed in to the real backend: enables the Join button and share tracking. */
  cloud: boolean;
};

function Clip(props: ClipProps) {
  const { post, index, active, near, w, h, top, bottom, author } = props;
  const burst = useSharedValue(0);
  const lastTap = useRef(0);
  const firePop = useCallback(() => {
    burst.set(withSequence(withTiming(1, { duration: 120 }), withTiming(1, { duration: 380 }), withTiming(0, { duration: 260 })));
  }, [burst]);
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 300) {
      haptic('success');
      if (!props.fired) props.onFire();
      firePop();
    }
    lastTap.current = now;
  };
  const heart = useAnimatedStyle(() => ({ opacity: burst.value, transform: [{ scale: 0.6 + burst.value * 0.6 }] }));
  const media = post.media?.[0];
  const video = media?.kind === 'video' ? publicUrl(media.path) : null;
  const photo = media?.kind === 'image' ? publicUrl(media.path) : null;
  const [g1, g2] = GRADS[index % GRADS.length];
  const name = author?.name ?? 'Shipyard member';
  const cloud = props.cloud;
  const [target, setTarget] = useState<ClipJoinTarget | null>(null);
  const [joined, setJoined] = useState<'no' | 'busy' | 'yes'>('no');
  useEffect(() => {
    if (!cloud || !near) return;
    let live = true;
    clipJoinTarget(post.id)
      .then((t) => {
        if (live) setTarget(t);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [cloud, near, post.id]);
  const join = async () => {
    if (!target) return;
    haptic('success');
    setJoined('busy');
    try {
      await joinFromClip(post.id, target.id);
      setJoined('yes');
    } catch {
      setJoined('no');
    }
  };

  return (
    <View style={{ width: w, height: h, backgroundColor: BG, overflow: 'hidden' }}>
      <Pressable onPress={onTap} style={{ flex: 1 }} accessibilityLabel="Double tap to fire this clip">
        {video && near ? (
          <ClipVideo uri={video} active={active} muted={props.muted} />
        ) : (
          <>
            <Svg style={{ position: 'absolute' }} width="100%" height="100%">
              <Defs>
                <LinearGradient id={`cg${post.id}`} x1="0" y1="0" x2="0.3" y2="1">
                  <Stop offset="0" stopColor={g1} />
                  <Stop offset="1" stopColor={g2} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill={`url(#cg${post.id})`} />
            </Svg>
            {photo ? <Image source={{ uri: photo }} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} contentFit="contain" transition={150} /> : null}
            {!photo ? <TextClip post={post} top={top} /> : null}
          </>
        )}
      </Pressable>
      {/* bottom scrim so text stays readable over video */}
      <Svg pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} width="100%" height={h * 0.42}>
        <Defs>
          <LinearGradient id={`cs${post.id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.78" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#cs${post.id})`} />
      </Svg>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: w / 2 - 60, top: h / 2 - 60, width: 120, height: 120, alignItems: 'center', justifyContent: 'center' }, heart]}>
        <Icon as={Flame} size={110} color="#FF8A3D" fill="#FF8A3D" />
      </Animated.View>

      {/* caption + author */}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 84, bottom: bottom + 26, gap: 8 }}>
        <Pressable onPress={() => router.push(`/profile/${post.authorId}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="button" accessibilityLabel={`${name}'s profile`}>
          <View style={{ borderRadius: 20, borderWidth: 2, borderColor: '#FFFFFF' }}>
            <Avatar name={name} userId={post.authorId} size={36} />
          </View>
          <Text style={[{ fontSize: 15, color: '#FFFFFF' }, weight(600)]}>{name}</Text>
        </Pressable>
        {video || photo ? (
          <Text style={{ fontSize: 15, lineHeight: 21, color: '#FFFFFF' }} numberOfLines={3}>
            {post.title ? `${post.title} · ` : ''}
            {post.body}
          </Text>
        ) : null}
        {post.flair ? <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1, color: sig.lime }}>#{post.flair.toUpperCase()}</Text> : null}
        {target ? (
          <Pressable
            disabled={joined !== 'no'}
            onPress={join}
            accessibilityRole="button"
            accessibilityLabel={joined === 'yes' ? `Joined ${target.title}` : `Join ${target.title}`}
            style={{ alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: joined === 'yes' ? 'rgba(255,255,255,0.16)' : sig.lime }}
          >
            <Text style={[{ fontSize: 14, color: joined === 'yes' ? '#FFFFFF' : '#0B0A12', flexShrink: 1 }, weight(600)]} numberOfLines={1}>
              {joined === 'yes' ? `Joined ${target.title} ✓` : `Join ${target.title}`}
            </Text>
            {joined === 'no' ? <Text style={{ fontFamily: mono, fontSize: 10, color: '#0B0A12' }}>{`${target.members} ${target.members === 1 ? 'MEMBER' : 'MEMBERS'}`}</Text> : null}
          </Pressable>
        ) : null}
      </View>

      {/* action rail */}
      <View style={{ position: 'absolute', right: 10, bottom: bottom + 30, alignItems: 'center', gap: 20 }}>
        <RailBtn
          icon={Flame}
          on={props.fired}
          onColor="#FF8A3D"
          count={post.reactions.fire.length}
          label="Fire"
          onPress={() => {
            haptic('tap');
            if (!props.fired) firePop();
            props.onFire();
          }}
        />
        <RailBtn icon={MessageCircle} count={post.comments.length} label="Comments" onPress={() => router.push(`/post/${post.id}`)} />
        <RailBtn icon={Bookmark} on={!!post.saved} onColor={sig.lime} label={post.saved ? 'Saved' : 'Save'} onPress={() => { haptic('tap'); props.onSave(); }} />
        <RailBtn
          icon={Send}
          label="Share"
          onPress={() => {
            const text = `${name} on Shipyard: ${(post.title ?? post.body ?? '').slice(0, 120)}`;
            Share.share({ message: `${text}\nhttps://shipyard-orcin.vercel.app/post/${post.id}` })
              .then((r) => {
                if (cloud && r.action !== Share.dismissedAction) logClipShare(post.id);
              })
              .catch(() => {});
          }}
        />
        {video ? <RailBtn icon={props.muted ? VolumeX : Volume2} label={props.muted ? 'Unmute' : 'Mute'} onPress={props.onMute} /> : null}
      </View>
    </View>
  );
}

// Outside the component so the React compiler lets us set a property on the native player.
function applyMuted(p: { muted: boolean }, m: boolean) {
  p.muted = m;
}
function ClipVideo({ uri, active, muted }: { uri: string; active: boolean; muted: boolean }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
  });
  useEffect(() => {
    applyMuted(player, muted);
  }, [player, muted]);
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [player, active]);
  return <VideoView player={player} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} contentFit="cover" nativeControls={false} />;
}

/** A text, code or link post blown up to fill the screen. */
function TextClip({ post, top }: { post: Post; top: number }) {
  const body = (post.body ?? '').trim();
  const big = body.length < 140;
  return (
    <Animated.View entering={FadeIn.duration(300)} style={{ flex: 1, paddingHorizontal: 26, paddingTop: top + 80, paddingBottom: 170, justifyContent: 'center', gap: 16 }}>
      <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.5, color: sig.lime }}>{(post.type ?? 'post').toString().toUpperCase()}</Text>
      {post.title ? <Text style={[{ fontSize: 30, lineHeight: 35, letterSpacing: -1, color: '#FFFFFF' }, weight(600)]}>{post.title}</Text> : null}
      {body ? (
        <Text style={[{ fontSize: big ? 30 : 19, lineHeight: big ? 38 : 27, letterSpacing: big ? -0.8 : -0.2, color: '#FFFFFF' }, weight(big ? 500 : 400)]} numberOfLines={12}>
          {body}
        </Text>
      ) : null}
      {post.code ? (
        <View style={{ borderRadius: 16, padding: 14, backgroundColor: 'rgba(0,0,0,0.4)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
          <Text style={{ fontFamily: mono, fontSize: 13, lineHeight: 19, color: '#E8E4FF' }} numberOfLines={12}>
            {post.code}
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

function RailBtn({ icon, label, count, on, onColor, onPress }: { icon: typeof Flame; label: string; count?: number; on?: boolean; onColor?: string; onPress: () => void }) {
  const s = useSharedValue(1);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      onPress={() => {
        s.set(withSequence(withTiming(0.8, { duration: 70 }), withSpring(1, { damping: 6 })));
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ alignItems: 'center', gap: 3 }}
    >
      <Animated.View style={[{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.28)' }, st]}>
        <Icon as={icon} size={27} color={on ? onColor ?? '#FFFFFF' : '#FFFFFF'} fill={on ? onColor : 'transparent'} />
      </Animated.View>
      {count != null ? <Text style={[{ fontSize: 12, color: '#FFFFFF' }, weight(600)]}>{count}</Text> : null}
    </Pressable>
  );
}

/** End of the feed: this week's clip prompt and a big Post button, so watching turns into posting. */
function PromptCard({ h, bottom, prompt, week }: { h: number; bottom: number; prompt: string; week: number }) {
  return (
    <View style={{ height: h, backgroundColor: BG, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30, paddingBottom: bottom, gap: 16 }}>
      <Icon as={ClipsIcon} size={40} color={sig.lime} />
      <Text style={{ fontFamily: mono, fontSize: 11, letterSpacing: 1.5, color: 'rgba(255,255,255,0.6)', textAlign: 'center' }}>{`YOU'RE ALL CAUGHT UP · WEEK ${week} PROMPT`}</Text>
      <Text style={[{ fontSize: 26, lineHeight: 32, color: '#FFFFFF', textAlign: 'center' }, weight(600)]}>{prompt}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.7)', textAlign: 'center', fontSize: 15, lineHeight: 21 }}>
        Film it on your phone or screen-record it. Clips that bring people into your group rank highest, and you get a notification when someone joins from yours.
      </Text>
      <Pressable onPress={() => router.push('/compose')} accessibilityRole="button" style={{ marginTop: 6, height: 48, paddingHorizontal: 28, borderRadius: 24, backgroundColor: sig.lime, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[{ fontSize: 16, color: '#0B0A12' }, weight(600)]}>Post a clip</Text>
      </Pressable>
    </View>
  );
}
