// Followers / Following lists for a profile. Opened from the counts under a profile header.
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, Empty, Header } from '../../components/ui';
import { followList, FollowPerson } from '../../data/social';
import { FOLLOW_LABEL, followState } from '../../components/ExploreCards';
import { useStore } from '../../data/store';
import { haptic } from '../../theme/haptics';
import { c, type, weight } from '../../theme/tokens';

type Tab = 'followers' | 'following';

export default function Follows() {
  const { id, tab: initial } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const { state, mode, actions } = useStore();
  const meId = state.meId!;
  const [tab, setTab] = useState<Tab>(initial === 'following' ? 'following' : 'followers');
  const u = state.users[id];

  const key = id + ':' + tab;
  const [res, setRes] = useState<{ key: string; list: FollowPerson[] } | null>(null);
  useEffect(() => {
    if (mode !== 'cloud') return;
    let live = true;
    followList(id, tab)
      .then((r) => live && setRes({ key, list: r }))
      .catch(() => live && setRes({ key, list: [] }));
    return () => {
      live = false;
    };
  }, [id, tab, mode, key]);
  // Demo: derive from the local users.
  const demo = useMemo(() => {
    if (mode === 'cloud') return null;
    const all = Object.values(state.users);
    const ids = tab === 'following' ? (state.users[id]?.following ?? []) : all.filter((x) => x.following.includes(id)).map((x) => x.id);
    return ids.map((x) => state.users[x]).filter(Boolean).map((x) => ({ id: x.id, name: x.name, username: x.username, role: x.role }));
  }, [mode, state.users, tab, id]);
  const list: FollowPerson[] | null = demo ?? (res && res.key === key ? res.list : null);

  const shown = (list ?? []).filter((p) => !state.blocked.includes(p.id));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 16 }}>
        <Header title={u ? `@${u.username}` : 'Connections'} back />
      </View>
      <View style={{ flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
        {(['followers', 'following'] as Tab[]).map((t) => {
          const on = t === tab;
          return (
            <Pressable
              key={t}
              onPress={() => {
                haptic('tick');
                setTab(t);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: on ? c.tx : 'transparent' }}
            >
              <Text style={[type.callout, weight(on ? 600 : 400), { color: on ? c.tx : c.sub }]}>{t === 'followers' ? 'Followers' : 'Following'}</Text>
            </Pressable>
          );
        })}
      </View>
      {list === null ? (
        <ActivityIndicator color={c.sub} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingVertical: 8, width: '100%', maxWidth: 720, alignSelf: 'center' }}
          ListEmptyComponent={<Empty title={tab === 'followers' ? 'No followers yet' : 'Not following anyone yet'} />}
          renderItem={({ item: p }) => {
            const isMe = p.id === meId;
            const st = followState(state, meId, p.id);
            return (
              <Pressable onPress={() => router.push(`/profile/${p.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
                <Avatar name={p.name} userId={p.id} size={44} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[type.callout, weight(500), { color: c.tx }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                    @{p.username}
                    {p.role ? ` · ${p.role}` : ''}
                  </Text>
                </View>
                {isMe ? null : (
                  <Button
                    title={FOLLOW_LABEL[st]}
                    small
                    variant={st === 'following' ? 'secondary' : 'primary'}
                    onPress={() => {
                      haptic('tick');
                      actions.follow(p.id);
                    }}
                  />
                )}
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
