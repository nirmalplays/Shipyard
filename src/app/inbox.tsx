// Inbox (docs/design/screens/Inbox.dc.html): The Pool card, then Chats / Pods / Requests.
import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, PenSquare, Search } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, Empty, Icon, PressableScale, Tile, timeAgo, useWide } from '../components/ui';
import { ChatView } from './chat/[id]';
import { BOT } from '../data/seed';
import { useMe, useStore } from '../data/store';
import type { Conversation } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';

type Tab = 'Chats' | 'Pods' | 'Requests';
const KIND_TAG: Partial<Record<Conversation['kind'], string>> = { pod: 'POD', squad: 'SQUAD', batch: 'GROUP', stack: 'GROUP', college: 'GROUP', open: 'GROUP' };

export default function Inbox() {
  const { state, actions } = useStore();
  const me = useMe();
  const [tab, setTab] = useState<Tab>('Chats');
  const [q, setQ] = useState('');
  const [online, setOnline] = useState<number | null>(null);
  const wide = useWide();
  const [sel, setSel] = useState('pool');
  const open = (id: string) => (wide ? setSel(id) : router.push(`/chat/${id}`));
  useEffect(() => {
    actions.onlineCount('pool').then(setOnline);
  }, [actions]);

  const mine = useMemo(
    () => state.conversations.filter((cv) => cv.kind !== 'pool' && cv.memberIds.includes(me.id)),
    [state.conversations, me.id],
  );
  const last = (id: string) => {
    for (let i = state.messages.length - 1; i >= 0; i--) {
      const m = state.messages[i];
      if (m.conversationId === id && !m.parentId && !state.blocked.includes(m.senderId)) return m;
    }
    return undefined;
  };
  const pool = state.conversations.find((cv) => cv.kind === 'pool');
  const poolLast = pool
    ? [...state.messages].reverse().find((m) => m.conversationId === pool.id && !m.parentId && m.type !== 'system' && m.type !== 'welcome')
    : undefined;
  const poolName = poolLast ? (state.users[poolLast.senderId]?.username ?? '') : '';

  const rows = mine
    .filter((cv) => cv.accepted !== false)
    .filter((cv) => (tab === 'Pods' ? cv.kind === 'pod' || cv.kind === 'squad' : true))
    .map((cv) => {
      const other = cv.kind === 'dm' ? state.users[cv.memberIds.find((x) => x !== me.id) ?? ''] : undefined;
      const m = last(cv.id);
      return { cv, other, m, title: other?.username ?? cv.title, at: m?.createdAt ?? 0 };
    })
    .filter((r) => !q || r.title.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.at - a.at);

  const friendRequests = state.friendships.filter((f) => f.addresseeId === me.id && f.status === 'pending');
  const messageRequests = mine.filter((cv) => cv.kind === 'dm' && cv.accepted === false);
  const requestCount = friendRequests.length + messageRequests.length;

  const preview = (cv: Conversation) => {
    const m = last(cv.id);
    if (!m) return 'No messages yet';
    const who = m.senderId === me.id ? 'you' : m.senderId === 'bot' ? BOT.name : (state.users[m.senderId]?.username ?? '');
    const body =
      m.type === 'voice' ? 'sent a voice note' : m.type === 'image' ? 'sent a photo' : m.type === 'video' ? 'sent a video' : m.type === 'file' ? 'sent a file' : m.type === 'code' ? 'shared code' : m.body;
    if (m.type === 'system' || m.type === 'welcome') return body;
    return cv.kind === 'dm' && m.senderId !== me.id ? body : `${who}: ${body}`;
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, flexDirection: wide ? 'row' : 'column' }} edges={['top']}>
      <View style={wide ? { width: 380, borderRightWidth: 0.5, borderRightColor: c.bd } : { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingRight: 8, paddingBottom: 6, paddingLeft: 4 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Back">
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <Text style={[type.navTitle, { color: c.tx }]}>{me.username}</Text>
          <Pressable onPress={() => router.push({ pathname: '/search', params: { people: '1' } })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="New message">
            <Icon as={PenSquare} size={22} color={c.tx} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 12 }}>
              <Icon as={Search} size={16} color={c.sub} />
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Search"
                placeholderTextColor={c.sub}
                accessibilityLabel="Search chats"
                style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0 }]}
              />
            </View>
          </View>

          <View style={{ paddingHorizontal: 16 }}>
            {pool ? (
              <PressableScale
                onPress={() => {
                  haptic('tap');
                  open('pool');
                }}
                accessibilityRole="link"
                accessibilityLabel="Open The Pool"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: sig.violet }}
              >
                <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#3B82F6', borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' }} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[type.bodyMedium, { color: '#FFFFFF', fontSize: 16 }]}>The Pool</Text>
                    <Text style={{ fontFamily: mono, fontSize: 10, letterSpacing: 1, color: sig.openToWork }}>● {online ?? '-'} LIVE</Text>
                  </View>
                  <Text style={[type.footnote, { color: sig.onVioletSub, marginTop: 2 }]} numberOfLines={1}>
                    everyone, one chat{poolLast ? ` · ${poolName}: ${poolLast.body}` : ''}
                  </Text>
                </View>
                <Icon as={ChevronRight} size={18} color="#FFFFFF" />
              </PressableScale>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 18, marginTop: 18, marginBottom: 4, borderBottomWidth: 0.5, borderBottomColor: c.bd }} accessibilityRole="tablist">
              {(['Chats', 'Pods', 'Requests'] as Tab[]).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => {
                    haptic('tick');
                    setTab(t);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === t }}
                  style={{ height: 34, justifyContent: 'center', borderBottomWidth: tab === t ? 1.5 : 0, borderBottomColor: c.tx }}
                >
                  <Text style={[type.body, tab === t ? weight(500) : null, { color: tab === t ? c.tx : c.sub }]}>
                    {t}
                    {t === 'Requests' && requestCount ? ` ${requestCount}` : ''}
                  </Text>
                </Pressable>
              ))}
            </View>

            {tab === 'Requests' ? (
              <View style={{ paddingTop: 6 }}>
                {friendRequests.map((f) => {
                  const u = state.users[f.requesterId];
                  if (!u) return null;
                  return (
                    <View key={f.requesterId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
                      <Avatar name={u.name} userId={u.id} size={54} onPress={() => router.push(`/profile/${u.id}`)} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[type.bodyMedium, { color: c.tx }]}>{u.username}</Text>
                        <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                          wants to be friends · {timeAgo(f.createdAt)}
                        </Text>
                      </View>
                      <Button title="Accept" small onPress={() => { haptic('success'); actions.respondFriendRequest(u.id, true); }} />
                      <Button title="Decline" small variant="secondary" onPress={() => actions.respondFriendRequest(u.id, false)} />
                    </View>
                  );
                })}
                {messageRequests.map((cv) => {
                  const u = state.users[cv.memberIds.find((x) => x !== me.id) ?? ''];
                  return (
                    <View key={cv.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
                      <Avatar name={u?.name ?? '?'} userId={u?.id} size={54} />
                      <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => open(cv.id)}>
                        <Text style={[type.bodyMedium, { color: c.tx }]}>{u?.username ?? 'Someone'}</Text>
                        <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                          {preview(cv)}
                        </Text>
                      </Pressable>
                      <Button title="Accept" small onPress={() => { haptic('success'); actions.respondMessageRequest(cv.id, true); }} />
                      <Button title="Ignore" small variant="secondary" onPress={() => actions.respondMessageRequest(cv.id, false)} />
                    </View>
                  );
                })}
                {!requestCount ? <Empty title="No requests" body="Friend requests and messages from people outside your Pod land here." /> : null}
              </View>
            ) : (
              <View>
                {rows.map(({ cv, other, m, title }) => {
                  const unread = !!m && m.createdAt > cv.lastReadAt && m.senderId !== me.id;
                  const tag = cv.kind === 'pod' ? 'POD' : KIND_TAG[cv.kind];
                  return (
                    <Pressable
                      key={cv.id}
                      onPress={() => {
                        haptic('tick');
                        open(cv.id);
                      }}
                      accessibilityRole="link"
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, opacity: pressed ? 0.7 : 1 })}
                    >
                      {other ? <Avatar name={other.name} userId={other.id} size={54} /> : <Tile seed={cv.id} title={cv.title} size={54} />}
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={[type.body, unread ? weight(500) : null, { color: c.tx, flexShrink: 1 }]} numberOfLines={1}>
                            {title}
                          </Text>
                          {tag && !other ? (
                            <View style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1 }}>
                              <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1, color: c.sub }}>{tag}</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={[type.callout, { color: unread ? c.tx : c.sub, marginTop: 2 }]} numberOfLines={1}>
                          {preview(cv)}
                          {m ? ` · ${timeAgo(m.createdAt)}` : ''}
                        </Text>
                      </View>
                      {unread ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.ac }} /> : null}
                    </Pressable>
                  );
                })}
                {!rows.length ? <Empty title={q ? 'No chats match' : 'No chats yet'} body="Say hi in The Pool or message someone from their profile." /> : null}
              </View>
            )}
          </View>
        </ScrollView>
      </View>
      {wide ? (
        <View style={{ flex: 1, minWidth: 0 }}>
          <ChatView key={sel} id={sel} embedded />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
