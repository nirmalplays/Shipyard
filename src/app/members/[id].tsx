// Members of a chat: Pods, groups, squads and The Pool (everyone on Shipyard). Search, roles, who's online, Follow.
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Search } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FollowButton } from '../../components/ExploreCards';
import { useOnlineIds } from '../../components/RightRail';
import { Avatar, Empty, Icon, MonoLabel } from '../../components/ui';
import { useStore } from '../../data/store';
import { c, sig, type, weight } from '../../theme/tokens';

export default function Members() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, mode } = useStore();
  const meId = state.meId!;
  const [q, setQ] = useState('');
  const online = useOnlineIds(mode === 'cloud');
  const conv = state.conversations.find((x) => x.id === id);
  const isPool = conv?.kind === 'pool';

  const people = useMemo(() => {
    if (!conv) return [];
    const ids = isPool ? Object.keys(state.users) : conv.memberIds;
    const on = new Set(online);
    return ids
      .map((x) => state.users[x])
      .filter((u): u is NonNullable<typeof u> => !!u && !state.blocked.includes(u.id))
      .map((u) => ({ u, live: on.has(u.id) && u.showOnline !== false, captain: conv.captainIds.includes(u.id) }))
      .sort((a, b) => Number(b.u.id === meId) - Number(a.u.id === meId) || Number(b.captain) - Number(a.captain) || Number(b.live) - Number(a.live) || a.u.username.localeCompare(b.u.username));
  }, [conv, isPool, state.users, state.blocked, online, meId]);

  const needle = q.trim().toLowerCase();
  const shown = needle ? people.filter(({ u }) => u.username.toLowerCase().includes(needle) || u.name.toLowerCase().includes(needle) || (u.college ?? '').toLowerCase().includes(needle)) : people;
  const liveCount = people.filter((p) => p.live).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, paddingTop: 4 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/inbox'))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Back">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.navTitle, { color: c.tx }]} numberOfLines={1}>
              {isPool ? 'The Pool' : (conv?.title ?? 'Members')}
            </Text>
            <Text style={[type.caption, { color: c.sub }]}>
              {people.length} {people.length === 1 ? 'member' : 'members'}
              {liveCount ? (
                <Text>
                  {' · '}
                  <Text style={{ color: sig.openToWork }}>●</Text> {liveCount} online
                </Text>
              ) : null}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 8, marginBottom: 4, paddingHorizontal: 12, height: 42, borderRadius: 14, backgroundColor: c.s2 }}>
          <Icon as={Search} size={16} color={c.sub} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search members" placeholderTextColor={c.faint} autoCapitalize="none" autoCorrect={false} style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0 }]} />
        </View>
        {!conv ? (
          <Empty title="Chat not found" body="You may have left it." />
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(p) => p.u.id}
            initialNumToRender={20}
            contentContainerStyle={{ paddingVertical: 8, paddingBottom: 40 }}
            ListEmptyComponent={<Empty title={needle ? 'No one by that name' : 'No members yet'} />}
            renderItem={({ item: { u, live, captain } }) => (
              <Pressable onPress={() => router.push(`/profile/${u.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9, opacity: pressed ? 0.7 : 1 })} accessibilityRole="link">
                <View>
                  <Avatar name={u.name} userId={u.id} size={44} />
                  {live ? <View style={{ position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: sig.openToWork, borderWidth: 2, borderColor: c.bg }} /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.callout, weight(600), { color: c.tx }]} numberOfLines={1}>
                    {u.name}
                    {u.id === meId ? <Text style={{ color: c.sub, ...weight(400) }}> (you)</Text> : null}
                  </Text>
                  <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                    @{u.username}
                    {u.role ? ` · ${u.role}` : ''}
                  </Text>
                </View>
                {captain ? <MonoLabel>Captain</MonoLabel> : null}
                {u.id !== meId ? <FollowButton userId={u.id} compact /> : null}
              </Pressable>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}
