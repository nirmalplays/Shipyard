// Inbox: who's active now (The Pool first), then Chats (DMs) / Study Buddy / Groups / Pods / Suggestions.
// Study Buddy shows your buddy (one tap to message) and anyone who chose you, so you can choose them back here.
// Message and friend requests sit behind a small "Requests" link at the top of Chats, the way most messengers do it.
import { mentionsMe } from '../lib/mentionsMe';
import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, Compass, PenSquare, Search, Sparkles, UserPlus } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Button, Empty, Icon, PressableScale, Tile, timeAgo, useWide } from '../components/ui';
import { ChatView } from './chat/[id]';
import { loadPeople, localPeople, type PersonCard } from '../data/explore';
import { fitReason, loadStudyToday, studyChoose, type StudyToday } from '../data/studyBuddy';
import { BOT } from '../data/seed';
import { useMe, useStore } from '../data/store';
import type { Conversation } from '../data/types';
import { haptic } from '../theme/haptics';
import { c, mono, sig, type, weight } from '../theme/tokens';

type Tab = 'Chats' | 'Study Buddy' | 'Groups' | 'Pods' | 'Suggestions';
const TABS: Tab[] = ['Chats', 'Study Buddy', 'Groups', 'Pods', 'Suggestions'];
const KIND_TAG: Partial<Record<Conversation['kind'], string>> = { pod: 'POD', squad: 'SQUAD', batch: 'GROUP', stack: 'GROUP', college: 'GROUP', open: 'GROUP' };
const ACTIVE_MS = 15 * 60_000;
const tabOf = (cv: Conversation): Tab => (cv.kind === 'dm' ? 'Chats' : cv.kind === 'pod' || cv.kind === 'squad' ? 'Pods' : 'Groups');

export default function Inbox() {
  const { state, actions, mode, showToast } = useStore();
  const me = useMe();
  const [tab, setTab] = useState<Tab>('Chats');
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [q, setQ] = useState('');
  const [online, setOnline] = useState<number | null>(null);
  const [people, setPeople] = useState<PersonCard[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const wide = useWide();
  const [sel, setSel] = useState('pool');
  const [now] = useState(() => Date.now());
  const open = (id: string) => (wide ? setSel(id) : router.push(`/chat/${id}`));
  useEffect(() => {
    actions.onlineCount('pool').then(setOnline);
  }, [actions]);
  // Study Buddy: loaded on open (for the badge) and again whenever the tab is shown.
  const [study, setStudy] = useState<StudyToday | null>(null);
  useEffect(() => {
    if (mode !== 'cloud') return;
    loadStudyToday().then(setStudy).catch(() => undefined);
  }, [mode, tab]);
  const chooseBack = async (id: string) => {
    setBusy(id);
    try {
      const r = await studyChoose(id);
      haptic('success');
      if (r.matched && r.conv_id) open(r.conv_id);
      setStudy(await loadStudyToday());
    } catch (e) {
      haptic('error');
      showToast(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  useEffect(() => {
    if (tab !== 'Suggestions' || people) return;
    const p = mode === 'cloud' ? loadPeople({ suggest: true, limit: 20 }) : Promise.resolve(localPeople(state, me, { suggest: true, limit: 20 }));
    p.then((r) => setPeople(r.filter((x) => x.id !== me.id))).catch(() => setPeople([]));
  }, [tab, people, mode, state, me]);

  const mine = useMemo(() => state.conversations.filter((cv) => cv.kind !== 'pool' && cv.memberIds.includes(me.id)), [state.conversations, me.id]);
  const last = (id: string) => {
    for (let i = state.messages.length - 1; i >= 0; i--) {
      const m = state.messages[i];
      if (m.conversationId === id && !m.parentId && !state.blocked.includes(m.senderId)) return m;
    }
    return undefined;
  };
  const pool = state.conversations.find((cv) => cv.kind === 'pool');
  /** Unread messages in a chat (WhatsApp-style count): others' top-level messages after you last read it. */
  const unreadCount = (cv: { id: string; lastReadAt: number }) =>
    state.messages.filter((x) => x.conversationId === cv.id && x.createdAt > cv.lastReadAt && x.senderId !== me.id && x.senderId !== 'bot' && x.senderId !== 'system' && !x.parentId && !state.blocked.includes(x.senderId)).length;
  const poolUnread = pool && pool.memberIds.includes(me.id) ? unreadCount(pool) : 0;
  // WhatsApp's "@" marker: an unread message in the chat mentions me, uses @all, or replies to me.
  const msgById = useMemo(() => new Map(state.messages.map((m) => [m.id, m])), [state.messages]);
  const mentionedIn = (cv: { id: string; lastReadAt: number }) =>
    state.messages.some((x) => x.conversationId === cv.id && x.createdAt > cv.lastReadAt && !x.parentId && mentionsMe(x, me, (id) => msgById.get(id)));
  const poolMention = !!poolUnread && !!pool && mentionedIn(pool);

  const all = mine
    .filter((cv) => cv.accepted !== false)
    .map((cv) => {
      const other = cv.kind === 'dm' ? state.users[cv.memberIds.find((x) => x !== me.id) ?? ''] : undefined;
      const m = last(cv.id);
      const count = unreadCount(cv);
      return { cv, other, m, unread: count > 0, count, at_me: count > 0 && cv.kind !== 'dm' && mentionedIn(cv), title: other?.username ?? cv.title, at: m?.createdAt ?? 0 };
    })
    .sort((a, b) => b.at - a.at);
  const unreadBy = (t: Tab) => all.filter((r) => r.unread && tabOf(r.cv) === t).length;
  const rows = all.filter((r) => tabOf(r.cv) === tab).filter((r) => !q || r.title.toLowerCase().includes(q.toLowerCase()));

  // Active now: people you talk to or share a Pod with, most recently seen first.
  const active = useMemo(() => {
    const ids = new Set<string>();
    for (const cv of mine) for (const id of cv.memberIds) if (id !== me.id && id !== 'bot') ids.add(id);
    return [...ids]
      .map((id) => state.users[id])
      .filter((u): u is NonNullable<typeof u> => !!u && !state.blocked.includes(u.id))
      .sort((a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0))
      .slice(0, 14);
  }, [mine, me.id, state.users, state.blocked]);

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

  const messagePerson = async (id: string) => {
    setBusy(id);
    try {
      haptic('tap');
      const cid = await actions.openDM(id);
      open(cid);
    } finally {
      setBusy(null);
    }
  };

  const emptyText: Record<Tab, { title: string; body: string }> = {
    Chats: { title: 'No chats yet', body: 'Message someone from their profile, or find people in Suggestions.' },
    Groups: { title: 'No groups yet', body: 'Group chats for your batch, stack and college show up here.' },
    Pods: { title: 'No Pods yet', body: 'A Pod is a small group that learns or builds together.' },
    Suggestions: { title: '', body: '' },
    'Study Buddy': { title: '', body: '' },
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, flexDirection: wide ? 'row' : 'column' }} edges={['top']}>
      <View style={wide ? { width: 400, borderRightWidth: 0.5, borderRightColor: c.bd } : { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingRight: 8, paddingBottom: 6, paddingLeft: 4 }}>
          <Pressable
            onPress={() => (requestsOpen ? setRequestsOpen(false) : router.canGoBack() ? router.back() : router.replace('/'))}
            style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}
            accessibilityLabel="Back"
          >
            <Icon as={ChevronLeft} size={24} color={c.tx} />
          </Pressable>
          <Text style={[type.navTitle, { color: c.tx }]}>{requestsOpen ? 'Requests' : me.username}</Text>
          <Pressable onPress={() => router.push({ pathname: '/search', params: { people: '1' } })} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="New message">
            <Icon as={PenSquare} size={22} color={c.tx} />
          </Pressable>
        </View>

        {requestsOpen ? (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}>
            <Text style={[type.footnote, { color: c.sub, marginBottom: 8 }]}>{"Friend requests and messages from people you don't share a Pod with. They can't see that you've read them until you accept."}</Text>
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
            {!requestCount ? <Empty title="No requests" body="You're all caught up." /> : null}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled" stickyHeaderIndices={[2]}>
            <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 38, borderRadius: 12, backgroundColor: c.s2, paddingHorizontal: 12 }}>
                <Icon as={Search} size={16} color={c.sub} />
                <TextInput value={q} onChangeText={setQ} placeholder="Search" placeholderTextColor={c.sub} accessibilityLabel="Search chats" style={[type.body, { flex: 1, color: c.tx, paddingVertical: 0 }]} />
              </View>
            </View>

            {/* Active now: The Pool first, then people. */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 4 }}>
              {pool ? (
                <PressableScale onPress={() => { haptic('tap'); open('pool'); }} accessibilityRole="link" accessibilityLabel={`Open The Pool, everyone in one chat${poolUnread ? `, ${poolUnread} unread` : ''}`} style={{ width: 76, alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 66, height: 66, borderRadius: 33, padding: 3, backgroundColor: sig.violet }}>
                    <View style={{ flex: 1, borderRadius: 30, borderWidth: 2.5, borderColor: c.bg, backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon as={Sparkles} size={24} color="#FFFFFF" />
                    </View>
                    {poolUnread ? (
                      <View style={{ position: 'absolute', top: -2, right: -4, minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 11, backgroundColor: c.badge, borderWidth: 2, borderColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={[type.badge, { color: '#FFFFFF', fontSize: 11, lineHeight: 13 }]}>{poolMention ? '@ ' : ''}{poolUnread > 99 ? '99+' : poolUnread}</Text>
                      </View>
                    ) : null}
                    <View style={{ position: 'absolute', bottom: -4, alignSelf: 'center', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: sig.live, borderWidth: 2, borderColor: c.bg }}>
                      <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 0.8, color: '#FFFFFF' }}>{online ? `${online} LIVE` : 'LIVE'}</Text>
                    </View>
                  </View>
                  <Text style={[type.caption, { color: c.tx }]} numberOfLines={1}>
                    The Pool
                  </Text>
                </PressableScale>
              ) : null}
              {active.map((u) => {
                const on = !!u.lastSeenAt && now - u.lastSeenAt < ACTIVE_MS;
                return (
                  <PressableScale key={u.id} onPress={() => messagePerson(u.id)} accessibilityRole="button" accessibilityLabel={`Message ${u.username}${on ? ', active now' : ''}`} style={{ width: 76, alignItems: 'center', gap: 6 }}>
                    <Avatar name={u.name} userId={u.id} size={62} online={on} ring={on} />
                    <Text style={[type.caption, { color: on ? c.tx : c.sub }]} numberOfLines={1}>
                      {u.username}
                    </Text>
                  </PressableScale>
                );
              })}
            </ScrollView>

            {/* Tabs (sticky). */}
            <View style={{ backgroundColor: c.bg, paddingHorizontal: 16, paddingVertical: 8 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityRole="tablist">
                {TABS.map((t) => {
                  const on = tab === t;
                  const n = t === 'Suggestions' ? 0 : t === 'Study Buddy' ? (study?.incoming.length ?? 0) : unreadBy(t);
                  return (
                    <Pressable
                      key={t}
                      onPress={() => { haptic('tick'); setTab(t); }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: on ? c.tx : c.s2 }}
                    >
                      <Text style={[type.callout, weight(500), { color: on ? c.bg : c.tx }]}>{t}</Text>
                      {n ? (
                        <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: c.badge, alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={[type.badge, { color: '#FFFFFF', fontSize: 10, lineHeight: 12 }]}>{n}</Text>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View style={{ paddingHorizontal: 16 }}>
              {tab === 'Chats' && requestCount ? (
                <Pressable onPress={() => { haptic('tick'); setRequestsOpen(true); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                  <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: c.s2, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon as={UserPlus} size={22} color={c.tx} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bodyMedium, { color: c.tx }]}>Requests</Text>
                    <Text style={[type.footnote, { color: c.sub }]}>
                      {requestCount} waiting for you
                    </Text>
                  </View>
                  <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: c.badge, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={[type.badge, { color: '#FFFFFF', fontSize: 11, lineHeight: 13 }]}>{requestCount}</Text>
                  </View>
                  <Icon as={ChevronRight} size={18} color={c.sub} />
                </Pressable>
              ) : null}

              {tab === 'Study Buddy' ? (
                <View style={{ gap: 4 }}>
                  {study?.incoming.length ? (
                    <>
                      <Text style={[type.footnote, weight(500), { color: c.sub, marginTop: 6 }]}>Chose you as their study buddy</Text>
                      {study.incoming.map((p) => (
                        <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                          <Avatar name={p.name} userId={p.id} size={54} ring onPress={() => router.push(`/profile/${p.id}`)} />
                          <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => router.push(`/profile/${p.id}`)}>
                            <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>{p.name || p.username}</Text>
                            <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>{fitReason({ ...p, chose_me: false })}</Text>
                          </Pressable>
                          <Button title="Choose back" small loading={busy === p.id} onPress={() => chooseBack(p.id)} />
                        </View>
                      ))}
                    </>
                  ) : null}
                  {study?.buddies.length ? (
                    <>
                      <Text style={[type.footnote, weight(500), { color: c.sub, marginTop: 10 }]}>Your study buddy</Text>
                      {study.buddies.map((b) => (
                        <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                          <Avatar name={b.name} userId={b.buddy} size={56} onPress={() => router.push(`/profile/${b.buddy}`)} />
                          <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => (b.conv_id ? open(b.conv_id) : messagePerson(b.buddy))}>
                            <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>{b.name || b.username}</Text>
                            <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                              {b.sessions} session{b.sessions === 1 ? '' : 's'}{b.streak ? ` · ${b.streak}-day streak` : ''}
                            </Text>
                          </Pressable>
                          <Button title="Message" small loading={busy === b.buddy} onPress={() => (b.conv_id ? open(b.conv_id) : messagePerson(b.buddy))} />
                        </View>
                      ))}
                    </>
                  ) : null}
                  {study && !study.incoming.length && !study.buddies.length ? (
                    <Empty title="No study buddy yet" body="Pick someone who's learning what you're learning. When someone chooses you, they show up here." />
                  ) : null}
                  {!study && mode === 'cloud' ? <Text style={[type.footnote, { color: c.sub, paddingVertical: 12 }]}>Loading…</Text> : null}
                  <PressableScale
                    onPress={() => { haptic('tap'); router.push('/study-buddy'); }}
                    accessibilityRole="link"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, backgroundColor: sig.violet, marginTop: 10 }}
                  >
                    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon as={Sparkles} size={22} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[type.bodyMedium, { color: '#FFFFFF' }]}>{study?.buddies.length ? 'Study Buddy' : 'Find a study buddy'}</Text>
                      <Text style={[type.footnote, { color: sig.onVioletSub }]}>Today&apos;s picks, sessions and streaks</Text>
                    </View>
                    <Icon as={ChevronRight} size={18} color="#FFFFFF" />
                  </PressableScale>
                </View>
              ) : tab === 'Suggestions' ? (
                <View style={{ gap: 4 }}>
                  <PressableScale
                    onPress={() => { haptic('tap'); router.push('/pods'); }}
                    accessibilityRole="link"
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, backgroundColor: sig.violet, marginVertical: 6 }}
                  >
                    <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon as={Compass} size={22} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[type.bodyMedium, { color: '#FFFFFF' }]}>Find your Pod</Text>
                      <Text style={[type.footnote, { color: sig.onVioletSub }]}>Small groups picked for your college and stack</Text>
                    </View>
                    <Icon as={ChevronRight} size={18} color="#FFFFFF" />
                  </PressableScale>
                  <Text style={[type.footnote, weight(500), { color: c.sub, marginTop: 10, marginBottom: 2 }]}>People you may know</Text>
                  {!people ? (
                    <Text style={[type.footnote, { color: c.sub, paddingVertical: 12 }]}>Finding people…</Text>
                  ) : people.length ? (
                    people.map((p) => (
                      <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                        <Avatar name={p.name} userId={p.id} size={54} online={p.online} onPress={() => router.push(`/profile/${p.id}`)} />
                        <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => router.push(`/profile/${p.id}`)}>
                          <Text style={[type.bodyMedium, { color: c.tx }]} numberOfLines={1}>
                            {p.username}
                          </Text>
                          <Text style={[type.footnote, { color: c.sub }]} numberOfLines={1}>
                            {p.reason || (p.mutuals ? `${p.mutuals} mutual${p.mutuals === 1 ? '' : 's'}` : p.college || p.title || p.name)}
                          </Text>
                        </Pressable>
                        <Button title="Message" small loading={busy === p.id} onPress={() => messagePerson(p.id)} />
                      </View>
                    ))
                  ) : (
                    <Empty title="No suggestions yet" body="Add your college and stack on your profile so we can find your people." />
                  )}
                </View>
              ) : (
                <View>
                  {rows.map(({ cv, other, m, unread, count, at_me, title }) => {
                    const tag = KIND_TAG[cv.kind];
                    const on = !!other?.lastSeenAt && now - other.lastSeenAt < ACTIVE_MS;
                    return (
                      <Pressable
                        key={cv.id}
                        onPress={() => { haptic('tick'); open(cv.id); }}
                        accessibilityRole="link"
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, opacity: pressed ? 0.7 : 1 })}
                      >
                        {other ? <Avatar name={other.name} userId={other.id} size={56} online={on} ring={unread} /> : <Tile seed={cv.id} title={cv.title} size={56} />}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={[type.body, unread ? weight(600) : null, { color: c.tx, flexShrink: 1 }]} numberOfLines={1}>
                              {title}
                            </Text>
                            {tag && !other && tab === 'Groups' ? null : tag && !other ? (
                              <View style={{ borderWidth: 0.5, borderColor: c.bd, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1 }}>
                                <Text style={{ fontFamily: mono, fontSize: 9, letterSpacing: 1, color: c.sub }}>{tag}</Text>
                              </View>
                            ) : null}
                          </View>
                          <Text style={[type.callout, unread ? weight(500) : null, { color: unread ? c.tx : c.sub, marginTop: 2 }]} numberOfLines={1}>
                            {preview(cv)}
                            {m ? ` · ${timeAgo(m.createdAt)}` : ''}
                          </Text>
                        </View>
                        {at_me ? (
                          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: c.ac, alignItems: 'center', justifyContent: 'center', marginRight: 4 }}>
                            <Text style={[type.badge, { color: '#FFFFFF', fontSize: 12, lineHeight: 14 }]}>@</Text>
                          </View>
                        ) : null}
                        {unread ? (
                          <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: c.ac, alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={[type.badge, { color: '#FFFFFF', fontSize: 11, lineHeight: 13 }]}>{count > 99 ? '99+' : count}</Text>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                  {!rows.length ? <Empty title={q ? 'Nothing matches' : emptyText[tab].title} body={emptyText[tab].body} /> : null}
                </View>
              )}
            </View>
          </ScrollView>
        )}
      </View>
      {wide ? (
        <View style={{ flex: 1, minWidth: 0 }}>
          <ChatView key={sel} id={sel} embedded />
        </View>
      ) : null}
    </SafeAreaView>
  );
}
