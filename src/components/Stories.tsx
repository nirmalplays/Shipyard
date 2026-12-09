// Stories (Instagram-style): photos and videos that disappear after 24 hours (0018 stories table).
// Ring = unseen, hairline = seen. People you follow and your Pod first. The viewer (tap, hold to pause, double-tap to
// like, pinch to zoom) lives in StoryViewer.tsx.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { Plus, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LIMITS, loadStories, Picked, pickMedia, postStory, Story, viewStory } from '../data/social';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, sig, type } from '../theme/tokens';
import { KAV } from './KAV';
import { Sheet } from './Sheet';
import { StoryGroup as Group, StoryVideo, StoryViewer } from './StoryViewer';
import { Avatar, Button, Icon } from './ui';

const SEEN_KEY = (uid: string) => `shipyard-stories-seen-v2:${uid}`;

export function StoriesRow() {
  const { state, mode, showToast } = useStore();
  const me = useMe();
  const [stories, setStories] = useState<Story[]>([]);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  // The viewer gets a snapshot of the groups taken when it opens. The live list re-sorts as stories are marked seen
  // (unseen first), which used to move a different person under the open viewer and skip through everyone's stories.
  const [open, setOpen] = useState<{ groups: Group[]; start: number } | null>(null);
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
      const [f] = await pickMedia({ camera, maxVideoSec: LIMITS.storyVideoSec });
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
            onPress={() => (mine.length ? setOpen({ groups, start: 0 }) : setAdding('menu'))}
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
            <Pressable key={g.userId} onPress={() => setOpen({ groups, start: idx })} style={{ alignItems: 'center', width: 72 }} accessibilityRole="button" accessibilityLabel={`${u?.name ?? 'Member'}'s story`}>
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
      {open && open.groups[open.start] ? (
        <StoryViewer
          groups={open.groups}
          start={open.start}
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
        <SafeAreaView style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          <KAV style={{ flex: 1, justifyContent: 'space-between' }}>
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
          </KAV>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function StoriesLoading() {
  return <ActivityIndicator color={c.sub} />;
}
