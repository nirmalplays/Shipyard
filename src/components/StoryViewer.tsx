// Full-screen story viewer. Tap left / right to move, hold to pause, double-tap to like (0035), pinch a photo to zoom.
// Your own stories show who viewed and liked them and can be deleted.
import { useVideoPlayer, VideoView } from 'expo-video';
import { Eye, Heart, Pause, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteStory, likeStory, myStoryLikes, publicUrl, Story, storyViewers } from '../data/social';
import { useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';
import { ZoomableImage } from './MediaViewer';
import { Sheet } from './Sheet';
import { Avatar, Icon, timeAgo } from './ui';

const IMAGE_MS = 5000;
const LIKE = '#FF3B6B';

export interface StoryGroup {
  userId: string;
  stories: Story[];
}
type Viewer = { user_id: string; name: string; username: string; viewed_at: string; liked?: boolean };

export function StoryVideo({ uri, paused, onEnd }: { uri: string; paused: boolean; onEnd: () => void }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });
  const endRef = useRef(onEnd);
  useEffect(() => {
    endRef.current = onEnd;
  });
  useEffect(() => {
    const sub = player.addListener('playToEnd', () => endRef.current());
    return () => sub.remove();
  }, [player]);
  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);
  return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} />;
}

export function StoryViewer({
  groups,
  start,
  meId,
  onSeen,
  onClose,
  onDeleted,
}: {
  groups: StoryGroup[];
  start: number;
  meId: string;
  onSeen: (id: string) => void;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const { state, showToast } = useStore();
  const { width } = useWindowDimensions();
  const [g, setG] = useState(start);
  const [i, setI] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [tick, setTick] = useState(() => Date.now());
  const [viewers, setViewers] = useState<Viewer[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [held, setHeld] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  // Big photos on mobile data can take seconds: the 5 s clock only starts once the photo is on screen.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [heart] = useState(() => new Animated.Value(0));
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const group = groups[g];
  const story = group?.stories[i];
  const loading = story?.kind === 'image' && loadedId !== story.id;
  const paused = viewers !== null || confirmDelete || held || zoomed || loading;
  const mine = group?.userId === meId;

  // Likes changed in this viewer win over the initial load, so a slow load can't flip a heart the member just tapped.
  const touched = useRef(new Set<string>());
  // One like request at a time per story, in tap order, so like / unlike / like can't land on the server out of order.
  const likeQueue = useRef(new Map<string, Promise<unknown>>());
  useEffect(() => {
    const ids = groups.flatMap((x) => (x.userId === meId ? [] : x.stories.map((st) => st.id)));
    myStoryLikes(meId, ids)
      .then((server) =>
        setLiked((cur) => {
          const n = new Set([...server].filter((id) => !touched.current.has(id)));
          for (const id of touched.current) if (cur.has(id)) n.add(id);
          return n;
        }),
      )
      .catch(() => {});
  }, [groups, meId]);
  useEffect(
    () => () => {
      if (tapTimer.current) clearTimeout(tapTimer.current);
    },
    [],
  );

  const next = useCallback(() => {
    if (!group) return onClose();
    if (i + 1 < group.stories.length) setI(i + 1);
    else if (g + 1 < groups.length) {
      setG(g + 1);
      setI(0);
    } else return onClose();
    setStartedAt(Date.now());
    setZoomed(false);
  }, [g, i, group, groups.length, onClose]);
  const prev = () => {
    if (i > 0) setI(i - 1);
    else if (g > 0) {
      setG(g - 1);
      setI(0);
    }
    setStartedAt(Date.now());
    setZoomed(false);
  };

  useEffect(() => {
    if (story && !mine) onSeen(story.id);
  }, [story, mine, onSeen]);

  // Photos advance after 5 s; videos advance when they end. While paused (held, zoomed, a sheet open) the clock stops.
  const startRef = useRef(startedAt);
  const nextRef = useRef(next);
  useEffect(() => {
    startRef.current = startedAt;
    nextRef.current = next;
  });
  const pausedAt = useRef<number | null>(null);
  useEffect(() => {
    if (paused) pausedAt.current = Date.now();
    else if (pausedAt.current !== null) {
      const gap = Date.now() - pausedAt.current;
      pausedAt.current = null;
      setStartedAt((t) => t + gap);
    }
  }, [paused]);
  useEffect(() => {
    if (!story || story.kind !== 'image' || paused) return;
    const t = setInterval(() => {
      const now = Date.now();
      setTick(now);
      if (now - startRef.current >= IMAGE_MS) nextRef.current();
    }, 100);
    return () => clearInterval(t);
  }, [story, paused]);
  const progress = story?.kind === 'image' ? Math.max(0, Math.min(1, (tick - startedAt) / IMAGE_MS)) : 0;

  const like = (on: boolean) => {
    if (!story || mine) return;
    if (on) {
      haptic('success');
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, useNativeDriver: true, friction: 4 }),
        Animated.timing(heart, { toValue: 0, duration: 380, delay: 350, useNativeDriver: true }),
      ]).start();
    } else haptic('tick');
    if (on === liked.has(story.id)) return;
    const id = story.id;
    const set = (v: boolean) =>
      setLiked((s0) => {
        const n = new Set(s0);
        if (v) n.add(id);
        else n.delete(id);
        return n;
      });
    touched.current.add(id);
    set(on);
    const run = (likeQueue.current.get(id) ?? Promise.resolve())
      .catch(() => {})
      .then(() => likeStory(id, on))
      .catch((e) => {
        // Put the heart back the way the server has it, unless a newer tap is already queued.
        if (likeQueue.current.get(id) === run) set(!on);
        showToast(e instanceof Error ? e.message : String(e));
      });
    likeQueue.current.set(id, run);
  };

  // One layer handles every one-finger touch: tap = previous / next (by side), double-tap = like, hold = pause.
  const onTap = (x: number) => {
    const now = Date.now();
    if (now - lastTap.current < 260) {
      lastTap.current = 0;
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = null;
      if (!mine) like(true);
      return;
    }
    lastTap.current = now;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      if (x < width * 0.35) prev();
      else nextRef.current();
    }, 260);
  };
  const tapLayer = (
    <Pressable
      style={{ flex: 1 }}
      onPress={(e) => onTap(e.nativeEvent.locationX)}
      onLongPress={() => setHeld(true)}
      delayLongPress={220}
      onPressOut={() => setHeld(false)}
      accessibilityLabel="Tap the left side for the previous story or the right side for the next. Double-tap to like. Hold to pause."
    />
  );

  if (!group || !story) return null;
  const u = state.users[group.userId];
  const uri = publicUrl(story.path) ?? '';
  const isLiked = liked.has(story.id);
  const pct = Math.round((story.kind === 'image' ? progress : 0.5) * 100);
  const likes = viewers ? viewers.filter((v) => v.liked).length : 0;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {story.kind === 'image' ? (
          <ZoomableImage key={story.id} uri={uri} style={{ flex: 1 }} onZoom={setZoomed} onLoad={() => setLoadedId(story.id)}>
            {tapLayer}
          </ZoomableImage>
        ) : (
          <>
            <StoryVideo key={story.id} uri={uri} paused={paused} onEnd={next} />
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>{tapLayer}</View>
          </>
        )}
        {loading ? <ActivityIndicator color="#FFFFFF" size="large" style={{ position: 'absolute', alignSelf: 'center', top: '45%' }} /> : null}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            alignSelf: 'center',
            top: '40%',
            opacity: heart,
            transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.15] }) }],
          }}
        >
          <Icon as={Heart} size={110} color="#FFFFFF" fill={LIKE} />
        </Animated.View>
        <SafeAreaView style={{ position: 'absolute', left: 0, right: 0, top: 0, opacity: held ? 0 : 1 }} pointerEvents="box-none">
          <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingTop: 8 }}>
            {group.stories.map((s, k) => (
              <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
                <View style={{ height: 3, backgroundColor: '#FFFFFF', width: k < i ? '100%' : k === i ? `${pct}%` : '0%' }} />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }} pointerEvents="box-none">
            <Avatar name={u?.name ?? '?'} userId={group.userId} size={34} />
            <Text style={[type.callout, weight(500), { color: '#FFFFFF' }]}>{mine ? 'Your story' : (u?.username ?? 'member')}</Text>
            <Text style={[type.footnote, { color: 'rgba(255,255,255,0.7)' }]}>{timeAgo(story.createdAt)}</Text>
            {zoomed ? <Icon as={Pause} size={16} color="#FFFFFF" /> : null}
            <View style={{ flex: 1 }} />
            <Pressable onPress={onClose} accessibilityLabel="Close stories" hitSlop={10}>
              <Icon as={X} size={26} color="#FFFFFF" />
            </Pressable>
          </View>
        </SafeAreaView>
        <SafeAreaView style={{ position: 'absolute', left: 0, right: 0, bottom: 0, opacity: held ? 0 : 1 }} pointerEvents="box-none">
          {story.caption ? (
            <Text style={[type.body, { color: '#FFFFFF', textAlign: 'center', paddingHorizontal: 20, paddingBottom: 12, textShadowColor: '#000', textShadowRadius: 6 }]}>
              {story.caption}
            </Text>
          ) : null}
          {mine ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16 }}>
              <Pressable
                onPress={() => {
                  setViewers([]);
                  storyViewers(story.id)
                    .then(setViewers)
                    .catch((e) => showToast(e instanceof Error ? e.message : String(e)));
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                accessibilityLabel="Who viewed and liked this story"
              >
                <Icon as={Eye} size={20} color="#FFFFFF" />
                <Text style={[type.callout, { color: '#FFFFFF' }]}>Viewers</Text>
              </Pressable>
              <Pressable onPress={() => setConfirmDelete(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityLabel="Delete this story">
                <Icon as={Trash2} size={20} color="#FFFFFF" />
                <Text style={[type.callout, { color: '#FFFFFF' }]}>Delete</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingBottom: 16 }}>
              <Pressable
                onPress={() => like(!isLiked)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityState={{ selected: isLiked }}
                accessibilityLabel={isLiked ? 'Unlike story' : 'Like story'}
                style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon as={Heart} size={28} color={isLiked ? LIKE : '#FFFFFF'} fill={isLiked ? LIKE : undefined} />
              </Pressable>
            </View>
          )}
        </SafeAreaView>
        <Sheet
          visible={viewers !== null}
          onClose={() => setViewers(null)}
          title={viewers ? `Seen by ${viewers.length}${likes ? ` · ${likes} liked` : ''}` : 'Viewers'}
        >
          {viewers === null ? null : viewers.length ? (
            viewers.map((v) => (
              <View key={v.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                <Avatar name={v.name} userId={v.user_id} size={32} />
                <Text style={[type.callout, { color: c.tx, flex: 1 }]}>{v.name}</Text>
                {v.liked ? <Icon as={Heart} size={16} color={LIKE} fill={LIKE} /> : null}
                <Text style={[type.caption, { color: c.sub }]}>{timeAgo(new Date(v.viewed_at).getTime())}</Text>
              </View>
            ))
          ) : (
            <View style={{ paddingVertical: 12, alignItems: 'center' }}>
              <Text style={[type.callout, { color: c.sub }]}>No views yet.</Text>
            </View>
          )}
        </Sheet>
        <Sheet
          visible={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          title="Delete this story?"
          options={[
            {
              label: 'Delete story',
              destructive: true,
              onPress: () =>
                deleteStory(story.id)
                  .then(() => {
                    onDeleted(story.id);
                    onClose();
                  })
                  .catch((e) => showToast(e instanceof Error ? e.message : String(e))),
            },
          ]}
        />
      </View>
    </Modal>
  );
}
