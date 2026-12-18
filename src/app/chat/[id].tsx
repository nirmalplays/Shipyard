// Chat screen for The Pool, Pods, groups, squads and DMs (docs/design/screens/Chat.dc.html).
import { router, useLocalSearchParams } from 'expo-router';
import { BarChart3, ChevronDown, ChevronLeft, Search, Clapperboard, Code2, Ellipsis, FileText, Phone, Trophy, Video } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KAV } from '../../components/KAV';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Composer, dayLabel, MessageItem, pickFile, REACTIONS, TAGS } from '../../components/chat';
import { useAllMention } from '../../components/Mentions';
import { TypingBubble } from '../../components/TypingBubble';
import { seenByMessage, useReadStates } from '../../lib/readReceipts';
import { mentionsMe } from '../../lib/mentionsMe';
import { RightRail } from '../../components/RightRail';
import { ReportSheet } from '../../components/ReportSheet';
import { Sheet } from '../../components/Sheet';
import { Avatar, Button, Chip, Empty, Icon, Input, MonoLabel, Tile, timeAgo, useWide, Wrap } from '../../components/ui';
import { WinComposer } from '../../components/WinComposer';
import { cloud } from '../../data/cloud';
import { CallKind, placeCall } from '../../data/calls';
import * as Clipboard from 'expo-clipboard';
import { editMessage, hideMessage, loadHiddenMessages } from '../../data/social';
import { useStore } from '../../data/store';
import { useTyping } from '../../lib/typing';
import { GifPicker } from '../../components/GifPicker';
import { ChatClassBanner, ClassSheet, useChatClasses } from '../../components/ChatClasses';
import { gifsEnabled } from '../../data/gifs';
import type { Message, MessageTag } from '../../data/types';
import { haptic } from '../../theme/haptics';
import { c, sig, type, weight } from '../../theme/tokens';

const KIND_LABEL: Record<string, string> = {
  pod: 'Pod',
  batch: 'Batch group',
  stack: 'Stack group',
  college: 'College group',
  open: 'Group',
  squad: 'Squad chat',
  dm: 'Direct message',
  pool: 'everyone',
};

type Row = { kind: 'day'; id: string; label: string } | { kind: 'unread'; id: string; label: string } | { kind: 'msg'; id: string; m: Message; prev?: Message };

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatView id={id} />;
}

/** The chat itself. `embedded` = shown inside the desktop Inbox (no back button, no right rail). */
export function ChatView({ id, embedded }: { id: string; embedded?: boolean }) {
  const { state, actions, mode, showToast } = useStore();
  const wide = useWide();
  const meId = state.meId!;
  const conv = state.conversations.find((cv) => cv.id === id);
  const [filter, setFilter] = useState<MessageTag | 'all'>('all');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [selected, setSelected] = useState<Message | null>(null);
  const [thread, setThread] = useState<Message | null>(null);
  const [sheet, setSheet] = useState<null | 'menu' | 'more' | 'code' | 'poll' | 'win' | 'info' | 'report' | 'reportGroup' | 'gif' | 'class'>(null);
  const [online, setOnline] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());
  // Where the member stopped reading when they opened the chat (the "New messages" divider goes there).
  const [readAt] = useState(() => state.conversations.find((cv) => cv.id === id)?.lastReadAt ?? 0);
  const jumped = useRef(false);
  const list = useRef<FlatList<Row>>(null);
  const isMember = conv?.memberIds.includes(meId) ?? false;
  const isPool = conv?.kind === 'pool';
  // Typing indicator for members (Pool included: the bubble shows up to three faces).
  const { typers, ping } = useTyping(conv?.id, meId, mode === 'cloud' && isMember);
  const hasTags = isPool || (conv && conv.kind !== 'dm' && conv.kind !== 'squad');
  // Classes in Pod and group chats (rights: schedule directly, or propose for a vote).
  const chatCls = useChatClasses(conv?.id, mode === 'cloud' && isMember && !!conv && conv.kind !== 'dm' && !isPool);

  // Delete for me (server list) and unsent messages are left out of the thread.
  // Opening a chat (often from a notification) fetches anything the live connection missed.
  useEffect(() => {
    if (mode === 'cloud') actions.syncMessages();
  }, [mode, id, actions]);
  // While this chat is on screen, check it every 3 seconds too: if the live connection lags or drops (common on
  // mobile data), new messages still show up within a few seconds instead of waiting for the app-wide catch-up.
  useEffect(() => {
    if (mode !== 'cloud' || !id) return;
    const tick = setInterval(() => {
      if (AppState.currentState === 'active') actions.syncChat(id);
    }, 3000);
    return () => clearInterval(tick);
  }, [mode, id, actions]);
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (mode === 'cloud') loadHiddenMessages().then((ids) => setHidden(new Set(ids))).catch(() => undefined);
  }, [mode]);
  const [editing, setEditing] = useState<Message | null>(null);
  const [selAt, setSelAt] = useState(0);
  const [editText, setEditText] = useState('');
  // The React Compiler keeps these stable, so memoized message rows don't redraw on every render.
  const onLongPressMsg = (msg: Message) => {
    setSelected(msg);
    setSelAt(Date.now());
  };
  const onReplyMsg = (msg: Message) => setReplyTo(msg);
  const messages = useMemo(
    () =>
      state.messages.filter(
        (m) => m.conversationId === id && !m.parentId && !m.deletedAt && !hidden.has(m.id) && !state.blocked.includes(m.senderId) && (filter === 'all' || m.tag === filter || (filter === 'win' && m.type === 'win')),
      ),
    [state.messages, state.blocked, id, filter, hidden],
  );
  const rows = useMemo(() => {
    const out: Row[] = [];
    let lastDay = '';
    let divided = false;
    messages.forEach((m, i) => {
      const day = new Date(m.createdAt).toDateString();
      if (day !== lastDay) {
        out.push({ kind: 'day', id: `d-${m.id}`, label: dayLabel(m.createdAt) });
        lastDay = day;
      }
      if (!divided && readAt > 0 && m.createdAt > readAt && m.senderId !== meId && m.senderId !== 'bot' && i > 0) {
        out.push({ kind: 'unread', id: 'unread', label: 'New messages' });
        divided = true;
      }
      out.push({ kind: 'msg', id: m.id, m, prev: messages[i - 1] });
    });
    // Newest first: the list is inverted, so it opens at the latest message like every messenger.
    return out.reverse();
  }, [messages, readAt, meId]);

  // Seen: each member's avatar under the newest message they've read (Instagram). DMs say "Seen" under yours.
  const reads = useReadStates(conv?.id, mode === 'cloud' && isMember);
  const seen = useMemo(() => seenByMessage(messages, reads, meId), [messages, reads, meId]);
  const [seenSheet, setSeenSheet] = useState<string[] | null>(null);
  // Messages that @mention me, @all, or reply to me (WhatsApp's "@" marker); unread ones get a jump button.
  const meUser = state.users[meId];
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const pointsAtMe = useMemo(() => {
    const out = new Set<string>();
    if (!meUser) return out;
    for (const m of messages) if (mentionsMe(m, meUser, (x) => byId.get(x))) out.add(m.id);
    return out;
  }, [messages, meUser, byId]);
  // Highlighted only if it was unread when you opened the chat: once you've read it, next time it looks normal.
  const highlight = useMemo(() => new Set(messages.filter((m) => pointsAtMe.has(m.id) && m.createdAt > readAt).map((m) => m.id)), [messages, pointsAtMe, readAt]);
  const [jumpedTo, setJumpedTo] = useState<Set<string>>(() => new Set());
  // A tagged message counts as seen once it has been on screen (scrolled past or already visible), like WhatsApp's "@".
  // FlatList needs these to stay the same object for the list's lifetime.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { item: { id?: string } }[] }) => {
    const ids = viewableItems.map((v) => v.item?.id).filter((x): x is string => !!x);
    if (ids.length) setJumpedTo((s) => (ids.every((x) => s.has(x)) ? s : new Set([...s, ...ids])));
  });
  const [viewability] = useState(() => ({ itemVisiblePercentThreshold: 50, minimumViewTime: 250 }));
  const pendingMentions = messages.filter((m) => pointsAtMe.has(m.id) && m.createdAt > readAt && !jumpedTo.has(m.id));
  // Scrolled up: a "back to latest" button (WhatsApp / Instagram), with a count of messages that arrived meanwhile.
  const [awaySince, setAwaySince] = useState(0);
  const onListScroll = (e: { nativeEvent: { contentOffset: { y: number } } }) => {
    const away = e.nativeEvent.contentOffset.y > 500;
    if (away && !awaySince) setAwaySince(Date.now());
    else if (!away && awaySince) setAwaySince(0);
  };
  const newWhileAway = awaySince ? messages.filter((m) => m.createdAt > awaySince && m.senderId !== meId).length : 0;
  const toBottom = () => {
    haptic('tap');
    list.current?.scrollToOffset({ offset: 0, animated: true });
    setAwaySince(0);
  };

  // Search in this chat: loaded messages instantly, older ones from the server.
  const [searching, setSearching] = useState(false);
  const [searchTop, setSearchTop] = useState(60);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; list: Message[] }>({ q: '', list: [] });
  const query = q.trim().toLowerCase();
  const older = useMemo(() => (found.q === query ? found.list : []), [found, query]);
  useEffect(() => {
    if (!searching || query.length < 2 || mode !== 'cloud' || !id) return;
    let live = true;
    const t = setTimeout(() => {
      cloud
        .searchMessages(id, query)
        .then((r) => live && setFound({ q: query, list: r }))
        .catch(() => undefined);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [searching, query, mode, id]);
  const results = useMemo(() => {
    if (query.length < 2) return [];
    const local = messages.filter((m) => m.body?.toLowerCase().includes(query));
    const seenIds = new Set(local.map((m) => m.id));
    return [...local, ...older.filter((m) => !seenIds.has(m.id) && !state.blocked.includes(m.senderId))].sort((a, b) => b.createdAt - a.createdAt).slice(0, 60);
  }, [query, messages, older, state.blocked]);
  const openResult = async (m: Message) => {
    haptic('tap');
    setSearching(false);
    setQ('');
    if (filter !== 'all') setFilter('all');
    const go = () => {
      const index = rowsRef.current.findIndex((r) => r.id === m.id);
      if (index >= 0) list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
      setFlashId(m.id);
      setTimeout(() => setFlashId(null), 2200);
    };
    if (!messages.some((x) => x.id === m.id)) await actions.loadChatFrom(m.conversationId, m.createdAt);
    setTimeout(go, 350);
  };
  const [flashId, setFlashId] = useState<string | null>(null);
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const jumpToMention = () => {
    const m = pendingMentions[0];
    if (!m) return;
    haptic('tap');
    const index = rows.findIndex((r) => r.id === m.id);
    if (index >= 0) list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
    setJumpedTo((s) => new Set(s).add(m.id));
  };
  const unreadIndex = rows.findIndex((r) => r.kind === 'unread');
  useEffect(() => {
    // Jump once to where the member left off, if that is above the first screen.
    if (jumped.current || unreadIndex < 12) return;
    jumped.current = true;
    const t = setTimeout(() => list.current?.scrollToIndex({ index: unreadIndex, viewPosition: 0.8, animated: false }), 250);
    return () => clearTimeout(t);
  }, [unreadIndex]);

  useEffect(() => {
    if (conv && isMember) actions.markRead(conv.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, isMember]);
  useEffect(() => {
    if (!conv || conv.kind === 'dm') return;
    let live = true;
    const load = () => actions.onlineCount(conv.id).then((n) => live && setOnline(n));
    load();
    const t = setInterval(load, 60_000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [actions, conv]);

  const allMention = useAllMention(conv?.id);
  if (!conv) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <Empty title="Chat not found" body="It may have been deleted, or you were removed." />
        <Button title="Back to Inbox" onPress={() => router.replace('/inbox')} style={{ margin: 16 }} />
      </SafeAreaView>
    );
  }

  const other = conv.kind === 'dm' ? state.users[conv.memberIds.find((x) => x !== meId) ?? ''] : undefined;
  const title = isPool ? 'The Pool' : (other?.username ?? conv.title);
  const me = state.users[meId];
  const canModerate = conv.captainIds.includes(meId) || (isPool && !!me?.isPoolMod) || !!me?.isAdmin;
  const slowMode = conv.slowModeUntil && conv.slowModeUntil > openedAt;
  const pending = conv.kind === 'dm' && conv.accepted === false;
  const tagForSend = filter === 'all' ? undefined : filter;
  const flash = (s: string) => {
    setNotice(s);
    setTimeout(() => setNotice(null), 3500);
  };

  /** In-app voice / video call (rings the other members; media in the LiveKit room "conv_<id>", members only). */
  const startCall = async (kind: CallKind) => {
    if (mode !== 'cloud') {
      flash('Calls need a real account. Sign up to use them.');
      return;
    }
    haptic('tap');
    try {
      const callId = await placeCall(conv.id, kind);
      router.push({ pathname: '/call/[id]', params: { id: callId, kind, outgoing: '1' } });
    } catch (e) {
      flash(e instanceof Error ? e.message : String(e));
    }
  };

  const menu = [
    ...(conv.kind !== 'dm' ? [{ label: isPool ? 'See everyone in The Pool' : `Members (${conv.memberIds.length})`, onPress: () => router.push(`/members/${conv.id}`) }] : []),
    { label: isPool ? 'About The Pool' : 'Chat info', onPress: () => setSheet('info') },
    ...(conv.kind !== 'dm' && conv.kind !== 'squad' && conv.kind !== 'pool'
      ? [{ label: 'Turn this chat into a squad', onPress: () => router.push({ pathname: '/squad/new', params: { from: conv.id } }) }]
      : []),
    ...(conv.squadId ? [{ label: 'Open squad workspace', onPress: () => router.push(`/squad/${conv.squadId}`) }] : []),
    ...(chatCls.rights ? [{ label: chatCls.rights === 'direct' ? 'Schedule a class' : 'Propose a class', onPress: () => setSheet('class') }] : []),
    { label: 'Share a win', onPress: () => setSheet('win') },
    ...(other ? [{ label: `View ${other.username}`, onPress: () => router.push(`/profile/${other.id}`) }] : []),
    ...(conv.kind !== 'dm' && conv.kind !== 'pod' && conv.kind !== 'pool' && isMember
      ? [
          {
            label: 'Leave group',
            destructive: true,
            onPress: () => {
              actions.leaveGroup(conv.id);
              router.back();
            },
          },
        ]
      : []),
    { label: other ? `Report ${other.username}` : 'Report this chat', destructive: true, onPress: () => setSheet('reportGroup') },
  ];

  const header = (
    <View style={{ flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingRight: 10, paddingLeft: 4, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
      {!wide && !embedded ? (
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/inbox'))} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Back">
          <Icon as={ChevronLeft} size={24} color={c.tx} />
        </Pressable>
      ) : (
        <View style={{ width: 16 }} />
      )}
      <Pressable onPress={() => (conv.kind === 'dm' ? setSheet('info') : router.push(`/members/${conv.id}`))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }} accessibilityRole="button" accessibilityLabel={conv.kind === 'dm' ? `${title} info` : `${title} members`}>
        {isPool ? (
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#3B82F6' }} />
        ) : other ? (
          <Avatar name={other.name} userId={other.id} size={36} />
        ) : (
          <Tile seed={conv.id} title={conv.title} size={36} />
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[type.bodyMedium, { color: c.tx, fontSize: 16 }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[type.caption, { color: c.sub }]} numberOfLines={1}>
            {other ? (
              `@${other.username} · ${other.role}`
            ) : (
              <>
                <Text style={{ color: sig.openToWork }}>●</Text> {online ?? '-'} online · {isPool ? 'everyone' : `${conv.memberIds.length} members`}
              </>
            )}
          </Text>
        </View>
      </Pressable>
      {!isPool && isMember ? (
        <>
          <Pressable onPress={() => startCall('audio')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Voice call">
            <Icon as={Phone} size={22} color={c.tx} />
          </Pressable>
          <Pressable onPress={() => startCall('video')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Video call">
            <Icon as={Video} size={24} color={c.tx} />
          </Pressable>
        </>
      ) : null}
      <Pressable onPress={() => setSearching(true)} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Search this chat">
        <Icon as={Search} size={20} color={c.tx} />
      </Pressable>
      <Pressable onPress={() => setSheet('menu')} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Chat menu">
        <Icon as={Ellipsis} size={20} color={c.tx} />
      </Pressable>
    </View>
  );

  const body = (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']}>
      <KAV style={{ flex: 1 }}>
        {searching ? (
          <View onLayout={(e) => setSearchTop(e.nativeEvent.layout.y + e.nativeEvent.layout.height)} style={{ flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 0.5, borderBottomColor: c.bd }}>
            <Pressable onPress={() => { setSearching(false); setQ(''); }} style={{ width: 36, height: 40, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Close search">
              <Icon as={ChevronLeft} size={24} color={c.tx} />
            </Pressable>
            <TextInput
              autoFocus
              value={q}
              onChangeText={setQ}
              placeholder={`Search ${isPool ? 'The Pool' : title}`}
              placeholderTextColor={c.sub}
              returnKeyType="search"
              style={[type.body, { flex: 1, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.s1, color: c.tx }]}
            />
          </View>
        ) : (
          header
        )}
        {searching ? (
          <ScrollView style={{ position: 'absolute', top: searchTop, left: 0, right: 0, bottom: 0, zIndex: 20, backgroundColor: c.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 12, gap: 4 }}>
            {query.length < 2 ? (
              <Text style={[type.footnote, { color: c.sub, textAlign: 'center', marginTop: 24 }]}>Type at least 2 letters to search messages.</Text>
            ) : !results.length ? (
              <Text style={[type.footnote, { color: c.sub, textAlign: 'center', marginTop: 24 }]}>No messages with &quot;{q.trim()}&quot;.</Text>
            ) : (
              results.map((m) => {
                const u = state.users[m.senderId];
                const body = m.body ?? '';
                const at = body.toLowerCase().indexOf(query);
                const from = Math.max(0, at - 30);
                const snippet = (from > 0 ? '…' : '') + body.slice(from, at + query.length + 70);
                const hitAt = at - from + (from > 0 ? 1 : 0);
                return (
                  <Pressable key={m.id} onPress={() => openResult(m)} style={({ pressed }) => ({ flexDirection: 'row', gap: 10, padding: 10, borderRadius: 14, backgroundColor: pressed ? c.s2 : c.s1 })} accessibilityRole="button">
                    <Avatar name={u?.name ?? '?'} userId={m.senderId} size={32} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={[type.footnote, weight(600), { color: c.tx, flexShrink: 1 }]} numberOfLines={1}>{m.senderId === meId ? 'You' : u?.username ?? 'Someone'}</Text>
                        <Text style={[type.caption, { color: c.sub }]}>{timeAgo(m.createdAt)}</Text>
                      </View>
                      <Text style={[type.callout, { color: c.sub }]} numberOfLines={2}>
                        {snippet.slice(0, hitAt)}
                        <Text style={{ color: c.tx, backgroundColor: c.acSoft, ...weight(600) }}>{snippet.slice(hitAt, hitAt + query.length)}</Text>
                        {snippet.slice(hitAt + query.length)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        ) : null}
        <ChatClassBanner classes={chatCls.classes} />
        {hasTags ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 14, paddingVertical: 10 }}>
            {TAGS.map((t) => (
              <Chip key={t.key} label={t.label} selected={filter === t.key} onPress={() => setFilter(t.key)} />
            ))}
          </ScrollView>
        ) : null}
        {notice ? (
          <View style={{ marginHorizontal: 14, marginBottom: 6, padding: 10, borderRadius: 12, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
            <Text style={[type.footnote, { color: c.tx }]}>{notice}</Text>
          </View>
        ) : null}
        {slowMode ? (
          <Text style={[type.caption, { color: c.sub, textAlign: 'center', paddingBottom: 4 }]}>Slow mode is on: one message every 10 seconds.</Text>
        ) : null}

        <FlatList
          ref={list}
          data={rows}
          keyExtractor={(r) => r.id}
          inverted={rows.length > 0}
          initialNumToRender={24}
          maxToRenderPerBatch={24}
          keyboardShouldPersistTaps="handled"
          onScroll={onListScroll}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={viewability}
          scrollEventThrottle={100}
          contentContainerStyle={{ paddingHorizontal: Platform.OS === 'web' ? 24 : 14, paddingTop: 10, paddingBottom: 6, width: '100%' }}
          onScrollToIndexFailed={(info) => {
            list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => list.current?.scrollToIndex({ index: info.index, viewPosition: 0.8, animated: false }), 300);
          }}
          ListEmptyComponent={
            <Empty title={filter === 'all' ? 'Say hi' : `No ${TAGS.find((t) => t.key === filter)?.label.toLowerCase()} yet`} body="Be the first to start the conversation." />
          }
          renderItem={({ item }) =>
            item.kind === 'day' ? (
              <MonoLabel style={{ alignSelf: 'center', marginTop: 4, marginBottom: 8 }}>{item.label}</MonoLabel>
            ) : item.kind === 'unread' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 }}>
                <View style={{ flex: 1, height: 0.5, backgroundColor: c.ac }} />
                <MonoLabel color={c.ac}>New messages</MonoLabel>
                <View style={{ flex: 1, height: 0.5, backgroundColor: c.ac }} />
              </View>
            ) : (
              <View style={flashId === item.m.id ? { borderRadius: 18, backgroundColor: c.acSoft, marginHorizontal: -6, paddingHorizontal: 6 } : highlight.has(item.m.id) ? { borderRadius: 18, backgroundColor: c.acSoft, marginHorizontal: -6, paddingHorizontal: 6, paddingBottom: 4 } : undefined}>
                <MessageItem m={item.m} prev={item.prev} onLongPress={onLongPressMsg} onOpenThread={setThread} onReply={onReplyMsg} />
                {seen.get(item.m.id) ? (
                  <SeenRow ids={seen.get(item.m.id)!} dm={conv.kind === 'dm'} mine={item.m.senderId === meId} onPress={() => setSeenSheet(seen.get(item.m.id)!)} />
                ) : null}
              </View>
            )
          }
        />
        {awaySince ? (
          <Pressable
            onPress={toBottom}
            accessibilityRole="button"
            accessibilityLabel={newWhileAway ? `Jump to latest, ${newWhileAway} new` : 'Jump to latest message'}
            style={{ position: 'absolute', right: 16, bottom: 92, width: 46, height: 46, borderRadius: 23, backgroundColor: c.s1, borderWidth: 1, borderColor: c.bd, alignItems: 'center', justifyContent: 'center', zIndex: 5, elevation: 6 }}
          >
            <Icon as={ChevronDown} size={24} color={c.tx} />
            {newWhileAway ? (
              <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.ac, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.bg }}>
                <Text style={{ color: '#FFFFFF', fontSize: 10, ...weight(600) }}>{newWhileAway > 99 ? '99+' : newWhileAway}</Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}
        {pendingMentions.length ? (
          <Pressable
            onPress={jumpToMention}
            accessibilityRole="button"
            accessibilityLabel={`Jump to ${pendingMentions.length} message${pendingMentions.length > 1 ? 's' : ''} that mention or reply to you`}
            style={{ position: 'absolute', right: 16, bottom: awaySince ? 148 : 92, width: 46, height: 46, borderRadius: 23, backgroundColor: c.ac, alignItems: 'center', justifyContent: 'center', zIndex: 5, elevation: 6 }}
          >
            <Text style={[type.callout, weight(600), { color: '#FFFFFF', fontSize: 20 }]}>@</Text>
            <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.badge, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.bg }}>
              <Text style={{ color: '#FFFFFF', fontSize: 10, ...weight(600) }}>{pendingMentions.length}</Text>
            </View>
          </Pressable>
        ) : null}

        {conv.kind === 'pod' && isMember && !state.messages.some((m) => m.conversationId === conv.id && m.senderId === meId) ? (
          <Pressable
            onPress={() =>
              actions.sendMessage(conv.id, {
                body: `Hi! I'm ${me.name.split(' ')[0]}, ${me.role.toLowerCase()} working with ${me.stack.join(', ')}. Right now I'm working on `,
              })
            }
            style={{ marginHorizontal: 12, marginBottom: 4, padding: 12, borderRadius: 14, backgroundColor: c.acSoft }}
          >
            <Text style={[type.footnote, weight(500), { color: c.tx }]}>Introduce yourself to your Pod</Text>
            <Text style={[type.caption, { color: c.sub }]}>Tap to send a quick intro, then edit it anytime.</Text>
          </Pressable>
        ) : null}

        {pending ? (
          <View style={{ padding: 14, gap: 10, borderTopWidth: 0.5, borderTopColor: c.bd }}>
            <Text style={[type.footnote, { color: c.sub, textAlign: 'center' }]}>
              {other?.username ?? 'This person'} isn&apos;t in your friends or Pod. Accept to reply; they won&apos;t know if you ignore it.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Accept" style={{ flex: 1 }} onPress={() => actions.respondMessageRequest(conv.id, true)} />
              <Button
                title="Ignore"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => {
                  actions.respondMessageRequest(conv.id, false);
                  router.back();
                }}
              />
            </View>
          </View>
        ) : isMember ? (
          <>
          <TypingBubble userIds={typers} />
          <Composer
            onTyping={ping}
            conversationId={conv.id}
            placeholder={isPool ? 'Message...' : `Message ${title}`}
            tag={tagForSend}
            replyTo={replyTo}
            onClearReply={() => setReplyTo(null)}
            onMore={() => setSheet('more')}
          />
          </>
        ) : (
          <View style={{ padding: 14, borderTopWidth: 0.5, borderTopColor: c.bd, gap: 8 }}>
            <Text style={[type.footnote, { color: c.sub, textAlign: 'center' }]}>You&apos;re previewing {conv.title}.</Text>
            <Button title="Join group" onPress={() => { haptic('success'); actions.joinGroup(conv.id); }} />
          </View>
        )}
      </KAV>

      {/* message actions (Instagram-style): reactions on top, then actions */}
      <Sheet
        visible={!!selected && sheet === null && !editing}
        onClose={() => setSelected(null)}
        options={
          selected
            ? (() => {
                const mine = selected.senderId === meId;
                const live = mode === 'cloud' && !selected.deletedAt && selected.type !== 'system';
                const canEdit = mine && live && selected.type === 'text' && !selected.media && selAt - selected.createdAt < 15 * 60 * 1000;
                const other = state.users[selected.senderId];
                return [
                  { label: 'Reply', onPress: () => setReplyTo(selected) },
                  ...(selected.body && !selected.media
                    ? [{ label: 'Copy', onPress: () => { Clipboard.setStringAsync(selected.body).catch(() => undefined); flash('Copied'); } }]
                    : []),
                  ...(canEdit ? [{ label: 'Edit', onPress: () => { setEditing(selected); setEditText(selected.body); } }] : []),
                  ...(isPool || conv.kind !== 'dm' ? [{ label: 'Reply in thread', onPress: () => setThread(selected) }] : []),
                  ...(mine && live
                    ? [{ label: 'Unsend', destructive: true, onPress: () => actions.unsend(selected.id).catch((e) => flash(e instanceof Error ? e.message : String(e))) }]
                    : []),
                  ...(mode === 'cloud'
                    ? [
                        {
                          label: 'Delete for me',
                          destructive: true,
                          onPress: () => {
                            const mid = selected.id;
                            setHidden((h) => new Set(h).add(mid));
                            hideMessage(mid).catch((e) => flash(e instanceof Error ? e.message : String(e)));
                          },
                        },
                      ]
                    : []),
                  ...(!mine && other
                    ? [
                        { label: `View ${other.username}`, onPress: () => router.push(`/profile/${selected.senderId}`) },
                        ...(canModerate && mode === 'cloud'
                          ? [
                              {
                                label: 'Time out for 10 minutes',
                                destructive: true,
                                onPress: () => cloud.run('timeout', cloud.chatModAction(conv.id, 'timeout', selected.senderId, 10)).then((err) => flash(err ?? 'Timed out for 10 minutes.')),
                              },
                            ]
                          : []),
                        { label: 'Report message', destructive: true, onPress: () => setSheet('report') },
                        { label: `Block ${other.username}`, destructive: true, onPress: () => { actions.toggleBlock(selected.senderId); setSelected(null); } },
                      ]
                    : []),
                ];
              })()
            : []
        }
      >
        {selected && !selected.deletedAt ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 6, borderRadius: 28, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd }}>
            {[...REACTIONS, ...(conv.kind !== 'dm' && selected.senderId !== meId ? ['helpful'] : [])].map((r) => {
              const on = (selected.reactions[r] ?? []).includes(meId);
              return (
                <Pressable
                  key={r}
                  accessibilityRole="button"
                  accessibilityLabel={r === 'helpful' ? 'Mark helpful' : `React ${r}`}
                  onPress={() => {
                    haptic('tick');
                    // One emoji per person (Instagram): switching removes the previous one. Helpful is separate.
                    if (r !== 'helpful') {
                      for (const k of REACTIONS) if (k !== r && (selected.reactions[k] ?? []).includes(meId)) actions.reactMessage(selected.id, k);
                    }
                    actions.reactMessage(selected.id, r);
                    setSelected(null);
                  }}
                  style={{ minWidth: 36, height: 40, paddingHorizontal: r === 'helpful' ? 10 : 0, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.s2 : 'transparent' }}
                >
                  <Text style={{ fontSize: r === 'helpful' ? 13 : 24, color: c.tx }}>{r === 'helpful' ? '✅ Helpful' : r}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        <View style={{ height: 8 }} />
      </Sheet>

      {/* edit a message */}
      <Sheet visible={!!editing} onClose={() => setEditing(null)} title="Edit message">
        <TextInput
          value={editText}
          onChangeText={setEditText}
          autoFocus
          multiline
          maxLength={4000}
          accessibilityLabel="Edited message"
          style={[type.body, { minHeight: 48, maxHeight: 160, borderRadius: 16, backgroundColor: c.s1, borderWidth: 0.5, borderColor: c.bd, paddingHorizontal: 14, paddingVertical: 12, color: c.tx }]}
        />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={() => setEditing(null)} />
          <Button
            title="Save"
            style={{ flex: 1 }}
            disabled={!editText.trim() || editText.trim() === editing?.body}
            onPress={() => {
              const m = editing;
              setEditing(null);
              if (m) editMessage(m.id, editText.trim()).catch((e) => flash(e instanceof Error ? e.message : String(e)));
            }}
          />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'menu'} onClose={() => setSheet(null)} title={title} options={menu} />
      <Sheet
        visible={sheet === 'more'}
        onClose={() => setSheet(null)}
        title="Share"
        options={[
          ...(gifsEnabled() ? [{ label: 'GIF', icon: Clapperboard, onPress: () => setSheet('gif') }] : []),
          { label: 'Code snippet', icon: Code2, onPress: () => setSheet('code') },
          { label: 'Poll', icon: BarChart3, onPress: () => setSheet('poll') },
          {
            label: 'File (up to 100 MB)',
            icon: FileText,
            onPress: async () => {
              let media = null;
              try {
                media = await pickFile();
              } catch (e) {
                showToast((e as Error).message);
              }
              if (media) actions.sendMessage(conv.id, { type: 'file', body: '', media, tag: tagForSend });
            },
          },
          { label: 'Share a win', icon: Trophy, onPress: () => setSheet('win') },
        ]}
      />
      <GifPicker
        visible={sheet === 'gif'}
        onClose={() => setSheet(null)}
        onPick={(g) => {
          setSheet(null);
          actions.sendMessage(conv.id, { type: 'image', body: '', tag: tagForSend, media: { kind: 'image', gif: g.url, width: g.width, height: g.height, name: 'GIF', mime: 'image/gif' } });
        }}
      />
      <CodeComposer
        visible={sheet === 'code'}
        onClose={() => setSheet(null)}
        onSend={(code, lang, b) => actions.sendMessage(conv.id, { type: 'code', code, lang, body: b, tag: tagForSend ?? 'help' })}
      />
      <PollComposer
        visible={sheet === 'poll'}
        onClose={() => setSheet(null)}
        onSend={(question, options) =>
          actions.sendMessage(conv.id, { type: 'poll', body: question, tag: tagForSend, poll: { question, options: options.map((o) => ({ text: o, votes: [] })) } })
        }
      />
      <ClassSheet
        visible={sheet === 'class'}
        onClose={() => setSheet(null)}
        convId={conv.id}
        rights={chatCls.rights}
        onDone={(m) => {
          flash(m);
          chatCls.reload();
        }}
      />
      <WinComposer visible={sheet === 'win'} onClose={() => setSheet(null)} onSend={(t, b) => actions.postWin(t, b, isMember ? conv.id : undefined)} />

      <Sheet visible={!!seenSheet} onClose={() => setSeenSheet(null)} title="Seen by">
        <View style={{ gap: 6, paddingBottom: 8 }}>
          {(seenSheet ?? []).map((uid) => {
            const u = state.users[uid];
            if (!u) return null;
            return (
              <View key={uid} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
                <Avatar name={u.name} userId={u.id} size={32} />
                <Text style={[type.body, { color: c.tx, flex: 1 }]} numberOfLines={1}>{u.username}</Text>
                {reads[uid] ? <Text style={[type.caption, { color: c.sub }]}>{timeAgo(reads[uid])}</Text> : null}
              </View>
            );
          })}
        </View>
      </Sheet>
      <Sheet visible={sheet === 'info'} onClose={() => setSheet(null)} title={title}>
        <View style={{ gap: 10, paddingBottom: 8 }}>
          <Text style={[type.callout, { color: c.sub }]}>
            {isPool ? 'One chat for everyone on Shipyard. Tag your message so people can filter: Help, Wins, Memes, Jobs, Collab.' : conv.description || KIND_LABEL[conv.kind]}
          </Text>
          {conv.kind !== 'dm' && !isPool ? (
            <Text style={[type.footnote, { color: c.sub }]}>
              {conv.streak}-day streak · best {conv.bestStreak}
            </Text>
          ) : null}
          {conv.kind !== 'dm' && allMention.info ? (
            <View style={{ gap: 8, paddingVertical: 6 }}>
              <MonoLabel>Who can use @all</MonoLabel>
              {allMention.info.canEdit ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['leaders', 'everyone'] as const).map((m) => {
                    const on = allMention.info?.mode === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => {
                          haptic('tick');
                          allMention.set(m).catch((e) => flash(e instanceof Error ? e.message : String(e)));
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        style={{ flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.tx : c.s1, borderWidth: 1, borderColor: on ? c.tx : c.bd }}
                      >
                        <Text style={[type.footnote, weight(600), { color: on ? c.bg : c.tx }]}>{m === 'leaders' ? (isPool ? 'Moderators only' : 'Leaders only') : 'Everyone'}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              <Text style={[type.caption, { color: c.sub }]}>
                {allMention.info.mode === 'everyone'
                  ? 'Any member can type @all to notify the whole chat.'
                  : isPool
                    ? 'Only Pool moderators can type @all to notify everyone.'
                    : 'Only captains, mentors and submentors can type @all to notify everyone.'}
              </Text>
            </View>
          ) : null}
          {conv.kind !== 'dm' ? (
            <Pressable
              onPress={() => {
                setSheet(null);
                router.push(`/members/${conv.id}`);
              }}
              accessibilityRole="link"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}
            >
              <View style={{ flexDirection: 'row' }}>
                {(isPool ? Object.keys(state.users) : conv.memberIds).slice(0, 5).map((uid, i) => (
                  <View key={uid} style={{ marginLeft: i ? -10 : 0, borderRadius: 18, borderWidth: 2, borderColor: c.bg }}>
                    <Avatar name={state.users[uid]?.name ?? '?'} userId={uid} size={30} />
                  </View>
                ))}
              </View>
              <Text style={[type.callout, weight(600), { color: c.ac, flex: 1 }]}>
                {isPool ? 'See everyone' : `See all ${conv.memberIds.length} members`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Sheet>

      <ThreadSheet parent={thread} onClose={() => setThread(null)} />

      <ReportSheet
        visible={sheet === 'report' || sheet === 'reportGroup'}
        onClose={() => {
          setSheet(null);
          setSelected(null);
        }}
        what={sheet === 'report' && selected ? 'this message' : other ? `@${other.username}` : 'this group'}
        onSend={(r) => {
          if (sheet === 'report' && selected) actions.report('message', selected.id, r);
          else if (other) actions.report('user', other.id, r);
          else actions.report('group', conv.id, r);
          flash('Thanks. Moderators review every report within 24 hours.');
        }}
      />
    </SafeAreaView>
  );

  if (wide && !embedded && (isPool || conv.kind !== 'dm')) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
        <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
        <RightRail />
      </View>
    );
  }
  return body;
}

/** Pool thread replies ("12 replies"): the parent, its replies and a reply box. */
function ThreadSheet({ parent, onClose }: { parent: Message | null; onClose: () => void }) {
  const { state } = useStore();
  const replies = useMemo(
    () => (parent ? state.messages.filter((m) => m.parentId === parent.id && !state.blocked.includes(m.senderId)) : []),
    [state.messages, state.blocked, parent],
  );
  if (!parent) return null;
  return (
    <Sheet visible onClose={onClose} title="Thread">
      <View style={{ gap: 4 }}>
        <MessageItem m={parent} showReplies={false} onLongPress={() => {}} />
        <View style={{ height: 0.5, backgroundColor: c.bd, marginVertical: 8 }} />
        <MonoLabel>
          {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
        </MonoLabel>
        {replies.map((m, i) => (
          <MessageItem key={m.id} m={m} prev={replies[i - 1]} showReplies={false} onLongPress={() => {}} />
        ))}
        <Composer conversationId={parent.conversationId} placeholder="Reply in thread" parentId={parent.id} tag={parent.tag} />
      </View>
    </Sheet>
  );
}

function CodeComposer({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (code: string, lang: string, body: string) => void }) {
  const [code, setCode] = useState('');
  const [lang, setLang] = useState('ts');
  const [body, setBody] = useState('');
  return (
    <Sheet visible={visible} onClose={onClose} title="Share a code snippet">
      <View style={{ gap: 10 }}>
        <Wrap>
          {['ts', 'js', 'py', 'java', 'go', 'dart', 'sql'].map((l) => (
            <Chip key={l} label={l} selected={lang === l} onPress={() => setLang(l)} />
          ))}
        </Wrap>
        <Input value={body} onChangeText={setBody} placeholder="What's this about? (optional)" />
        <Input
          value={code}
          onChangeText={setCode}
          placeholder="Paste code"
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          style={{ minHeight: 140, fontFamily: 'GeistMono_400Regular', fontSize: 13, textAlignVertical: 'top' }}
        />
        <Button
          title="Send snippet"
          disabled={!code.trim()}
          onPress={() => {
            onSend(code, lang, body.trim());
            setCode('');
            setBody('');
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

function PollComposer({ visible, onClose, onSend }: { visible: boolean; onClose: () => void; onSend: (q: string, o: string[]) => void }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const valid = q.trim() && opts.filter((o) => o.trim()).length >= 2;
  return (
    <Sheet visible={visible} onClose={onClose} title="Create a poll">
      <View style={{ gap: 10 }}>
        <Input value={q} onChangeText={setQ} placeholder="Question" />
        {opts.map((o, i) => (
          <Input key={i} value={o} onChangeText={(v) => setOpts(opts.map((x, j) => (j === i ? v : x)))} placeholder={`Option ${i + 1}`} />
        ))}
        {opts.length < 4 ? <Button title="Add option" variant="ghost" small onPress={() => setOpts([...opts, ''])} /> : null}
        <Button
          title="Send poll"
          disabled={!valid}
          onPress={() => {
            onSend(q.trim(), opts.map((o) => o.trim()).filter(Boolean));
            setQ('');
            setOpts(['', '']);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

/** Instagram-style read receipts under a message: tiny avatars of who has read up to here, or "Seen" in a DM. */
function SeenRow({ ids, dm, mine, onPress }: { ids: string[]; dm: boolean; mine: boolean; onPress: () => void }) {
  const { state } = useStore();
  if (dm) {
    if (!mine) return null;
    return <Text style={[type.caption, { color: c.sub, alignSelf: 'flex-end', marginTop: 3, marginRight: 4 }]}>Seen</Text>;
  }
  const shown = ids.slice(0, 6);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Seen by ${ids.length}`} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 4, marginRight: 2 }}>
      {shown.map((uid, i) => {
        const u = state.users[uid];
        return (
          <View key={uid} style={{ marginLeft: i ? -5 : 0, borderRadius: 9, borderWidth: 1.5, borderColor: c.bg }}>
            <Avatar name={u?.name ?? '?'} userId={uid} size={15} />
          </View>
        );
      })}
      {ids.length > shown.length ? <Text style={[type.caption, { color: c.sub, marginLeft: 4, fontSize: 11 }]}>+{ids.length - shown.length}</Text> : null}
    </Pressable>
  );
}
