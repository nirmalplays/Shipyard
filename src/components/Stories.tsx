// Stories (Instagram-style): photos and videos that disappear after 24 hours (0018 stories table).
// Ring = unseen, hairline = seen. People you follow and your Pod first. Tap right / left to move; your own stories
// show who viewed them and can be deleted.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Eye, Plus, Trash2, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteStory, loadStories, Picked, pickMedia, postStory, publicUrl, Story, storyViewers, viewStory } from '../data/social';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, sig, type, weight } from '../theme/tokens';
import { Sheet } from './Sheet';
import { Avatar, Button, Icon, timeAgo } from './ui';

const IMAGE_MS = 5000;
const SEEN_KEY = (uid: string) => `shipyard-stories-seen-v2:${uid}`;

interface Group {
  userId: string;
  stories: Story[];
}

export function StoriesRow() {
  const { state, mode, showToast } = useStore();
  const me = useMe();
  const [stories, setStories] = useState<Story[]>([]);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState<'menu' | Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(() => {
    if (mode !== 'cloud') return;
    loadStories()
      .then((s) => {
        setStories(s);
        setNow(Date.now());
      })
      .catch(() => {});
  }, [mode]);
  useFocusEffect(refresh);
  useEffect(() => {
    if (!me) return;
    AsyncStorage.getItem(SEEN_KEY(me.id))
      .then((v) => v && setSeen(new Set(JSON.parse(v) as string[])))
      .catch(() => {});
  }, [me]);

  if (!me) return null;
  const pod = state.conversations.find((cv) => cv.kind === 'pod' && cv.memberIds.includes(me.id));
  const close = (uid: string) => (me.following.includes(uid) ? 2 : 0) + (pod?.memberIds.includes(uid) ? 1 : 0);
  const byUser = new Map<string, Story[]>();
  for (const s of stories) {
    if (s.expiresAt < now || state.blocked.includes(s.userId)) continue;
    byUser.set(s.userId, [...(byUser.get(s.userId) ?? []), s]);
  }
  const mine = byUser.get(me.id) ?? [];
  const others: Group[] = [...byUser.entries()]
    .filter(([uid]) => uid !== me.id)
    .map(([userId, list]) => ({ userId, stories: list }))
    .sort((a, b) => {
      const ua = a.stories.every((s) => seen.has(s.id)) ? 1 : 0;
      const ub = b.stories.every((s) => seen.has(s.id)) ? 1 : 0;
      return ua - ub || close(b.userId) - close(a.userId) || b.stories[b.stories.length - 1].createdAt - a.stories[a.stories.length - 1].createdAt;
    });
  const groups: Group[] = [...(mine.length ? [{ userId: me.id, stories: mine }] : []), ...others];

  const markSeen = (id: string) => {
    if (seen.has(id)) return;
    const next = new Set(seen).add(id);
    setSeen(next);
    AsyncStorage.setItem(SEEN_KEY(me.id), JSON.stringify([...next].slice(-500))).catch(() => {});
    viewStory(id).catch(() => {});
  };

  const choose = async (camera: boolean) => {
    setAdding(null);
    if (mode !== 'cloud') return showToast('Stories need a real account.');
    try {
      const [f] = await pickMedia({ camera });
      if (f) setAdding(f);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    }
  };
  const publish = async (f: Picked, caption: string) => {
    setBusy(true);
    try {
      await postStory(me.id, f, caption);
      haptic('success');
      setAdding(null);
      refresh();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const ring = (g: Group) => (g.stories.every((s) => seen.has(s.id)) || g.userId === me.id ? c.bd : sig.violet);
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16, paddingVertical: 12 }}>
        <View style={{ alignItems: 'center', width: 72 }}>
          <Pressable
            onPress={() => (mine.length ? setOpen(0) : setAdding('menu'))}
            accessibilityRole="button"
            accessibilityLabel={mine.length ? 'View your story' : 'Add to your story'}
            style={{ borderRadius: 40, borderWidth: 2, borderColor: mine.length ? c.bd : 'transparent', padding: 3 }}
          >
            <Avatar name={me.name} userId={me.id} size={62} />
          </Pressable>
          <Pressable
            onPress={() => setAdding('menu')}
            accessibilityLabel="Add to your story"
            style={{ position: 'absolute', right: 2, top: 50, width: 24, height: 24, borderRadius: 12, backgroundColor: c.tx, borderWidth: 2, borderColor: c.bg, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon as={Plus} size={14} color={c.bg} />
          </Pressable>
          <Text style={[type.caption, { color: c.sub, marginTop: 6 }]} numberOfLines={1}>
            Your story
          </Text>
        </View>
        {others.map((g) => {
          const u = state.users[g.userId];
          const idx = groups.indexOf(g);
          return (
            <Pressable key={g.userId} onPress={() => setOpen(idx)} style={{ alignItems: 'center', width: 72 }} accessibilityRole="button" accessibilityLabel={`${u?.name ?? 'Member'}'s story`}>
              <View style={{ borderRadius: 40, borderWidth: 2, borderColor: ring(g), padding: 3 }}>
                <Avatar name={u?.name ?? '?'} userId={g.userId} size={62} />
              </View>
              <Text style={[type.caption, { color: c.tx, marginTop: 6 }]} numberOfLines={1}>
                {u?.username ?? 'member'}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Sheet
        visible={adding === 'menu'}
        onClose={() => setAdding(null)}
        title="Add to your story"
        options={[
          { label: 'Take a photo or video', onPress: () => choose(true) },
          { label: 'Choose from gallery', onPress: () => choose(false) },
        ]}
      />
      {adding && adding !== 'menu' ? <StoryComposer file={adding} busy={busy} onCancel={() => setAdding(null)} onPost={publish} /> : null}
      {open !== null && groups[open] ? (
        <StoryViewer
          groups={groups}
          start={open}
          meId={me.id}
          onSeen={markSeen}
          onClose={() => setOpen(null)}
          onDeleted={(id) => setStories((s) => s.filter((x) => x.id !== id))}
        />
      ) : null}
    </>
  );
}

function StoryComposer({ file, busy, onCancel, onPost }: { file: Picked; busy: boolean; onCancel: () => void; onPost: (f: Picked, caption: string) => void }) {
  const [caption, setCaption] = useState('');
  return (
    <Modal visible animationType="slide" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {file.kind === 'image' ? <Image source={{ uri: file.uri }} style={{ flex: 1 }} contentFit="contain" /> : <StoryVideo uri={file.uri} paused={false} onEnd={() => {}} />}
        <SafeAreaView style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'space-between' }}>
          <Pressable onPress={onCancel} accessibilityLabel="Cancel" style={{ margin: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={X} size={22} color="#FFFFFF" />
          </Pressable>
          <View style={{ padding: 16, gap: 10 }}>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Add a caption"
              placeholderTextColor="rgba(255,255,255,0.6)"
              maxLength={200}
              style={{ color: '#FFFFFF', fontSize: 16, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 14, paddingHorizontal: 14, height: 48 }}
            />
            <Button title="Share to your story" loading={busy} onPress={() => onPost(file, caption.trim())} />
            <Text style={[type.caption, { color: 'rgba(255,255,255,0.7)', textAlign: 'center' }]}>Visible to members for 24 hours.</Text>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

function StoryVideo({ uri, paused, onEnd }: { uri: string; paused: boolean; onEnd: () => void }) {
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

function StoryViewer({ groups, start, meId, onSeen, onClose, onDeleted }: { groups: Group[]; start: number; meId: string; onSeen: (id: string) => void; onClose: () => void; onDeleted: (id: string) => void }) {
  const { state, showToast } = useStore();
  const [g, setG] = useState(start);
  const [i, setI] = useState(0);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [tick, setTick] = useState(() => Date.now());
  const [viewers, setViewers] = useState<{ user_id: string; name: string; username: string; viewed_at: string }[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const group = groups[g];
  const story = group?.stories[i];
  const paused = viewers !== null || confirmDelete;
  const mine = group?.userId === meId;

  const next = useCallback(() => {
    if (!group) return onClose();
    if (i + 1 < group.stories.length) setI(i + 1);
    else if (g + 1 < groups.length) {
      setG(g + 1);
      setI(0);
    } else return onClose();
    setStartedAt(Date.now());
  }, [g, i, group, groups.length, onClose]);
  const prev = () => {
    if (i > 0) setI(i - 1);
    else if (g > 0) {
      setG(g - 1);
      setI(0);
    }
    setStartedAt(Date.now());
  };

  useEffect(() => {
    if (story && !mine) onSeen(story.id);
  }, [story, mine, onSeen]);
  // Photos advance after 5 s (paused while a sheet is open); videos advance when they end.
  const startRef = useRef(startedAt);
  const nextRef = useRef(next);
  useEffect(() => {
    startRef.current = startedAt;
    nextRef.current = next;
  });
  useEffect(() => {
    if (!story || story.kind !== 'image' || paused) return;
    const t = setInterval(() => {
      const now = Date.now();
      setTick(now);
      if (now - startRef.current >= IMAGE_MS) nextRef.current();
    }, 100);
    return () => clearInterval(t);
  }, [story, paused]);
  const progress = story?.kind === 'image' ? Math.min(1, (tick - startedAt) / IMAGE_MS) : 0;

  if (!group || !story) return null;
  const u = state.users[group.userId];
  const uri = publicUrl(story.path) ?? '';
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {story.kind === 'image' ? (
          <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" />
        ) : (
          <StoryVideo key={story.id} uri={uri} paused={paused} onEnd={next} />
        )}
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '35%' }}>
          <Pressable style={{ flex: 1 }} onPress={prev} accessibilityLabel="Previous story" />
        </View>
        <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '65%' }}>
          <Pressable style={{ flex: 1 }} onPress={next} accessibilityLabel="Next story" />
        </View>
        <SafeAreaView style={{ position: 'absolute', left: 0, right: 0, top: 0 }} pointerEvents="box-none">
          <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 8, paddingTop: 8 }}>
            {group.stories.map((s, k) => (
              <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
                <View style={{ height: 3, backgroundColor: '#FFFFFF', width: k < i ? '100%' : k === i ? `${Math.round((story.kind === 'image' ? progress : 0.5) * 100)}%` : '0%' }} />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 }} pointerEvents="box-none">
            <Avatar name={u?.name ?? '?'} userId={group.userId} size={34} />
            <Text style={[type.callout, weight(500), { color: '#FFFFFF' }]}>{mine ? 'Your story' : u?.username ?? 'member'}</Text>
            <Text style={[type.footnote, { color: 'rgba(255,255,255,0.7)' }]}>{timeAgo(story.createdAt)}</Text>
            <View style={{ flex: 1 }} />
            <Pressable onPress={onClose} accessibilityLabel="Close stories" hitSlop={10}>
              <Icon as={X} size={26} color="#FFFFFF" />
            </Pressable>
          </View>
        </SafeAreaView>
        <SafeAreaView style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} pointerEvents="box-none">
          {story.caption ? (
            <Text style={[type.body, { color: '#FFFFFF', textAlign: 'center', paddingHorizontal: 20, paddingBottom: 12, textShadowColor: '#000', textShadowRadius: 6 }]}>{story.caption}</Text>
          ) : null}
          {mine ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16 }}>
              <Pressable
                onPress={() => {
                  setViewers([]);
                  storyViewers(story.id).then(setViewers).catch((e) => showToast(e instanceof Error ? e.message : String(e)));
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                accessibilityLabel="Who viewed this story"
              >
                <Icon as={Eye} size={20} color="#FFFFFF" />
                <Text style={[type.callout, { color: '#FFFFFF' }]}>Viewers</Text>
              </Pressable>
              <Pressable onPress={() => setConfirmDelete(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessibilityLabel="Delete this story">
                <Icon as={Trash2} size={20} color="#FFFFFF" />
                <Text style={[type.callout, { color: '#FFFFFF' }]}>Delete</Text>
              </Pressable>
            </View>
          ) : null}
        </SafeAreaView>
        <Sheet visible={viewers !== null} onClose={() => setViewers(null)} title={viewers ? `Seen by ${viewers.length}` : 'Viewers'}>
          {viewers === null ? null : viewers.length ? (
            viewers.map((v) => (
              <View key={v.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
                <Avatar name={v.name} userId={v.user_id} size={32} />
                <Text style={[type.callout, { color: c.tx, flex: 1 }]}>{v.name}</Text>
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

export function StoriesLoading() {
  return <ActivityIndicator color={c.sub} />;
}
