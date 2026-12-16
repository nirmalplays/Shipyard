import { router } from 'expo-router';
import { ChevronLeft, Plus, Search } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Sheet } from '../components/Sheet';
import { AccentTitle, Button, Icon, Input, MonoLabel, Tile } from '../components/ui';
import { useMe, useStore } from '../data/store';
import { haptic } from '../theme/haptics';
import { c, type, weight } from '../theme/tokens';

export default function DiscoverGroups() {
  const { state, actions } = useStore();
  const me = useMe();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const groups = state.conversations
    .filter((cv) => ['open', 'batch', 'stack', 'college'].includes(cv.kind))
    .filter((cv) => !q || `${cv.title} ${cv.description}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.memberIds.length - a.memberIds.length);
  // Server rule (0099 create_group): 3+ days on Shipyard, a confirmed email, at most 2 new groups a week.
  const [now] = useState(() => Date.now());
  const daysIn = me.createdAt ? (now - me.createdAt) / 86_400_000 : 99;
  const allowed = daysIn >= 3;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = await actions.createGroup(title.trim(), '', desc.trim());
      haptic('success');
      setCreating(false);
      router.replace(`/chat/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48, width: '100%', maxWidth: 1040, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 40, height: 44, marginLeft: -8, justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <AccentTitle text="Find your" accent="people." />
          <Button title="Create" icon={Plus} small variant="secondary" disabled={!allowed} onPress={() => setCreating(true)} />
        </View>
        <Text style={[type.footnote, { color: c.sub, marginTop: 8 }]}>
          {allowed
            ? 'Start a public group around a topic, city or vibe. You’ll be its Captain. (Up to 2 new groups a week, with a confirmed email.)'
            : `You can create groups after 3 days on Shipyard (${Math.max(1, Math.ceil(3 - daysIn))} to go). Join a few meanwhile.`}
        </Text>
        <View style={{ marginTop: 14, padding: 14, borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, gap: 6 }}>
          <MonoLabel>Group or Pod?</MonoLabel>
          <Text style={[type.footnote, { color: c.tx }]}>
            <Text style={weight(600)}>Groups</Text> are open communities around an interest: anyone can join, a Captain runs them, and they’re good for discussion, events and AMAs.
          </Text>
          <Text style={[type.footnote, { color: c.tx }]}>
            <Text style={weight(600)}>Pods</Text> are small learning teams with a mentor: classes, streaks, tasks and Skill Check rankings. Find them in Learn.
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 12, marginTop: 16 }}>
          <Icon as={Search} size={16} color={c.sub} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search groups" placeholderTextColor={c.sub} style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0 }]} accessibilityLabel="Search groups" />
        </View>
        <MonoLabel style={{ marginTop: 22, marginBottom: 4 }}>{groups.length} groups</MonoLabel>
        {groups.map((cv) => {
          const joined = cv.memberIds.includes(me.id);
          return (
            <View key={cv.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
              <Pressable onPress={() => router.push(`/chat/${cv.id}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }} accessibilityRole="link">
                <Tile seed={cv.id} title={cv.title} size={46} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
                    {cv.title}
                  </Text>
                  <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                    {cv.memberIds.length} members{cv.description ? ` · ${cv.description}` : ''}
                  </Text>
                </View>
              </Pressable>
              {joined ? (
                <Text style={[type.caption, { color: c.sub }]}>Joined</Text>
              ) : (
                <Button
                  title="Join"
                  small
                  onPress={() => {
                    haptic('success');
                    actions.joinGroup(cv.id);
                  }}
                />
              )}
            </View>
          );
        })}
      </ScrollView>

      <Sheet visible={creating} onClose={() => setCreating(false)} title="Create a group">
        <View style={{ gap: 10 }}>
          <Input value={title} onChangeText={setTitle} placeholder="Group name, e.g. Late Night Coders" />
          <Input value={desc} onChangeText={setDesc} placeholder="What’s it about?" multiline />
          {error ? <Text style={[type.footnote, { color: c.danger }]}>{error}</Text> : null}
          <Button title="Create group" disabled={title.trim().length < 3} loading={busy} onPress={create} />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}
